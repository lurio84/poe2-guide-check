import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, test } from "vitest";
import {
	buildFileErrorCode,
	classifyGuide,
	GuideSetChoiceError,
	listGuideStages,
	readGuideSets,
	STAGE_ADVICE,
} from "../../browser/worker/guide-input.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import type { GuideStages } from "../../src/guide-sets.ts";
import {
	BUILD_FILE_WITH_GUIDE_SETS_MESSAGE,
	BuildFileGuideError,
} from "../../src/input/build-file-guide.ts";
import { stageWarning } from "../../src/report/stage-warning.ts";
import { multisetCode } from "../engine/_multiset.ts";

// R-19 app picker (spec/R-19.md, "Guide stages and the app's picker"): the page's pure functions are
// read from its own script, the mock worker runs in a vm, the worker's input functions are called
// directly. The engine side is tests/engine/browser-guide-stages.test.ts; clicks: app-flow.mjs.

const read = (file: string) =>
	readFileSync(new URL(`../../browser/page/${file}`, import.meta.url), "utf8");
const page = read("index.html");
const mockSource = read("mock-worker.js");
const F6 = readFileSync("tests/fixtures/F6/guide.txt", "utf8").trim();
const F4 = readFileSync("tests/fixtures/F4/guide.txt", "utf8").trim();
const MIN_BUILD = JSON.stringify({ version: 1, name: "x" });

type Choice = { value: string; label: string; off: boolean };
const model = (() => {
	const m = /GUIDE-STAGES:start[^\n]*\n([\s\S]*?)\/\/ GUIDE-STAGES:end/.exec(
		page,
	);
	if (!m) throw new Error("page stage functions not found");
	return new Function(
		`${m[1]}\nreturn { stageChoices, choiceSets, stageNote };`,
	)() as {
		stageChoices: (list: GuideStages) => Choice[];
		choiceSets: (
			list: GuideStages,
			choice: string,
			parts: Record<string, string>,
		) => Record<string, string> | null;
		stageNote: (list: GuideStages, choice: string) => string;
	};
})();
const stagesOf = async (code: string) => {
	const list = await listGuideStages(code);
	if (!list) throw new Error("no stages");
	return list;
};

describe("R-19 page: the stage list", () => {
	test("[R-19] stages in the guide's order, the author's pick is the default", async () => {
		expect(model.stageChoices(await stagesOf(multisetCode))).toEqual([
			{ value: "s0", label: "Act1", off: false },
			{ value: "s1", label: "Act2", off: false },
			{ value: "saved", label: "Act3 (author's default)", off: false },
			{ value: "s3", label: "Act4", off: false },
			{ value: "s4", label: "Act5", off: false },
		]);
	});

	test("[R-19] F6: Early Access stages are off, the parts can be picked", async () => {
		const list = await stagesOf(F6);
		const choices = model.stageChoices(list);
		expect(choices.filter((c) => !c.off).map((c) => c.value)).toEqual([
			"saved",
			"each",
		]);
		expect(choices.filter((c) => c.off)).toHaveLength(5);
		expect(model.stageNote(list, "saved")).toBe(
			"Only this stage uses the 1.0 passive tree, so it is the one compared, whatever its name says. The other 5 are on an Early Access tree.",
		);
	});

	test("[R-19] a mix of sets is offered as its author saved it, and unlinked sets are explained", async () => {
		const list = await stagesOf(multisetCode);
		const loose = { ...list, stages: [], pickEach: true };
		expect(model.stageChoices(loose).map((c) => c.label)).toEqual([
			"As its author saved it",
			"Pick each part myself",
		]);
		expect(model.stageNote(loose, "saved")).toContain(
			"their names don't match each other",
		);
	});

	test("[R-19] the default sends no sets, a stage sends its own, an unknown choice throws", async () => {
		const list = await stagesOf(multisetCode);
		expect(model.choiceSets(list, "saved", {})).toBeNull();
		expect(model.choiceSets(list, "s3", {})).toEqual({
			tree: "4",
			skills: "3",
			items: "3",
			config: "3",
		});
		for (const bad of ["s5", "s-1", "", "Act5", "each"])
			expect(() => model.choiceSets(list, bad, {})).toThrow(/no such stage/);
		const f6 = await stagesOf(F6);
		const parts = { tree: "1", skills: "5", items: "5", config: "5" };
		expect(model.choiceSets(f6, "each", parts)).toEqual(parts);
	});

	test("[R-19] a choice belongs to one guide code", () => {
		expect(page).toContain("if (stage.guide === guide) return;");
		expect(page).toContain("if (stage.guide !== guide) throw new Error(");
		expect(page).toContain("if (m.id !== stage.id) return;");
		expect(page).toContain("...(sets ? { guideSets: sets } : {})");
	});
});

