import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	buildFullReport,
	plainSummaryOf,
	renderMarkdown,
} from "../../src/report/render.ts";
import {
	addGem,
	gemOff,
	inFullDps,
	savedOn,
	supportTag,
} from "./_group-edits.ts";
import { edit, itemBench, xmlOf } from "./_item-edits.ts";

// R-17t (spec/R-17.md). Builds are edits of the F7 pair. F7's user (Spark, group 7) shows a CombinedDPS line, so
// that is the stat when Full DPS cannot be used. PoB's Full DPS was infinite with Arc + Living Lightning II in it until
// v0.28.1 (PoB2 #3050 gave its Living Bolt a cast time). None of 127 real builds is infinite there with every group
// ticked, so these builds have a support count that Path of Building reads as infinite.

const USER = xmlOf("F7/user.txt");
const GUIDE = xmlOf("F7/guide.txt");

/** One more group with Arc: group 8 of the user. */
const ARC = edit(
	USER,
	"</SkillSet>",
	`<Skill enabled="true" includeInFullDPS="nil" label="" mainActiveSkill="1" set1="true" set2="true" set3="true"><Gem nameSpec="Arc" skillId="ArcPlayer" gemId="Metadata/Items/Gems/SkillGemArc" variantId="Arc" level="18" quality="20" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1" corruptLevel="0"/></Skill></SkillSet>`,
);
const ARC_LIVING = addGem(
	ARC,
	"Arc",
	edit(
		supportTag("Living Lightning II", "SupportLivingLightningPlayerTwo"),
		'count="1"',
		'count="1e999"',
	),
);
const INFINITE = inFullDps(ARC_LIVING, "Arc");
const TICKED = inFullDps(inFullDps(USER, "Spark"), "Orb of Storms");

const skipped = (r: CompareReport) =>
	(r as { skippedDpsStats?: unknown }).skippedDpsStats;
const header = (r: CompareReport) => {
	const version = { guide: "1_0", user: "1_0", same: true };
	const full = buildFullReport(r, {
		tree: version,
		target: version,
		ok: true,
		warnings: [],
	});
	return renderMarkdown(full).split("\n## ")[0] as string;
};
const ratio = (r: CompareReport) => plainSummaryOf(r)?.dpsRatio;

describe("[R-17t] the DPS stat is one both builds have", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const { report } = itemBench(() => host);

	test("[R-17t] the player's Full DPS is infinite: the report without it, plus a warning", async () => {
		const r = await report(GUIDE, INFINITE);
		const without = await report(GUIDE, ARC_LIVING);
		expect(without.dpsStat).toBe("CombinedDPS");
		expect(r.dpsStat).toBe("CombinedDPS");
		expect(r.rows).toEqual(without.rows);
		expect(r.units).toEqual(without.units);
		expect(r.profiles).toEqual(without.profiles);
		expect(skipped(r)).toEqual([
			{ stat: "FullDPS", reason: "infinite", user: true },
		]);
		expect(header(r)).toMatch(/> ⚠ .*infinite Full DPS for your build/);
		expect(skipped(without)).toBeUndefined();
		expect(header(without)).not.toContain("infinite");
	}, 600_000);

	test("[R-17t] the guide's Full DPS is infinite: the main skill on both sides, plus a warning", async () => {
		const r = await report(INFINITE, TICKED);
		expect(r.dpsStat).toBe("CombinedDPS");
		expect(ratio(r)).toBe(1);
		expect(skipped(r)).toEqual([
			{ stat: "FullDPS", reason: "infinite", guide: true },
		]);
		expect(header(r)).toMatch(/> ⚠ .*infinite Full DPS for the guide/);
	}, 300_000);

	test("[R-17t] only the player counts skills in Full DPS: the main skill on both sides", async () => {
		const r = await report(USER, TICKED);
		expect(r.dpsStat).toBe("CombinedDPS");
		expect(ratio(r)).toBe(1);
		expect(skipped(r)).toEqual([{ stat: "FullDPS", reason: "guide-has-none" }]);
		expect(header(r)).not.toContain("⚠");
		expect(header(r)).toContain("the guide counts none");
	}, 300_000);

	test("[R-17t] both count skills in Full DPS: it is the stat", async () => {
		const r = await report(TICKED, TICKED);
		expect(r.dpsStat).toBe("FullDPS");
		expect(ratio(r)).toBe(1);
		expect(skipped(r)).toBeUndefined();
	}, 300_000);

	test("[R-17t] a main skill without damage: Full DPS stays for the player's rows, without a ratio", async () => {
		// Group 4 is Ghost Dance. The user's Spark, the one skill counted in Full DPS, has a support switched off.
		const guide = savedOn(USER, 4);
		const user = gemOff(
			savedOn(inFullDps(USER, "Spark"), 4),
			"Spark",
			"Rapid Casting II",
		);
		const r = await report(guide, user);
		expect(r.dpsStat).toBe("FullDPS");
		const unit = r.units.find((u) => u.kind === "support");
		expect(unit?.measuredBy === "loop" && unit.dpsPct).toBeGreaterThan(1);
		expect(plainSummaryOf(r)).toMatchObject({
			dpsRatio: null,
			dpsWithheld: "full-dps",
		});
		expect(header(r)).toContain("DPS is not compared because");
	}, 300_000);

	test("[R-17t] a change that makes Full DPS infinite is not measured, and says why", async () => {
		// Saved on Ghost Dance (group 4), which has no damage: Full DPS stays although the ticks differ (R-17t rule 2).
		const guide = savedOn(inFullDps(ARC_LIVING, "Spark"), 4);
		const r = await report(guide, savedOn(inFullDps(ARC, "Arc"), 4));
		expect(r.dpsStat).toBe("FullDPS");
		const unit = r.units.find(
			(u) => u.kind === "support" && u.name === "Living Lightning II",
		);
		expect(unit).toMatchObject({ measuredBy: "none", reason: "other" });
		expect(unit).toHaveProperty("note", expect.stringContaining("infinite"));
	}, 300_000);
});
