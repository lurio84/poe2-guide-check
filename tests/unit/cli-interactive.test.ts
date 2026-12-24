import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import {
	AGAIN,
	type AnswerSide,
	CLOSE_PROMPT,
	FINISH_PASTE_PROMPT,
	GUIDE_PROMPT,
	type InteractiveRun,
	MINE_PROMPT,
	PRESET_PROMPT,
	parsePresetChoice,
	runInteractive,
} from "../../src/cli/interactive.ts";

/** Gives one answer per question, when it is asked, as a player does. */
function setup(
	answers: string[],
	runner?: (r: InteractiveRun) => Promise<{ htmlPath: string }>,
	check: (side: AnswerSide, answer: string) => string = (_side, a) => a,
) {
	const input = new PassThrough();
	const output = new PassThrough();
	const left = [...answers];
	let text = "";
	output.on("data", (c) => {
		text += String(c);
		const asked = text.endsWith(": ") || text.endsWith(CLOSE_PROMPT);
		const answer = asked ? left.shift() : undefined;
		if (answer !== undefined) setImmediate(() => input.write(`${answer}\n`));
	});
	const runs: InteractiveRun[] = [];
	const opened: string[] = [];
	const done = runInteractive({
		input,
		output,
		reportsDir: "R",
		check,
		pasteQuietMs: 10,
		now: () => new Date(2026, 11, 10, 9, 8, 7),
		runner:
			runner ??
			(async (r) => {
				runs.push(r);
				return { htmlPath: `${r.outDir}/report.html` };
			}),
		opener: (p) => {
			opened.push(p);
		},
	});
	return { done, runs, opened, text: () => text, input };
}

describe("[R-26] interactive mode", () => {
	it("[R-26] prompts in order, runs, opens the report path as an argument, waits for Enter", async () => {
		const guide = "eNrtXQ".repeat(500);
		const t = setup([guide, "https://pobb.in/abc123", "", ""]);
		expect(await t.done).toBe(0);
		const out = t.text();
		const order = [GUIDE_PROMPT, MINE_PROMPT, PRESET_PROMPT, CLOSE_PROMPT].map(
			(p) => out.indexOf(p),
		);
		expect(order.every((i) => i >= 0)).toBe(true);
		expect([...order].sort((a, b) => a - b)).toEqual(order);
		expect(t.runs).toEqual([
			{
				guide,
				mine: "https://pobb.in/abc123",
				preset: "pinnacle-boss",
				outDir: "R/20261210-090807",
			},
		]);
		expect(t.opened).toEqual(["R/20261210-090807/report.html"]);
	});

	it("[R-26] parses preset choices and defaults to pinnacle boss", () => {
		expect(parsePresetChoice("")).toBe("pinnacle-boss");
		expect(parsePresetChoice(" 1 ")).toBe("pinnacle-boss");
		expect(parsePresetChoice("2")).toBe("mapping");
		expect(parsePresetChoice("3")).toBe("none");
		expect(parsePresetChoice("mapping")).toBe("mapping");
		expect(parsePresetChoice("9")).toBeUndefined();
	});

	it("[R-26] passes the chosen preset to the runner", async () => {
		const t = setup(["a", "b", "3", ""]);
		await t.done;
		expect(t.runs[0]?.preset).toBe("none");
	});

	it("[R-26] a runner error prints the message and waits for Enter before closing", async () => {
		const t = setup(["a", "b", "1"], async () => {
			throw new Error("Invalid guide share code: nope");
		});
		let finished = false;
		void t.done.then(() => {
			finished = true;
		});
		await new Promise((r) => setTimeout(r, 50));
		expect(t.text()).toContain(
			"Something went wrong: Invalid guide share code: nope",
		);
		expect(t.text()).toContain(CLOSE_PROMPT);
		expect(finished).toBe(false);
		expect(t.opened).toEqual([]);
		t.input.write("\n");
		expect(await t.done).toBe(1);
	});

	it("[R-26] ends instead of hanging when stdin closes early", async () => {
		const t = setup([]);
		t.input.write("a\n");
		t.input.end();
		expect(await t.done).toBe(1);
	});
});