describe("R-19 worker: the sets of a run", () => {
	test("[R-19] stages are listed for a code only, and an unreadable code lists nothing", async () => {
		expect(await listGuideStages(F4)).toBeNull();
		expect(await listGuideStages(MIN_BUILD)).toBeNull();
		expect(await listGuideStages("eNrtfWtz2ziy6OfR")).toBeNull();
	});

	test("[R-19] no guideSets means the active sets; anything but known kinds with text throws", () => {
		expect(readGuideSets(undefined)).toBeUndefined();
		expect(readGuideSets({ tree: "2", items: "Endgame" })).toEqual({
			tree: "2",
			items: "Endgame",
		});
		for (const bad of [null, {}, [], "2", { gear: "2" }, { tree: 2 }])
			expect(() => readGuideSets(bad)).toThrow(GuideSetChoiceError);
	});

	test("[R-19] guideSets with a .build guide is refused as in the CLI", () => {
		let err: unknown;
		try {
			classifyGuide(MIN_BUILD, "eNrt", { tree: "2" });
		} catch (e) {
			err = e;
		}
		expect(err).toBeInstanceOf(BuildFileGuideError);
		expect((err as Error).message).toBe(BUILD_FILE_WITH_GUIDE_SETS_MESSAGE);
		expect(buildFileErrorCode(err as BuildFileGuideError)).toBe("bad_request");
	});

	test("[R-19] in the app the levelling-stage notice ends with the picker, the rest is the CLI's", () => {
		const set = (title: string, i: number) => ({ id: String(i + 1), title });
		const list = ["Level 1-6", "Endgame"].map(set);
		const compare = {
			basis: {
				guideSets: {
					used: { tree: "1", skills: "1", items: "1", config: "1" },
					available: { tree: list, skills: list, items: list, config: list },
				},
			},
			tree: { guide: { passivePoints: 5 }, user: { level: 90 } },
		} as unknown as CompareReport;
		const [app, cli] = [
			stageWarning(compare, STAGE_ADVICE),
			stageWarning(compare),
		];
		expect(app).toMatch(
			/also has "Endgame"\. To compare one of those, pick it under "Guide stage"/,
		);
		const shared = (text?: string) => text?.split("To compare one of those")[0];
		expect(shared(app)).toBe(shared(cli));
	});

	test("[R-19] protocol.md has the stages message and run.guideSets", () => {
		const protocol = read("protocol.md");
		expect(protocol).toContain('{type:"stages", id:number, guide:string}');
		expect(protocol).toContain("guideSets?:object");
	});
});

describe("R-19 mock worker", () => {
	const ask = (msg: unknown) =>
		new Promise<Record<string, unknown>>((resolve) => {
			const self: Record<string, unknown> = {
				location: { href: "http://localhost/mock-worker.js" },
				postMessage: (m: Record<string, unknown>) => {
					if (m.type !== "progress") resolve(m);
				},
			};
			runInNewContext(mockSource, {
				self,
				URL,
				setTimeout: (f: () => void) => f(),
				fetch: async () => ({ ok: true, text: async () => "<html></html>" }),
			});
			(self.onmessage as (ev: unknown) => void)({ data: msg });
		});

	test("[R-19] answers with a list of the real shape, and none for a .build guide", async () => {
		const got = await ask({ type: "stages", id: 7, guide: "eNrt" });
		expect(got).toMatchObject({ type: "stages", id: 7 });
		const real = await stagesOf(F6);
		const list = got.stages as GuideStages;
		const shape = (l: GuideStages) => [
			Object.keys(l).sort(),
			Object.keys(l.stages[0] ?? {}).sort(),
			Object.keys(l.kinds[0] ?? {}).sort(),
			Object.keys(l.kinds[0]?.sets[0] ?? {}).sort(),
		];
		expect(shape(list)).toEqual(shape(real));
		expect(
			(await ask({ type: "stages", id: 8, guide: MIN_BUILD })).stages,
		).toBeNull();
	});

	test("[R-19] refuses a set it did not list", async () => {
		const run = { type: "run", guide: "eNrt", user: "eNrt" };
		expect(await ask({ ...run, guideSets: { items: "4" } })).toMatchObject({
			type: "result",
		});
		expect(await ask({ ...run, guideSets: { items: "9" } })).toMatchObject({
			type: "error",
			code: "bad_set",
		});
	});
});
