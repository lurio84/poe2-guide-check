/** R-22: in-memory job runner for a web backend. No HTTP, no quota, no logging; inputs are never logged. */
import { randomBytes } from "node:crypto";
import { DecodeError } from "../decode.ts";
import { ParseError } from "../parse.ts";
import { UnsupportedTreeVersionError } from "../version.ts";
import {
	type RunComparisonInput,
	type RunComparisonResult,
	runComparison,
} from "./pipeline.ts";

export type JobState = "queued" | "running" | "done" | "failed" | "cancelled";

/** Thrown by submit() when 2 are running and 8 are already waiting. */
export class Busy extends Error {
	constructor() {
		super("job queue is full");
		this.name = "Busy";
	}
}

/** A job exceeded its deadline; its engine was killed. */
export class Timeout extends Error {
	constructor(ms: number) {
		super(`job exceeded its ${ms} ms deadline`);
		this.name = "Timeout";
	}
}

export interface JobStatus {
	state: JobState;
	/** 1-based place in the waiting queue; only while queued. */
	position?: number;
	/** Milliseconds from submit to now (frozen once the job finished). */
	elapsedMs: number;
	/** Only when failed: error class name, message and numeric code (EngineError) if any. */
	failure?: JobFailure;
}

export interface JobFailure {
	name: string;
	message: string;
	code?: number;
}

/** R-28: what a finish listener learns; never the input or the job's codes. */
export interface JobFinish {
	job: string;
	state: "done" | "failed" | "cancelled";
	failure?: JobFailure;
	/** True when onServerFailure was (or would be) called: timeout, engine crash, anything not bad input. */
	serverFailure: boolean;
	/** Time from start of run to finish; 0 for a job cancelled while queued. */
	durationMs: number;
	/** The preset the job asked for, undefined for the default. */
	preset?: RunComparisonInput["preset"];
	/** Only when done. */
	result?: RunComparisonResult;
	/** Jobs waiting when this one finished. */
	queueLen: number;
}

/** The pipeline, injectable for tests. Must kill its engine when the signal aborts. */
export type RunFn = (
	input: RunComparisonInput,
	opts: { signal: AbortSignal },
) => Promise<RunComparisonResult>;

export interface JobRunnerOptions {
	concurrency?: number;
	maxQueued?: number;
	deadlineMs?: number;
	retentionMs?: number;
	run?: RunFn;
	/** Called once when a job fails for a server-side reason (timeout, engine crash), never for bad input or cancel. */
	onServerFailure?: (job: string) => void;
}

interface Entry {
	id: string;
	input: RunComparisonInput | undefined;
	state: JobState;
	startedAt: number;
	endedAt?: number;
	failure?: JobFailure;
	result?: RunComparisonResult;
	preset?: RunComparisonInput["preset"];
	runAt?: number;
	ctl?: AbortController;
	deadline?: NodeJS.Timeout;
	drop?: NodeJS.Timeout;
}

/** Bad input fails immediately and is not refunded; anything else is the server's fault. */
function isInputError(e: unknown): boolean {
	return (
		e instanceof DecodeError ||
		e instanceof ParseError ||
		e instanceof UnsupportedTreeVersionError
	);
}

export class JobRunner {
	private readonly concurrency: number;
	private readonly maxQueued: number;
	private readonly deadlineMs: number;
	private readonly retentionMs: number;
	private readonly run: RunFn;
	private readonly onServerFailure?: (job: string) => void;
	private readonly jobs = new Map<string, Entry>();
	private readonly queue: Entry[] = [];
	private running = 0;
	private readonly finishListeners: ((f: JobFinish) => void)[] = [];

	constructor(opts: JobRunnerOptions = {}) {
		this.concurrency = opts.concurrency ?? 2;
		this.maxQueued = opts.maxQueued ?? 8;
		this.deadlineMs = opts.deadlineMs ?? 150_000;
		this.retentionMs = opts.retentionMs ?? 10 * 60_000;
		this.run = opts.run ?? ((i, o) => runComparison(i, o));
		this.onServerFailure = opts.onServerFailure;
	}

	/** position is 0 when the job started at once, else its 1-based place in the queue. Throws Busy when full. */
	submit(input: RunComparisonInput): { job: string; position: number } {
		if (this.running >= this.concurrency && this.queue.length >= this.maxQueued)
			throw new Busy();
		const e: Entry = {
			id: randomBytes(16).toString("base64url"),
			input,
			preset: input.preset,
			state: "queued",
			startedAt: Date.now(),
		};
		this.jobs.set(e.id, e);
		this.queue.push(e);
		this.pump();
		return { job: e.id, position: this.queue.indexOf(e) + 1 };
	}

