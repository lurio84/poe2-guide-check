import { describe, expect, test } from "vitest";
import type {
	CompareReport,
	DpsStat,
	MainSkill,
} from "../../src/compare/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-09l (spec/R-09.md "R-09l"). Target tests written by Claude: `test.fails` until the fix lands.
// The pure decider lives in a new module, `src/compare/stat-set-review.ts`, and the warning text in
// `src/report/stat-set.ts`. Both are loaded through non-literal dynamic imports so this file
// typechecks before they exist; each test then fails on its own. `MainSkill.statSet`,
// `MainSkill.statSetGem` and `CompareReport.statSetReview` are new, so the tests add them through
// widened local types. Values from the probes of 2026-12-09 (F2 committed fixture and F6 holdout,
// PoB2 601768b, pinnacle-boss realistic config) unless marked `// assumed:`.

type StatSetReading = {
	skillId: string;
	saved: number | null;
	effective: number;
	labels: string[];
};
type Main = MainSkill & {
	statSet?: StatSetReading;
	statSetGem?: { index: number; inFullDPS: boolean };
};
type StatSetSide = { saved: number | null; effective: number; label: string };
type StatSetReview = {
	key: string;
	status: "review";
	gem: string;
	guide: StatSetSide;
	user: StatSetSide;
	dpsStat: DpsStat;
	dps: number;
	dpsPercent: number;
	topWarning: boolean;
};
type StatSetReviewModule = {
	statSetReviewRequest(
		guide: Main,
		user: Main,
	): { group: number; index: number; skillId: string; statSet: number } | null;
	statSetMeasureStat(
		dpsStat: DpsStat,
		user: Main,
	): Exclude<DpsStat, "none"> | null;
	statSetReviewRow(
		guide: Main,
		user: Main,
		dpsStat: DpsStat,
		before: number,
		after: number,
	): StatSetReview | null;
};
type StatSetWarningModule = {
	statSetWarning(review: StatSetReview | undefined): string | undefined;
};

const DECIDER = "../../src/compare/stat-set-review.ts";
const WARNING = "../../src/report/stat-set.ts";
async function load(): Promise<StatSetReviewModule> {
	return (await import(DECIDER)) as StatSetReviewModule;
}
async function loadWarning(): Promise<StatSetWarningModule> {
	return (await import(WARNING)) as StatSetWarningModule;
}

const FT = "Falling Thunder";
const FT_ID = "FallingThunderPlayer";
const FT_LABELS = ["Melee", "Projectile"];
function main(
	group: number,
	gem: string,
	statSet?: StatSetReading,
	statSetGem?: Main["statSetGem"],
	extra: Partial<MainSkill> = {},
): Main {
	return {
		group,
		gem,
		CombinedDPS: 0,
		FullDPS: 0,
		TotalDPS: 0,
		minion: null,
		...extra,
		...(statSet ? { statSet } : {}),
		...(statSetGem ? { statSetGem } : {}),
	};
}
const ft = (saved: number | null, effective: number): StatSetReading => ({
	skillId: FT_ID,
	saved,
	effective,
	labels: FT_LABELS,
});
// Probe 2026-12-09, F2: guide group 7 saved 2 (Projectile), in FullDPS; user group 8 not saved
// (Melee), not in FullDPS. Falling Thunder is gem 1 of both groups (fixture XML).
const F2_GUIDE = main(7, FT, ft(2, 2), { index: 1, inFullDPS: true });
const F2_USER = main(8, FT, ft(null, 1), { index: 1, inFullDPS: false });
// Probe 2026-12-09, F2 user realistic TotalDPS: Melee -> Projectile.
const F2_BEFORE = 4812466.3793955;
const F2_AFTER = 68965388.718099;

