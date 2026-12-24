import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import {
	listGuideStages,
	readGuideStages,
} from "../../browser/worker/guide-input.ts";
import { decodeShareCode } from "../../src/decode.ts";
import type { GuideStages } from "../../src/guide-sets.ts";
import { multisetXml } from "../engine/_multiset.ts";

// R-19 app picker: what is picked first and what the note under it says, with stages a comparison
// refuses. The page's pure functions are read from its own script; clicks: app-flow.mjs.

const page = readFileSync(
	new URL("../../browser/page/index.html", import.meta.url),
	"utf8",
);
type Choice = { value: string; label: string; off: boolean; why?: string };
const model = (() => {
	const m = /GUIDE-STAGES:start[^\n]*\n([\s\S]*?)\/\/ GUIDE-STAGES:end/.exec(
		page,
	);
	if (!m) throw new Error("page stage functions not found");
	return new Function(
		`${m[1]}\nreturn { stageChoices, firstChoice, startParts, stageNote, stageNameFor, choiceSets };`,
	)() as {
		stageChoices: (list: GuideStages) => Choice[];
		firstChoice: (list: GuideStages) => {
			choice: string;
			parts: Record<string, string>;
		};
		startParts: (list: GuideStages) => Record<string, string>;
		stageNote: (list: GuideStages, choice: string) => string;
		stageNameFor: (
			list: GuideStages,
			sets: Record<string, string> | null,
		) => string;
		choiceSets: (
			list: GuideStages,
			choice: string,
			parts: Record<string, string>,
		) => Record<string, string> | null;
	};
})();

const encode = (xml: string) => deflateSync(xml).toString("base64");
/** The synthetic five-stage guide (active: Act3) with some trees on 0_5 and some item sets on weapon set 3. */
const guide = ({ early = [], third = [] }: Record<string, string[]>) => {
	let xml = multisetXml;
	for (const name of early ?? [])
		xml = xml.replace(
			new RegExp(`(<Spec title="${name}"[^>]*treeVersion=")[^"]*`),
			"$10_5",
		);
	for (const name of third ?? [])
		xml = xml.replace(
			new RegExp(`<ItemSet(?=[^>]* title="${name}")([^>]*)>`),
			(tag) =>
				tag
					.replace(/ weaponSet="[^"]*"/, "")
					.replace("<ItemSet", '<ItemSet weaponSet="3"'),
		);
	return xml;
};
const listOf = async (changes: Record<string, string[]>) => {
	const list = await listGuideStages(encode(guide(changes)));
	if (!list) throw new Error("no stages");
	return list;
};
const ACTS = ["Act1", "Act2", "Act3", "Act4", "Act5"];
const but = (...keep: string[]) => ACTS.filter((a) => !keep.includes(a));

