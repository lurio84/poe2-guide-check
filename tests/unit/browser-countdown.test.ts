import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// The "time left" countdown of the browser app. The model is read from the page's own script
// (PROGRESS-MODEL blocks) and driven with a fake clock and the event times of real runs.

const page = readFileSync(
	new URL("../../browser/page/index.html", import.meta.url),
	"utf8",
);

interface Model {
	cd: number | null;
	cdRate: number;
	rate: number;
}
interface Page {
	start(warm: boolean): Model;
	applyProgress(m: Model, msg: Record<string, unknown>): void;
	countdown(now: number, dt: number): string;
	remaining(now: number): number;
}

function loadModel(time: { now: number }): Page {
	const blocks = [
		...page.matchAll(
			/PROGRESS-MODEL:start.*\r?\n([\s\S]*?)\/\/ PROGRESS-MODEL:end/g,
		),
	].map((m) => m[1]);
	if (blocks.length !== 2) throw new Error("page model not found");
	return new Function(
		"performance",
		"clock",
		`${blocks.join("\n")}
		return { start: (warm) => (pm = newModel(warm)), applyProgress, countdown, remaining };`,
	)({ now: () => time.now }, (ms: number) =>
		String(Math.floor(ms / 1000)),
	) as Page;
}

type Ev = [seconds: number, msg: Record<string, unknown>];
const load = (done: number) => ({ stage: "load", done, total: 3 });
const step = (name: string, units: number) => ({
	stage: "measure",
	step: name,
	units,
	done: 0,
	total: units,
});
const loopEnd = { stage: "measure", done: 200, total: 200 };
const render = { stage: "render", done: 0, total: 1 };

// Cold runs recorded in Chromium on 2026-12-22 (seconds from the click).
const F4: { events: Ev[]; end: number } = {
	events: [
		[0.1, { stage: "boot", done: 0, total: 3 }],
		[2.86, load(1)],
		[3.27, load(2)],
		[9.11, load(3)],
		[13.79, step("candidates", 0)],
		[15.28, step("power", 182)],
		[24.25, step("loop", 6)],
		[27.82, loopEnd],
		[27.97, step("loop", 6)],
		[31.75, render],
	],
	end: 31.88,
};
const F5: { events: Ev[]; end: number } = {
	events: [
		[0.11, { stage: "boot", done: 0, total: 3 }],
		[2.75, load(1)],
		[3.42, load(2)],
		[8.94, load(3)],
		[15.51, step("candidates", 0)],
		[16.72, step("power", 64)],
		[20.86, step("loop", 18)],
		[35.42, loopEnd],
		[35.9, render],
	],
	end: 36.01,
};

const FRAME = 1 / 60;
const START = 1000; // ms; the page's clock is never 0

interface Shown {
	t: number;
	left: number; // seconds really left
	text: string;
	cd: number;
}

/** Replays a run frame by frame; `at` maps a recorded second to a second of this run. */
function replay(
	run: { events: Ev[]; end: number },
	at: (s: number) => number = (s) => s,
	hidden?: [from: number, to: number],
): { shown: Shown[]; texts: string[] } {
	const time = { now: START };
	const p = loadModel(time);
	const m = p.start(false);
	const end = at(run.end);
	const queue = run.events.map(([s, msg]): Ev => [at(s), msg]);
	const shown: Shown[] = [];
	const texts: string[] = [];
	let last = 0;
	for (let t = FRAME; t < end; t += FRAME) {
		while (queue[0] && queue[0][0] <= t) {
			const [s, msg] = queue.shift() as Ev;
			time.now = START + s * 1000;
			p.applyProgress(m, msg);
		}
		if (hidden && t > hidden[0] && t < hidden[1]) continue; // no frames
		time.now = START + t * 1000;
		const text = p.countdown(time.now, t - last);
		last = t;
		texts.push(text);
		if (m.cd !== null) shown.push({ t, left: end - t, text, cd: m.cd });
	}
	return { shown, texts };
}

