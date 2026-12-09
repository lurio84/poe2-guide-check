import { describe, expect, test } from "vitest";
import type {
	CompareReport,
	DpsStat,
	MainSkill,
} from "../../src/compare/types.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-09k (spec/R-09.md "R-09k"). Target tests written by Claude: `test.fails` until the fix lands.
// The pure decider lives in a new module, `src/compare/stage-review.ts`. It is loaded through a
// non-literal dynamic import so this file typechecks before the module exists; each test then fails
// on its own. `MainSkill.stage` and `CompareReport.stageReview` are new, so the tests add them
// through widened local types. Values from the probe of 2026-12-09 (F6, PoB2 601768b) unless marked
// `// assumed:`.

type StageReading = { saved: number | null; effective: number; max: number };
type Main = MainSkill & { stage?: StageReading };
type StageReview = {
	key: string;
	status: "review";
	gem: string;
	guide: StageReading;
	user: StageReading;
	measuredStage: number;
	dpsStat: DpsStat;
	dps: number;
	dpsPercent: number;
};
type StageReviewModule = {
	stageReviewRequest(
		guide: Main,
		user: Main,
	): { group: number; gem: string; stage: number } | null;
	stageReviewRow(
		guide: Main,
		user: Main,
		dpsStat: DpsStat,
		before: number,
		after: number,
	): StageReview;
};

const MODULE = "../../src/compare/stage-review.ts";
async function load(): Promise<StageReviewModule> {
	return (await import(MODULE)) as StageReviewModule;
}

const SLAM = "Supercharged Slam";
function main(
	group: number,
	gem: string,
	stage?: StageReading,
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
		...(stage ? { stage } : {}),
	};
}
// Probe 2026-12-09, F6: guide group 9 saved 4, user group 10 not saved; both cap 4.
const F6_GUIDE = main(9, SLAM, { saved: 4, effective: 4, max: 4 });
const F6_USER = main(10, SLAM, { saved: null, effective: 1, max: 4 });