describe("R-09l saved stat set mismatch: decider", () => {
	test("[R-09l] same main skill, effective stat sets differ: the user's gem is measured with the guide's set", async () => {
		const { statSetReviewRequest } = await load();
		expect(statSetReviewRequest(F2_GUIDE, F2_USER)).toEqual({
			group: 8,
			index: 1,
			skillId: FT_ID,
			statSet: 2,
		});
	});

	test("[R-09l] different main skills, or only one side with stat sets: no request", async () => {
		const { statSetReviewRequest } = await load();
		expect(statSetReviewRequest(F2_GUIDE, main(8, "Spark"))).toBeNull();
		expect(statSetReviewRequest(main(7, "Spark"), F2_USER)).toBeNull();
		// assumed: synthetic; a gem name with stat sets on one side only.
		expect(statSetReviewRequest(main(7, FT), F2_USER)).toBeNull();
		expect(statSetReviewRequest(F2_GUIDE, main(8, FT))).toBeNull();
		expect(statSetReviewRequest(main(7, ""), main(8, ""))).toBeNull();
	});

	test("[R-09l] saved values that give the same effective set: no request", async () => {
		const { statSetReviewRequest } = await load();
		// assumed: synthetic; a missing StatSetIndex means set 1 (CalcSetup.lua:2303).
		expect(
			statSetReviewRequest(
				main(7, FT, ft(1, 1), { index: 1, inFullDPS: true }),
				F2_USER,
			),
		).toBeNull();
		expect(
			statSetReviewRequest(
				F2_GUIDE,
				main(8, FT, ft(2, 2), { index: 1, inFullDPS: false }),
			),
		).toBeNull();
	});

	test("[R-09l] the mutate targets the gem PoB uses; no located gem or an invalid set gives no request", async () => {
		const { statSetReviewRequest } = await load();
		// assumed: synthetic gem index 3 (a duplicate-name gem earlier in the group).
		expect(
			statSetReviewRequest(
				F2_GUIDE,
				main(8, FT, ft(null, 1), { index: 3, inFullDPS: false }),
			),
		).toEqual({ group: 8, index: 3, skillId: FT_ID, statSet: 2 });
		expect(statSetReviewRequest(F2_GUIDE, main(8, FT, ft(null, 1)))).toBeNull();
		// assumed: synthetic; a guide index past the user's set list (PoB does not clamp it).
		expect(
			statSetReviewRequest(
				main(7, FT, ft(3, 3), { index: 1, inFullDPS: true }),
				F2_USER,
			),
		).toBeNull();
		// assumed: synthetic; different granted effects under one gem name.
		expect(
			statSetReviewRequest(
				main(
					7,
					FT,
					{ ...ft(2, 2), skillId: "OtherPlayer" },
					{ index: 1, inFullDPS: true },
				),
				F2_USER,
			),
		).toBeNull();
	});

	test("[R-09l] review round 1: a non-integer stat set index gives no request", async () => {
		const { statSetReviewRequest } = await load();
		// assumed: synthetic; PoB indexes statSets by integer only.
		expect(
			statSetReviewRequest(
				main(7, FT, ft(1.5, 1.5), { index: 1, inFullDPS: true }),
				F2_USER,
			),
		).toBeNull();
	});

	test("[R-09l] the guide side is the R-17l aligned main skill, not the saved one", async () => {
		const { statSetReviewRequest } = await load();
		// assumed: synthetic alignment; F2's guide was not switched.
		const aligned = main(
			4,
			FT,
			ft(2, 2),
			{ index: 1, inFullDPS: true },
			{ switchedFrom: { group: 7, gem: "Spark" } },
		);
		expect(statSetReviewRequest(aligned, F2_USER)).toEqual({
			group: 8,
			index: 1,
			skillId: FT_ID,
			statSet: 2,
		});
	});

	test("[R-09l] measured stat: dpsStat, FullDPS falls back to TotalDPS outside FullDPS, none gives no row", async () => {
		const { statSetMeasureStat } = await load();
		expect(statSetMeasureStat("TotalDPS", F2_USER)).toBe("TotalDPS");
		expect(statSetMeasureStat("CombinedDPS", F2_USER)).toBe("CombinedDPS");
		expect(statSetMeasureStat("FullDPS", F2_USER)).toBe("TotalDPS");
		expect(
			statSetMeasureStat(
				"FullDPS",
				main(8, FT, ft(null, 1), { index: 1, inFullDPS: true }),
			),
		).toBe("FullDPS");
		expect(statSetMeasureStat("none", F2_USER)).toBeNull();
	});
});