const seconds = (s: Shown) => (s.text === "almost done" ? 0 : Number(s.text));

function expectHonest(shown: Shown[], end: number): void {
	for (const s of shown) {
		if (s.t < end / 2) continue;
		expect(seconds(s) - s.left).toBeLessThanOrEqual(
			Math.max(15, 0.25 * s.left),
		);
	}
}

/** Never up, and at most one displayed second per frame. */
function expectSmooth(shown: Shown[]): void {
	for (let i = 1; i < shown.length; i++) {
		const drop = (shown[i - 1] as Shown).cd - (shown[i] as Shown).cd;
		expect(drop).toBeGreaterThanOrEqual(0);
		expect(drop).toBeLessThan(0.2);
	}
}

// A machine k times slower, and a boot (wasm compile) that alone takes 2.5x.
const slower = (k: number) => (s: number) => s * k;
const slowBoot = (s: number) => (s < 2.8 ? s * 2.5 : s + 2.8 * 1.5);

describe("browser page countdown", () => {
	test.each([
		["F4", F4, slower(1)],
		["F5", F5, slower(1)],
		["F4, machine 2x slower", F4, slower(2)],
		["F5, machine 2x slower", F5, slower(2)],
		["F4, slow boot only", F4, slowBoot],
		["F5, slow boot only", F5, slowBoot],
	])(
		"[R-06] stays near the real time left in the second half: %s",
		(_name, run, at) => {
			const { shown, texts } = replay(run, at);
			expect(texts[0]).toBe("calculating\u2026");
			expect(shown.length).toBeGreaterThan(100);
			expectHonest(shown, at(run.end));
			expectSmooth(shown);
		},
	);

	/** Countdown in the middle of the setup with its value forced to `factor` times the model's. */
	function forced(factor: number) {
		const time = { now: START };
		const p = loadModel(time);
		const m = p.start(true);
		time.now += 4000;
		p.countdown(time.now, FRAME);
		m.cd = p.remaining(time.now) * factor;
		return { time, p, m };
	}

	test("[R-06] an estimate 3x too long converges smoothly to the model", () => {
		const { time, p, m } = forced(3);
		const model = p.remaining(time.now);
		expect((m.cd as number) - model).toBeGreaterThan(40);
		for (let t = 0; t < 12; t += FRAME) {
			const before = m.cd as number;
			time.now += FRAME * 1000;
			p.countdown(time.now, FRAME);
			expect(before - (m.cd as number)).toBeGreaterThanOrEqual(0);
			expect(before - (m.cd as number)).toBeLessThan(0.2);
		}
		expect((m.cd as number) - p.remaining(time.now)).toBeLessThan(6);
		// with no new events the model itself runs late and stops falling: allow for that
		expect(m.cd as number).toBeGreaterThan(p.remaining(time.now) - 4);
	});

	test("[R-06] an estimate that is too short slows down and never goes up", () => {
		const { time, p, m } = forced(0.4);
		for (let t = 0; t < 30; t += FRAME) {
			const before = m.cd as number;
			time.now += FRAME * 1000;
			p.countdown(time.now, FRAME);
			expect(m.cd as number).toBeLessThanOrEqual(before);
		}
		expect(m.cdRate).toBeLessThan(1);
		expect(p.countdown(time.now, FRAME)).toBe("almost done");
	});

	test("[R-06] a hidden tab follows wall time and the fast drain stops at the model", () => {
		const { shown } = replay(F4, slower(1), [10, 20]);
		const i = shown.findIndex((s) => s.t >= 20);
		const before = shown[i - 1] as Shown;
		const after = shown[i] as Shown;
		expect(before.cd - after.cd).toBeGreaterThan(6);
		expectHonest(shown, F4.end);

		const { time, p, m } = forced(3);
		time.now += 10_000;
		p.countdown(time.now, 10);
		expect(m.cd as number).toBeGreaterThanOrEqual(p.remaining(time.now) - 0.01);
	});
});