describe("R-09k saved skill stage mismatch: decider", () => {
	test.fails("[R-09k] same main skill, effective stages differ: the user's gem is measured at the guide's stage", async () => {
		const { stageReviewRequest } = await load();
		expect(stageReviewRequest(F6_GUIDE, F6_USER)).toEqual({
			group: 10,
			gem: SLAM,
			stage: 4,
		});
	});

	test.fails("[R-09k] different main skills (only one side has the staged skill): no row", async () => {
		const { stageReviewRequest } = await load();
		expect(stageReviewRequest(F6_GUIDE, main(10, "Boneshatter"))).toBeNull();
		expect(stageReviewRequest(main(9, "Boneshatter"), F6_USER)).toBeNull();
	});

	test.fails("[R-09k] a main skill without stages (no `stage` on either side): no row", async () => {
		const { stageReviewRequest } = await load();
		expect(
			stageReviewRequest(main(9, "Boneshatter"), main(10, "Boneshatter")),
		).toBeNull();
	});

	test.fails("[R-09k] saved values that PoB clamps to the same stage give no row", async () => {
		const { stageReviewRequest } = await load();
		// assumed: synthetic saved values; PoB caps at MaxStages (CalcActiveSkill.lua:896) and reads a
		// missing value as 1 (:892).
		expect(
			stageReviewRequest(
				main(9, SLAM, { saved: 99, effective: 4, max: 4 }),
				main(10, SLAM, { saved: 4, effective: 4, max: 4 }),
			),
		).toBeNull();
		expect(
			stageReviewRequest(
				main(9, SLAM, { saved: 1, effective: 1, max: 4 }),
				main(10, SLAM, { saved: null, effective: 1, max: 4 }),
			),
		).toBeNull();
	});

	test.fails("[R-09k] a user cap below the guide's stage: measured at the user's cap, no row when already there", async () => {
		const { stageReviewRequest } = await load();
		// assumed: synthetic caps (3 vs 4); no F6 side has a cap other than 4.
		expect(
			stageReviewRequest(
				main(9, SLAM, { saved: 4, effective: 4, max: 4 }),
				main(10, SLAM, { saved: null, effective: 1, max: 3 }),
			),
		).toEqual({ group: 10, gem: SLAM, stage: 3 });
		expect(
			stageReviewRequest(
				main(9, SLAM, { saved: 4, effective: 4, max: 4 }),
				main(10, SLAM, { saved: 3, effective: 3, max: 3 }),
			),
		).toBeNull();
	});

	test.fails("[R-09k] the guide side is the R-17l aligned main skill, not the saved one", async () => {
		const { stageReviewRequest } = await load();
		// assumed: synthetic alignment; F6's guide was not switched (saved main is Supercharged Slam).
		const aligned = main(
			4,
			SLAM,
			{ saved: 3, effective: 3, max: 4 },
			{ switchedFrom: { group: 9, gem: "Boneshatter" } },
		);
		expect(stageReviewRequest(aligned, F6_USER)).toEqual({
			group: 10,
			gem: SLAM,
			stage: 3,
		});
	});

	test.fails("[R-09k] the row carries both stages and the user's DPS change at the guide's stage", async () => {
		const { stageReviewRow } = await load();
		// Probe 2026-12-09: F6 user TotalDPS 190,233.40 at stage 1 -> 220,807.26 at stage 4
		// (realistic config, pinnacle-boss).
		const row = stageReviewRow(
			F6_GUIDE,
			F6_USER,
			"TotalDPS",
			190233.40225349,
			220807.25810622,
		);
		expect(row.key).toBe(`stage:${SLAM}`);
		expect(row.status).toBe("review");
		expect(row.gem).toBe(SLAM);
		expect(row.guide).toEqual({ saved: 4, effective: 4, max: 4 });
		expect(row.user).toEqual({ saved: null, effective: 1, max: 4 });
		expect(row.measuredStage).toBe(4);
		expect(row.dpsStat).toBe("TotalDPS");
		expect(row.dps).toBeCloseTo(30573.86, 1);
		expect(row.dpsPercent).toBeCloseTo(16.072, 2);
	});

	test.fails("[R-09k] a zero DPS before the change gives a 0 % change, not Infinity", async () => {
		const { stageReviewRow } = await load();
		// assumed: synthetic (a build with no DPS line for its main skill).
		const row = stageReviewRow(F6_GUIDE, F6_USER, "TotalDPS", 0, 100);
		expect(row.dpsPercent).toBe(0);
		expect(row.dps).toBe(100);
	});
});

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function compare(withRow: boolean): CompareReport {
	const row: StageReview = {
		key: `stage:${SLAM}`,
		status: "review",
		gem: SLAM,
		guide: { saved: 4, effective: 4, max: 4 },
		user: { saved: null, effective: 1, max: 4 },
		measuredStage: 4,
		dpsStat: "TotalDPS",
		dps: 30573.86,
		dpsPercent: 16.072,
	};
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: F6_GUIDE, user: F6_USER },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		...(withRow ? { stageReview: row } : {}),
	} as unknown as CompareReport;
}

describe("R-09k saved skill stage mismatch: report.md", () => {
	test.fails("[R-09k] report.md shows a review row with both saved stages and the user's DPS change", () => {
		const md = renderMarkdown(buildFullReport(compare(true), okVersion));
		const line = md
			.split("\n")
			.find((l) => l.includes("| review |") && l.includes(SLAM));
		expect(line).toBeDefined();
		expect(line).toContain("not saved (PoB uses 1)");
		expect(line).toMatch(/\b4\b/);
		expect(line).toContain("+16.1 %");
	});

	test.fails("[R-09k] the stage row is rendered but not ranked", () => {
		const withRow = buildFullReport(compare(true), okVersion);
		const without = buildFullReport(compare(false), okVersion);
		expect(withRow.rankedDifferences).toEqual(without.rankedDifferences);
		// Fails until the row is rendered: the two reports must differ only by the review row.
		expect(renderMarkdown(withRow)).not.toBe(renderMarkdown(without));
	});
});