describe("R-09l saved stat set mismatch: row and threshold", () => {
	test("[R-09l] F2: the row carries both set names and the user's +1333.1 % TotalDPS with Projectile", async () => {
		const { statSetReviewRow } = await load();
		const row = statSetReviewRow(
			F2_GUIDE,
			F2_USER,
			"TotalDPS",
			F2_BEFORE,
			F2_AFTER,
		);
		expect(row).not.toBeNull();
		const r = row as StatSetReview;
		expect(r.key).toBe(`statSet:${FT}`);
		expect(r.status).toBe("review");
		expect(r.gem).toBe(FT);
		expect(r.guide).toEqual({ saved: 2, effective: 2, label: "Projectile" });
		expect(r.user).toEqual({ saved: null, effective: 1, label: "Melee" });
		expect(r.dpsStat).toBe("TotalDPS");
		expect(r.dps).toBeCloseTo(64152922.34, 1);
		expect(r.dpsPercent).toBeCloseTo(1333.057, 2);
		expect(r.topWarning).toBe(true);
	});

	test("[R-09l] a 0 % effect (F6 Aftershock vs Impact) gives no row", async () => {
		const { statSetReviewRow } = await load();
		// Probe 2026-12-09, F6: user TotalDPS 190,233.40225349 under both sets, equal to the last bit.
		const slam = (saved: number | null, effective: number): StatSetReading => ({
			skillId: "SuperchargedSlamPlayer",
			saved,
			effective,
			labels: ["Impact", "Aftershock"],
		});
		expect(
			statSetReviewRow(
				main(9, "Supercharged Slam", slam(2, 2)),
				main(10, "Supercharged Slam", slam(null, 1)),
				"TotalDPS",
				190233.40225349,
				190233.40225349,
			),
		).toBeNull();
	});

	test("[R-09l] a change that rounds to 0.0 % gives no row; 0.05 % and up does", async () => {
		const { statSetReviewRow } = await load();
		// assumed: synthetic values around the 0.0 % display threshold (rule clarified 2026-12-09).
		const row = (before: number, after: number) =>
			statSetReviewRow(F2_GUIDE, F2_USER, "TotalDPS", before, after);
		expect(row(100, 100.04)).toBeNull();
		expect(row(100, 99.96)).toBeNull();
		// An exact 0.05 % ratio (100 -> 100.05) is 0.0499999... in floating point and shows "+0.0 %",
		// so the row test uses a ratio that is 0.05 % or more after the division.
		const at = row(1, 1.0005001);
		expect(at).not.toBeNull();
		expect(at?.dpsPercent).toBeGreaterThanOrEqual(0.05);
		expect(at?.topWarning).toBe(false);
		expect(row(1, 0.9994999)).not.toBeNull();
	});

	test("[R-09l] top warning threshold: |change| >= 25 %, and a change from 0 DPS", async () => {
		const { statSetReviewRow } = await load();
		// assumed: synthetic before/after values around the 25 % threshold.
		const warn = (before: number, after: number) =>
			statSetReviewRow(F2_GUIDE, F2_USER, "TotalDPS", before, after)
				?.topWarning;
		expect(warn(100, 124.99)).toBe(false);
		expect(warn(100, 125)).toBe(true);
		expect(warn(100, 75)).toBe(true);
		expect(warn(100, 75.01)).toBe(false);
		expect(warn(100, 0)).toBe(true);
		expect(warn(100, 100.1)).toBe(false);
		// assumed: synthetic; the Projectile set deals nothing without Power Charges (act_int.lua:7240).
		const fromZero = statSetReviewRow(F2_GUIDE, F2_USER, "TotalDPS", 0, 100);
		expect(fromZero?.dps).toBe(100);
		expect(fromZero?.dpsPercent).toBe(0);
		expect(fromZero?.topWarning).toBe(true);
	});

	test("[R-09l] a missing set label falls back to `stat set <n>`", async () => {
		const { statSetReviewRow } = await load();
		// assumed: synthetic; every multi-set skill at 601768b has a label (Data/Skills scan 2026-12-09).
		const unlabelled = { ...ft(2, 2), labels: [] };
		const row = statSetReviewRow(
			main(7, FT, unlabelled, { index: 1, inFullDPS: true }),
			main(
				8,
				FT,
				{ ...ft(null, 1), labels: [] },
				{
					index: 1,
					inFullDPS: false,
				},
			),
			"TotalDPS",
			100,
			200,
		);
		expect(row?.guide.label).toBe("stat set 2");
		expect(row?.user.label).toBe("stat set 1");
	});
});

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

// With a version warning, so the stat set warning joins an existing block (as R-20's test).
const warnVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_3", same: false },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: false,
	warnings: ["Passive tree version differs: guide 0_4, yours 0_3"],
};

const F2_ROW: StatSetReview = {
	key: `statSet:${FT}`,
	status: "review",
	gem: FT,
	guide: { saved: 2, effective: 2, label: "Projectile" },
	user: { saved: null, effective: 1, label: "Melee" },
	dpsStat: "TotalDPS",
	dps: 64152922.34,
	dpsPercent: 1333.057,
	topWarning: true,
};
const WARNING_TEXT =
	'The guide and your build use different hits of Falling Thunder (stat set: guide "Projectile", yours "Melee"), so the DPS numbers compare different hits. Pick the same stat set as the guide in PoB to compare like for like.';

function compare(row?: StatSetReview): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: F2_GUIDE, user: F2_USER },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		...(row ? { statSetReview: row } : {}),
	} as unknown as CompareReport;
}

