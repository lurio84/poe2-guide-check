import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import {
	CLOSE_PROMPT,
	GUIDE_PROMPT,
	type InteractiveRun,
	MINE_PROMPT,
	PRESET_PROMPT,
	parsePresetChoice,
	runInteractive,
} from "../../src/cli/interactive.ts";

function setup(
	lines: string[],
	runner?: (r: InteractiveRun) => Promise<{ htmlPath: string }>,
) {
	const input = new PassThrough();
	const output = new PassThrough();
	let text = "";
	output.on("data", (c) => {
		text += String(c);
	});
	const runs: InteractiveRun[] = [];
	const opened: string[] = [];
	const done = runInteractive({
		input,
		output,
		reportsDir: "R",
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
	for (const l of lines) input.write(`${l}\n`);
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

	it("[R-26] an invalid preset or empty paste is a friendly error, not a run", async () => {
		const bad = setup(["a", "b", "x", ""]);
		expect(await bad.done).toBe(1);
		expect(bad.runs).toEqual([]);
		expect(bad.text()).toContain("Type 1, 2 or 3");
		const empty = setup(["", ""]);
		expect(await empty.done).toBe(1);
		expect(empty.text()).toContain("Nothing was pasted for the guide");
	});

	it("[R-26] ends instead of hanging when stdin closes early", async () => {
		const t = setup(["a"]);
		t.input.end();
		expect(await t.done).toBe(1);
	});
});
