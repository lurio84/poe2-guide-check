import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	buildRankedDifferences,
	selectHeadlines,
} from "../../src/report/render.ts";
import { replaceGem, savedOn, supportTag } from "./_group-edits.ts";
import { addMod, edit, xmlOf } from "./_item-edits.ts";

// R-11m (spec/R-11.md). The builds are fixtures edited by hand; the lines are PoB2's own words.
const BOAR = "Possessed by Spirit Of The Boar";
const IMPALE = "Critical Hits Impale";
const glovesId = (xml: string) =>
	Number(/<Slot itemId="(\d+)"[^>]*name="Gloves"/.exec(xml)?.[1]);

describe("lines Path of Building does not count (R-11m)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	const load = async (xml: string) =>
		(await host.call<{ buildId: number }>("load", { xml })).buildId;
	const factsOf = async (xml: string) =>
		await host.call<BuildFacts>("facts", { buildId: await load(xml) });
	const totals = async (xml: string) =>
		(
			await host.call<{ output: Record<string, number> }>("calc", {
				buildId: await load(xml),
				keys: ["CombinedDPS", "TotalEHP"],
			})
		).output;
	const compare = (guide: string, user: string) =>
		compareReport(host, guide, user, { preset: "pinnacle-boss" });
	const heads = (r: CompareReport) =>
		selectHeadlines(buildRankedDifferences(r));

	test("[R-11m] Practical Magic II for Brutality II: no verdict instead of yours is better", async () => {
		const user = savedOn(xmlOf("F4/guide.txt"), 5);
		const guide = replaceGem(
			user,
			"Thrashing Vines",
			"Brutality II",
			supportTag("Practical Magic II", "SupportPracticalMagicPlayerTwo"),
		);
		const { keepYours, noVerdict } = heads(await compare(guide, user));
		expect(keepYours).toEqual([]);
		expect(noVerdict).toHaveLength(1);
		expect(noVerdict[0]?.dpsPercent).toBeLessThan(-5);
		expect(noVerdict[0]?.verdict).toBe("not-counted");
		expect(noVerdict[0]?.noVerdict).toMatch(
			/^No verdict: Path of Building does not count "Gain 40% more Spell damage for 8 seconds on Heavy Stunning an enemy with Supported Skills" \(Practical Magic II\), so the guide's may be better than DPS -\d+\.\d % suggests\.$/,
		);
	}, 300_000);

	test("[R-11m] an item line PoB leaves out is in the facts, changes nothing, and is named when only the guide has it", async () => {
		const user = xmlOf("F5/user.txt");
		const id = glovesId(user);
		const worse = edit(user, "+32% to Cold Resistance\n", "");
		const guide = addMod(worse, id, BOAR);
		const gloves = (f: BuildFacts) =>
			f.items.slots.find((s) => s.slot === "Gloves")?.item?.uncounted ?? [];
		const before = gloves(await factsOf(worse));
		expect(gloves(await factsOf(guide))).toEqual([...before, BOAR]);
		expect(await totals(guide)).toEqual(await totals(worse));

		const only = heads(await compare(guide, user)).keepYours[0];
		expect(only?.key).toContain("Gloves");
		expect(only?.cardNotes).toContain(
			`Not counted by Path of Building: "${BOAR}" (guide's).`,
		);
		const both = heads(await compare(guide, addMod(user, id, BOAR)));
		expect(JSON.stringify(both.keepYours)).not.toContain("Not counted by");
	}, 300_000);

	test("[R-11m] an adopt card names the line of yours it would lose", async () => {
		const guide = xmlOf("F5/user.txt");
		const worse = edit(guide, "+32% to Cold Resistance\n", "");
		const user = addMod(worse, glovesId(worse), IMPALE);
		const [card] = heads(await compare(guide, user)).top;
		expect(card?.verdict).toBe("adopt");
		expect(card?.cardNotes).toContain(
			`Not counted by Path of Building: "${IMPALE}" (yours).`,
		);
	}, 300_000);

	test("[R-11m] a sentence on two lines is one, an author's note is none; a skill PoB has no text for does not stop the facts", async () => {
		const id = glovesId(xmlOf("F5/user.txt"));
		const xml = addMod(
			xmlOf("F5/user.txt"),
			id,
			"=== Any gloves with maximum Life are fine ===",
		);
		const split = addMod(
			addMod(
				xml,
				id,
				"Leeching Life from your Hits causes Allies in your Presence to",
			),
			id,
			"also Leech the same amount of Life",
		);
		const explode = addMod(
			split,
			id,
			"Enemies you Kill have a 10% chance to Explode, dealing a tenth of their maximum Life as Physical Damage",
		);
		const facts = await factsOf(explode);
		expect(facts.skills.groups.map((g) => g.source)).toContain("Explode");
		const uncounted = facts.items.slots.find((s) => s.slot === "Gloves")?.item
			?.uncounted;
		expect(uncounted).toContain(
			"Leeching Life from your Hits causes Allies in your Presence to also Leech the same amount of Life",
		);
		expect(uncounted?.join("\n")).not.toContain("===");
	}, 300_000);

	test("[R-11m] a line does not go on from one that Path of Building reads whole", async () => {
		const id = glovesId(xmlOf("F5/user.txt"));
		const gloves = async (lines: string[]) =>
			(
				await factsOf(
					lines.reduce((x, l) => addMod(x, id, l), xmlOf("F5/user.txt")),
				)
			).items.slots.find((s) => s.slot === "Gloves")?.item?.uncounted;
		// A saved code can hold the halves of a mod the other way round, under and over a mod of another kind.
		const second = "additional Elemental Infusion of the same type";
		const first = "18% chance when collecting an Elemental Infusion to gain an";
		const resistance = "+20% to Chaos Resistance";
		expect(await gloves([resistance, second, first, resistance])).toEqual(
			expect.arrayContaining([second, first]),
		);
		expect(await gloves([first, second])).toContain(`${first} ${second}`);
		// The one mod of v0.28.1 whose first line PoB reads whole (body armour, "until").
		const reserved =
			"Life that would be lost by taking Damage is instead Reserved";
		const until = "until you take no Damage to Life for 3 seconds";
		expect(await gloves([reserved, until])).toContain(`${reserved} ${until}`);
	}, 300_000);
});