describe("R-09l saved stat set mismatch: report", () => {
	test("[R-09l] warning wording names the gem and both set names; none without the flag", async () => {
		const { statSetWarning } = await loadWarning();
		expect(statSetWarning(F2_ROW)).toBe(WARNING_TEXT);
		expect(statSetWarning({ ...F2_ROW, topWarning: false })).toBeUndefined();
		expect(statSetWarning(undefined)).toBeUndefined();
	});

	test("[R-09l] report.md shows a review row with both set names and the user's DPS change", () => {
		const md = renderMarkdown(buildFullReport(compare(F2_ROW), okVersion));
		const line = md
			.split("\n")
			.find((l) => l.includes("| review |") && l.includes(`statSet:${FT}`));
		expect(line).toBeDefined();
		expect(line).toContain("Projectile");
		expect(line).toContain("Melee");
		expect(line).toContain("not saved (PoB uses 1)");
		expect(line).toContain("+1333.1 %");
	});

	test("[R-09l] review round 1: a row from 0 DPS shows the move, not +0.0 %", () => {
		// assumed: synthetic; the user's set deals nothing before the switch.
		const fromZero = {
			...F2_ROW,
			dps: 1234567,
			dpsPercent: 0,
			topWarning: true,
		};
		const md = renderMarkdown(buildFullReport(compare(fromZero), okVersion));
		const line = md
			.split("\n")
			.find((l) => l.includes("| review |") && l.includes(`statSet:${FT}`));
		expect(line).toContain("TotalDPS 0 → 1,234,567 with Projectile");
		expect(line).not.toContain("0.0 %");
		expect(md).toContain(`> ⚠ ${WARNING_TEXT}`);
	});

	test("[R-09l] at >= 25 % the warning is at the top of report.md and report.html; the row is not ranked", () => {
		const small = { ...F2_ROW, dpsPercent: 10, dps: 10, topWarning: false };
		const withWarning = buildFullReport(compare(F2_ROW), okVersion);
		const rowOnly = buildFullReport(compare(small), okVersion);
		const without = buildFullReport(compare(), okVersion);
		expect(withWarning.rankedDifferences).toEqual(without.rankedDifferences);
		expect(withWarning.topDifferences).toEqual(without.topDifferences);
		const md = renderMarkdown(buildFullReport(compare(F2_ROW), warnVersion));
		expect(md.split("\n").slice(0, 25)).toContain(`> ⚠ ${WARNING_TEXT}`);
		// Below the threshold: the row, no warning.
		const mdRowOnly = renderMarkdown(rowOnly);
		expect(mdRowOnly).not.toContain("different hits");
		expect(mdRowOnly).toContain(`statSet:${FT}`);
		// The warning line is the only difference from the same row without the flag.
		const sameRowNoFlag = renderMarkdown(
			buildFullReport(compare({ ...F2_ROW, topWarning: false }), warnVersion),
		);
		// R-31 rule 9: the main-skill lines also carry the "(different stat set)" mark.
		expect(
			md
				.replace(`\n> ⚠ ${WARNING_TEXT}`, "")
				.replaceAll(" (different stat set)", ""),
		).toBe(sameRowNoFlag);
		const html = renderHtml(withWarning);
		expect(html).toContain("different hits of Falling Thunder");
		expect(renderHtml(rowOnly)).not.toContain("different hits");
	});

	test("[R-09l] the warning goes after the unrecognised warning", () => {
		const both = {
			...compare(F2_ROW),
			unrecognised: {
				guide: { gems: [], items: [] },
				user: { gems: ["Bleed Zzz"], items: [] },
			},
		} as CompareReport;
		const lines = renderMarkdown(buildFullReport(both, okVersion)).split("\n");
		const u = lines.findIndex((l) => l.includes("does not recognise"));
		const s = lines.indexOf(`> ⚠ ${WARNING_TEXT}`);
		expect(u).toBeGreaterThan(-1);
		expect(s).toBeGreaterThan(u);
	});

	test("[R-09l] the MCP summary carries statSetWarning only at >= 25 %", () => {
		const withWarning = JSON.parse(
			summarize(compare(F2_ROW), "r.json"),
		) as Record<string, unknown>;
		const rowOnly = JSON.parse(
			summarize(
				compare({ ...F2_ROW, dpsPercent: 10, dps: 10, topWarning: false }),
				"r.json",
			),
		) as Record<string, unknown>;
		const without = JSON.parse(summarize(compare(), "r.json")) as Record<
			string,
			unknown
		>;
		expect(without).not.toHaveProperty("statSetWarning");
		expect(rowOnly).not.toHaveProperty("statSetWarning");
		expect(withWarning.statSetWarning).toBe(WARNING_TEXT);
	});
});
