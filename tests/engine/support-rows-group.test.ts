import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import {
	buildFullReport,
	buildRankedDifferences,
	renderMarkdown,
} from "../../src/report/render.ts";
import {
	addGem,
	gemTag,
	groupOf,
	savedOn,
	supportTag,
} from "./_group-edits.ts";
import { edit, itemBench, pct, TOL, xmlOf } from "./_item-edits.ts";

// R-17s (spec/R-17.md): which guide group the `support:` rows try. F6's guide is saved on Rend (group 1) and holds the
// user's main skill, Hollow Focus, as group 2. Expected numbers are PoB's for the user's XML with that gem added.

const GUIDE = xmlOf("F6/guide.txt");
const USER = xmlOf("F6/user.txt");
const F7 = xmlOf("F7/guide.txt");
const SKILL = "Hollow Focus";

describe("[R-17s] support rows come from the guide's group of the user's main skill", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const { report, oracle } = itemBench(() => host);

	test("[R-17s] a guide that differs only in the skill it was saved on has no difference", async () => {
		const r = await report(savedOn(F7, 9), F7, "none");
		expect(r.mainSkill.guide.switchedFrom?.gem).toBe("Arctic Armour");
		expect(r.rows.filter((x) => !x.zero)).toEqual([]);
		expect(buildRankedDifferences(r)).toEqual([]);
	}, 300_000);

	test("[R-17s] the skill the guide was saved on changes no row, unit or claim", async () => {
		const read = async (group: number) => {
			const r = await report(savedOn(GUIDE, group), USER, "none");
			return { rows: r.rows, units: r.units, unmapped: r.unmappedRows };
		};
		const onUsersSkill = await read(2);
		for (const group of [1, 5, 10])
			expect(await read(group), `saved on ${group}`).toEqual(onUsersSkill);
	}, 600_000);

	test("[R-17s] each nonzero support row is PoB's number for that gem alone and belongs to a unit", async () => {
		const r = await report(savedOn(GUIDE, 5), USER, "none");
		const rows = r.rows.filter((x) => x.key.startsWith("support:") && !x.zero);
		expect(rows.map((x) => x.key).sort()).toEqual([
			"support:2:Close Combat II",
			"support:2:Heft",
		]);
		const before = await oracle(r, USER, "dps");
		for (const row of rows) {
			expect(r.unmappedRows).not.toContain(row.key);
			const gem = gemTag(GUIDE, SKILL, row.key.split(":")[2]);
			const after = await oracle(r, addGem(USER, SKILL, gem), "dps");
			expect(Math.abs(row.dpsPercent - pct(before, after))).toBeLessThan(TOL);
		}
	}, 300_000);

	test("[R-17s] the guide has the skill twice: the supports of the group the headline reads", async () => {
		// F7's user has Spark as group 7, its last one.
		const build = xmlOf("F7/user.txt");
		const full = groupOf(build, "Spark");
		const small = full.replace(
			/<Gem [^>]*nameSpec="(?!Spark"|Vilenta)[^>]*>/g,
			"",
		);
		const user = edit(build, full, small);
		const guide = savedOn(edit(user, "</SkillSet>", `${full}</SkillSet>`), 8);
		const r = await report(guide, user, "none");
		expect(r.mainSkill.guide.group).toBe(8);
		const row = r.rows.find((x) => x.key === "support:8:Rapid Casting II");
		const added = addGem(
			user,
			"Spark",
			gemTag(build, "Spark", "Rapid Casting II"),
		);
		const want = pct(
			await oracle(r, user, "dps"),
			await oracle(r, added, "dps"),
		);
		expect(want).toBeGreaterThan(1);
		expect(Math.abs((row?.dpsPercent ?? 0) - want)).toBeLessThan(TOL);
		expect(
			buildRankedDifferences(r).find((e) => e.key === row?.key)?.verdict,
		).toBe("adopt");
	}, 300_000);

	test("[R-17s] a guide without the user's main skill: the gem's number, and the skill the guide uses it on", async () => {
		const r = await report(xmlOf("F4/guide.txt"), USER);
		const { gem } = r.mainSkill.guide;
		expect(gem).not.toBe(SKILL);
		const rows = buildRankedDifferences(r).filter((e) =>
			e.key.startsWith("support:"),
		);
		const gain = rows.find((e) => e.name === "Concentrated Area");
		expect(gain?.dpsPercent).toBeGreaterThan(1);
		expect(gain?.verdict).toBe("try");
		for (const e of rows) {
			expect(e.verdict).not.toBe("adopt");
			expect(e.flags).toContain(`the guide uses it on ${gem}`);
		}
		const same = { guide: "1_0", user: "1_0", same: true };
		const md = renderMarkdown(
			buildFullReport(r, { tree: same, target: same, ok: true, warnings: [] }),
		);
		expect(md).toContain(
			`- support (add): Concentrated Area on your main skill (the guide uses it on ${gem}) — compare (${gain?.key})`,
		);
	}, 300_000);

	test("[R-17s] with five supports in the user's main group every support row is not legal", async () => {
		const user = [
			supportTag("Rapid Attacks II", "SupportRapidAttacksPlayerTwo"),
			supportTag("Rage III", "SupportRagePlayerThree"),
		].reduce((xml, tag) => addGem(xml, SKILL, tag), USER);
		const r = await report(savedOn(GUIDE, 5), user, "none");
		const rows = r.rows.filter((x) => x.key.startsWith("support:"));
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.filter((x) => x.illegal !== true)).toEqual([]);
	}, 300_000);
});