describe("[R-26-ask] each answer is checked when given", () => {
	it("[R-26-ask] an invalid preset or an empty paste is asked again, and the run goes on", async () => {
		const preset = setup(["a", "b", "x", "2", ""]);
		expect(await preset.done).toBe(0);
		expect(preset.text()).toContain("Type 1, 2 or 3");
		expect(preset.runs.map((r) => [r.guide, r.mine, r.preset])).toEqual([
			["a", "b", "mapping"],
		]);
		const empty = setup(["", "a", "b", "", ""]);
		expect(await empty.done).toBe(0);
		expect(empty.text()).toContain("Nothing was pasted");
		expect(empty.runs.map((r) => [r.guide, r.mine])).toEqual([["a", "b"]]);
	});

	/** Accepts only answers that start with "ok:"; a text with line breaks must be whole ("ok:...end"). */
	const strict = (side: AnswerSide, answer: string): string => {
		const good = answer.includes("\n")
			? /^ok:[\s\S]*end$/.test(answer)
			: /^ok:\w+$/.test(answer);
		if (!good) throw new Error(`bad ${side} answer`);
		return answer;
	};

	it("[R-26-ask] a wrong code asks again for that build only, and keeps the good one", async () => {
		const t = setup(
			["ok:guide", "cut", "also cut", "ok:mine", "", ""],
			undefined,
			strict,
		);
		expect(await t.done).toBe(0);
		expect(t.runs.map((r) => [r.guide, r.mine])).toEqual([
			["ok:guide", "ok:mine"],
		]);
		expect(t.text().split(GUIDE_PROMPT)).toHaveLength(2);
		expect(t.text().split(`bad mine answer\n${AGAIN.mine}`)).toHaveLength(3);
		expect(t.text()).not.toContain(AGAIN.guide);
	});

	it("[R-26-ask] a paste with line breaks is one answer, also when its last line waits for Enter", async () => {
		const whole = setup(
			["ok:\n{\n  end", "ok:mine", "", ""],
			undefined,
			strict,
		);
		expect(await whole.done).toBe(0);
		expect(whole.runs[0]?.guide).toBe("ok:\n{\n  end");
		expect(whole.text()).not.toContain(FINISH_PASTE_PROMPT);
		const waiting = setup(
			["ok:\n{", "  end", "ok:mine", "", ""],
			undefined,
			strict,
		);
		expect(await waiting.done).toBe(0);
		expect(waiting.runs[0]?.guide).toBe("ok:\n{\n  end");
		expect(waiting.text()).toContain(FINISH_PASTE_PROMPT);
	});

	it("[R-26-ask] a wrong paste with line breaks answers no other question", async () => {
		const t = setup(
			["{\n  a\n\n1\n2\n}", "", "ok:guide", "ok:mine", "3", ""],
			undefined,
			strict,
		);
		expect(await t.done).toBe(0);
		expect(t.runs.map((r) => [r.guide, r.mine, r.preset])).toEqual([
			["ok:guide", "ok:mine", "none"],
		]);
	});

	it("[R-26-ask] a blank line after a code neither answers the next question nor picks the preset", async () => {
		const t = setup(["ok:guide\n", "ok:mine\n", "2", ""], undefined, strict);
		expect(await t.done).toBe(0);
		expect(t.text()).not.toContain("Nothing was pasted");
		expect(t.runs[0]?.preset).toBe("mapping");
	});

	it("[R-26-ask] lines typed during the run do not close the window", async () => {
		let input: PassThrough | undefined;
		const t = setup(["a", "b", ""], async () => {
			input?.write("\n\n\n");
			await new Promise((r) => setTimeout(r, 5));
			throw new Error("the engine failed");
		});
		input = t.input;
		let finished = false;
		void t.done.then(() => {
			finished = true;
		});
		await vi.waitFor(() => expect(t.text().endsWith(CLOSE_PROMPT)).toBe(true), {
			timeout: 4000,
		});
		expect(t.text()).toContain("Something went wrong: the engine failed");
		await new Promise((r) => setTimeout(r, 30));
		expect(finished).toBe(false);
		t.input.write("\n");
		expect(await t.done).toBe(1);
	});
});
