/**
 * R-28: one JSON line per finished web job. It carries counts, timings and fixed codes only: never
 * the IP or its HMAC, the share codes, links, job ids, or error text that could echo the input.
 */
import { DEFAULT_PRESET } from "../config/presets.ts";
import { ENGINE_MEMORY_LIMIT } from "../engine/host.ts";
import { loadSupportedTreeVersions } from "../version.ts";
import type { JobFailure, JobFinish, JobRunner } from "./jobs.ts";

/** Stable HTTP status and code for a failed job (shared with the R-23 error map). */
export function failureCode(f: JobFailure): { status: number; code: string } {
	switch (f.name) {
		case "DecodeError":
		case "ResolveError": // a pobb.in link that could not be fetched
			return { status: 400, code: "bad_code" };
		case "ParseError":
			return /^(No guide |Guide .* is ambiguous)/.test(f.message)
				? { status: 422, code: "bad_set" }
				: { status: 400, code: "bad_code" };
		case "UnsupportedTreeVersionError":
			return { status: 422, code: "unsupported_tree" };
		case "Timeout":
			return { status: 504, code: "timeout" };
		case "EngineError":
			return f.code === ENGINE_MEMORY_LIMIT
				? { status: 507, code: "too_heavy" }
				: { status: 500, code: "internal" };
		default:
			return { status: 500, code: "internal" };
	}
}

export interface JobLogLine {
	time: string;
	/** ok, cancelled, or the job's error code (bad_code, timeout, too_heavy, internal, ...). */
	outcome: string;
	durationMs: number;
	/** Engine peak memory; always null for now: the engine host does not record a peak yet. */
	peakRssMiB: number | null;
	queueLen: number;
	/** The character's tree version, only when it is one the tool supports (it comes from the input). */
	treeVersion: string | null;
	preset: string;
}

export function jobLogLine(f: JobFinish, now: Date = new Date()): JobLogLine {
	const outcome =
		f.state === "done"
			? "ok"
			: f.state === "cancelled"
				? "cancelled"
				: failureCode(f.failure ?? { name: "Error", message: "" }).code;
	const tv = f.result?.treeVersion;
	return {
		time: now.toISOString(),
		outcome,
		durationMs: Math.max(0, Math.round(f.durationMs)),
		peakRssMiB: null,
		queueLen: f.queueLen,
		treeVersion:
			tv !== undefined && loadSupportedTreeVersions().includes(tv) ? tv : null,
		preset: f.preset ?? DEFAULT_PRESET,
	};
}

/** Writes one line per finished job of this runner. Default writer: stdout. */
export function attachJobLog(
	runner: JobRunner,
	write: (line: string) => void = (l) => {
		process.stdout.write(l);
	},
	now: () => Date = () => new Date(),
): void {
	runner.onFinish((f) => {
		write(`${JSON.stringify(jobLogLine(f, now()))}\n`);
	});
}