describe("R-19 page: stages a comparison refuses", () => {
	test("[R-19] a stage saved with weapon set 3 active is off, with its reason, and reachable part by part", async () => {
		const list = await listOf({ third: ["Act4"] });
		const act4 = model
			.stageChoices(list)
			.find((c) => c.label.startsWith("Act4"));
		expect(act4).toMatchObject({
			off: true,
			why: "Weapon set 3 active, can't be compared",
		});
		expect(list.pickEach).toBe(true);
		const items = list.kinds.find((k) => k.kind === "items");
		expect(items?.sets.filter((s) => s.weaponSet3).map((s) => s.name)).toEqual([
			"Act4",
		]);
		expect(model.stageNote(list, "saved")).toBe(
			"This guide has 5 stages. Pick the one closest to your level. 1 is greyed out: it was saved with weapon set 3 active.",
		);
	});

	test("[R-19] the note says which stage to pick, and what the greyed out ones are", async () => {
		expect(model.stageNote(await listOf({}), "saved")).toBe(
			"This guide has 5 stages, such as levelling or endgame. Pick the one closest to your level.",
		);
		expect(
			model.stageNote(await listOf({ early: ["Act1", "Act5"] }), "saved"),
		).toBe(
			"This guide has 5 stages. Pick the one closest to your level. 2 are greyed out: they use an Early Access passive tree.",
		);
		const both = await listOf({ early: ["Act1"], third: ["Act2"] });
		expect(model.stageNote(both, "saved")).toMatch(
			/1 is greyed out: it uses an Early Access passive tree\. 1 is greyed out: it was saved with weapon set 3 active\.$/,
		);
	});

	test("[R-19] a guide saved on a stage that can't be compared never starts on it", async () => {
		const one = await listOf({ early: but("Act5") });
		expect(model.firstChoice(one)).toEqual({ choice: "s4", parts: {} });
		expect(model.choiceSets(one, "s4", {})).toEqual({
			tree: "5",
			skills: "5",
			items: "5",
			config: "5",
		});
		expect(model.stageNote(one, "s4")).toBe(
			"This guide was saved on an Early Access passive tree, which can't be compared. This is its only stage that can.",
		);

		// several: the player picks, and no run starts before that
		const several = await listOf({ early: ["Act3"] });
		expect(model.firstChoice(several)).toEqual({ choice: "", parts: {} });
		expect(model.stageChoices(several)[0]).toMatchObject({
			value: "",
			label: "Pick a stage",
			off: false,
		});
		expect(model.stageNote(several, "")).toContain(
			"Pick the stage closest to your level.",
		);
		expect(() => model.choiceSets(several, "", {})).toThrow(/no such stage/);
		// once picked, the plain notes
		expect(model.stageNote(several, "s4")).toMatch(
			/^This guide has 5 stages\./,
		);
		expect(model.stageNote(one, "each")).toMatch(/^Each part comes from/);
		expect(page).toContain('"Pick a guide stage to compare."');

		const third = await listOf({ third: ["Act3"] });
		expect(model.firstChoice(third).choice).toBe("");
		expect(model.stageNote(third, "")).toMatch(
			/^This guide was saved with weapon set 3 active, which can't be compared\./,
		);
	});

	test("[R-19] no complete stage left: part by part, on sets that can be compared", async () => {
		// Act1's tree and Act5's items are the only ones left, so no stage is whole
		const list = await listOf({ early: but("Act1"), third: ["Act1", "Act3"] });
		expect(model.firstChoice(list)).toEqual({
			choice: "each",
			parts: { tree: "1", skills: "4", items: "2", config: "4" },
		});
		expect(model.stageNote(list, "each")).toContain(
			"Pick the parts to compare.",
		);
	});

	test("[R-19] a guide with nothing to compare says so before a run", async () => {
		expect(await readGuideStages(encode(guide({ early: ACTS })))).toEqual({
			stages: null,
			refused: "early-access",
		});
		expect(await readGuideStages(encode(guide({ third: ACTS })))).toEqual({
			stages: null,
			refused: "weapon-set-3",
		});
		const old = readFileSync(
			"tests/fixtures/unit/tree04-shaman.txt",
			"utf8",
		).trim();
		expect((await readGuideStages(old)).refused).toBe("early-access");
		const f4 = readFileSync("tests/fixtures/F4/guide.txt", "utf8").trim();
		expect(await readGuideStages(f4)).toEqual({ stages: null });
		for (const kind of ["early-access", "weapon-set-3"])
			expect(page).toContain(`"${kind}": "This guide was `);
	});

	test("[R-19] a long name is cut before the author's mark, and the stage on screen is named", async () => {
		const long = "Early endgame maps, budget Energy Shield version, ".repeat(3);
		const xml = decodeShareCode(encode(multisetXml)).replaceAll(
			'title="Act3"',
			`title="${long}"`,
		);
		const list = (await listGuideStages(encode(xml))) as GuideStages;
		const saved = model.stageChoices(list).find((c) => c.value === "saved");
		expect(saved?.label).toMatch(
			/^Early endgame.{60,70}\u2026 \(author's default\)$/,
		);
		expect(saved).toMatchObject({ title: long.trim() });
		expect(model.stageNameFor(list, null)).toMatch(/^"Early endgame.*\u2026"$/);
		const act5 = model.choiceSets(list, "s4", {});
		expect(model.stageNameFor(list, act5)).toBe('"Act5"');
		expect(model.stageNameFor(list, { ...act5, items: "1" })).toBe(
			"the parts you picked",
		);
	});
});