	/** R-28: called once per job when it reaches done, failed or cancelled. A throwing listener is ignored. */
	onFinish(fn: (f: JobFinish) => void): void {
		this.finishListeners.push(fn);
	}

	/** Counts only; no ids. */
	stats(): { queue: number; running: number } {
		return { queue: this.queue.length, running: this.running };
	}

	status(job: string): JobStatus | undefined {
		const e = this.jobs.get(job);
		if (!e) return undefined;
		const s: JobStatus = {
			state: e.state,
			elapsedMs: (e.endedAt ?? Date.now()) - e.startedAt,
		};
		if (e.state === "queued") s.position = this.queue.indexOf(e) + 1;
		if (e.failure) s.failure = e.failure;
		return s;
	}

	/** Returns a done result once, then forgets the job. Anything else: undefined. */
	take(job: string): RunComparisonResult | undefined {
		const e = this.jobs.get(job);
		if (e?.state !== "done" || !e.result) return undefined;
		const r = e.result;
		this.forget(e);
		return r;
	}

	/** Dequeues a queued job or kills the running one. False if unknown or already finished. */
	cancel(job: string): boolean {
		const e = this.jobs.get(job);
		if (!e) return false;
		if (e.state === "queued") {
			this.queue.splice(this.queue.indexOf(e), 1);
			this.finish(e, "cancelled");
			return true;
		}
		if (e.state === "running") {
			this.finish(e, "cancelled");
			this.pump();
			return true;
		}
		return false;
	}

	private pump(): void {
		while (this.running < this.concurrency && this.queue.length > 0) {
			this.start(this.queue.shift() as Entry);
		}
	}

	private start(e: Entry): void {
		const ctl = new AbortController();
		e.ctl = ctl;
		e.state = "running";
		e.runAt = Date.now();
		this.running++;
		e.deadline = setTimeout(() => {
			if (e.state !== "running") return;
			this.finish(e, "failed", new Timeout(this.deadlineMs));
			this.pump();
		}, this.deadlineMs);
		e.deadline.unref?.();
		const input = e.input as RunComparisonInput;
		let p: Promise<RunComparisonResult>;
		try {
			p = this.run(input, { signal: ctl.signal });
		} catch (err) {
			p = Promise.reject(err);
		}
		p.then(
			(result) => {
				if (e.state !== "running") return;
				e.result = result;
				this.finish(e, "done");
				this.pump();
			},
			(err: unknown) => {
				if (e.state !== "running") return;
				this.finish(e, "failed", err);
				this.pump();
			},
		);
	}

	/** Moves a running/queued job to a final state, kills its engine, arms retention. */
	private finish(e: Entry, state: JobState, err?: unknown): void {
		const wasRunning = e.state === "running";
		e.state = state;
		e.endedAt = Date.now();
		e.input = undefined;
		clearTimeout(e.deadline);
		if (wasRunning) {
			this.running--;
			// A finished run's signal is harmless; an unfinished one kills its engine.
			if (state !== "done") e.ctl?.abort();
		}
		const serverFailure = state === "failed" && this.recordFailure(e, err);
		this.notify(e, serverFailure);
		e.drop = setTimeout(() => this.forget(e), this.retentionMs);
		e.drop.unref?.();
	}

	/** Stores the failure; true (and the refund hook called) when it was not the input's fault. */
	private recordFailure(e: Entry, err: unknown): boolean {
		const x = err instanceof Error ? err : new Error(String(err));
		// DecodeError/ParseError do not set .name, so fall back to the class name.
		e.failure = {
			name: x.name === "Error" ? x.constructor.name : x.name,
			message: x.message,
		};
		const code = (x as { code?: unknown }).code;
		if (typeof code === "number") e.failure.code = code;
		if (isInputError(err)) return false;
		try {
			this.onServerFailure?.(e.id);
		} catch {
			// a throwing refund hook must not break the queue
		}
		return true;
	}

	/** R-28: tells each finish listener; a throwing listener must not break the queue. */
	private notify(e: Entry, serverFailure: boolean): void {
		const end = e.endedAt ?? Date.now();
		const info: JobFinish = {
			job: e.id,
			state: e.state as JobFinish["state"],
			serverFailure,
			durationMs: e.runAt === undefined ? 0 : end - e.runAt,
			preset: e.preset,
			queueLen: this.queue.length,
		};
		if (e.failure) info.failure = e.failure;
		if (e.result) info.result = e.result;
		for (const fn of this.finishListeners) {
			try {
				fn(info);
			} catch {
				// ignored
			}
		}
	}

	private forget(e: Entry): void {
		clearTimeout(e.drop);
		clearTimeout(e.deadline);
		this.jobs.delete(e.id);
	}
}
