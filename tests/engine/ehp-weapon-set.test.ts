import { afterAll, describe, expect, test } from "vitest";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17k (spec/R-17.md). Target test written by Claude before the implementation: `test.fails`
// until the integrator removes `.fails`. Expected values: Claude opus probe 2026-12-08 (engine runs,
// PoB2 601768b, each build's loaded config = preset "none"; F1 user forced to set 1, guide to set 2,
// baseline assert held at 311,163).

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

type Sets = { saved: number; measured: number; keptBy?: string };
type Basis = { ehpWeaponSet?: { guide: Sets; user: Sets } };
type R = { key: string; dpsPercent: number; ehpPercent: number };

const row = (rows: readonly R[], key: string) => {
	const r = rows.find((x) => x.key === key);
	if (!r) throw new Error(`row ${key} missing`);
	return r;
};

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-17k: EHP in each build's more defensive weapon set", () => {
	test("[R-17] F1: measured sets differ from the saved ones", async () => {
		const report = await fixtureReport("F1");
		const basis = report.basis as unknown as Basis;
		expect(basis.ehpWeaponSet).toEqual({
			guide: { saved: 1, measured: 2, keptBy: "higher-ehp" },
			user: { saved: 2, measured: 1, keptBy: "higher-ehp" },
		});
	});

	test("[R-17] F1: EHP rows in the defensive set, DPS rows as saved", async () => {
		const rows = (await fixtureReport("F1")).rows as unknown as R[];
		const body = row(rows, "slot:Body Armour");
		const gloves = row(rows, "slot:Gloves");
		const belt = row(rows, "slot:Belt");
		// Probed at 868135a (2026-12-13, the tool's report output, 1.0 data; 601768b values in comments). The user's set-1
		// EHP rests on a tree PoB2 868135a truncates on load (Leather Bound Gauntlets unallocated), which the
		// report warns about (R-35).
		expect(body.ehpPercent).toBeCloseTo(161.6, 0); // fe64d19 (#2951): was 183.5; 166.3
		expect(gloves.ehpPercent).toBeCloseTo(9.4, 0); // fe64d19 (#2951): was 5.9; -8.9
		expect(belt.ehpPercent).toBeCloseTo(-86.1, 0); // fe64d19 (#2951): was -85.6; -83.7
		// DPS rows stay in the saved set (values of the as-saved report, preset none)
		expect(body.dpsPercent).toBeCloseTo(-6.7, 0); // fe64d19 (#2951): was -5.9; -3.7
		expect(gloves.dpsPercent).toBeCloseTo(-26.5, 0); // -27.0
		expect(belt.dpsPercent).toBeCloseTo(0.8, 0); // 1.1
	});

	test("[R-17] F2 and F3: equal or saved-set-higher EHP keeps the saved set", async () => {
		for (const id of ["F2", "F3"] as const) {
			const basis = (await fixtureReport(id)).basis as unknown as Basis;
			const s = basis.ehpWeaponSet;
			expect(s, id).toBeDefined();
			expect(s?.guide.measured, id).toBe(s?.guide.saved);
			expect(s?.user.measured, id).toBe(s?.user.saved);
		}
	});

	test("[R-17] a main skill group bound to one weapon set keeps that set (F2 both; F3 both under R-17l)", async () => {
		// Maintainer's decision 2026-12-08; PoB2 keeps such a build in the group's set when the
		// Items tab is switched (SkillsTab.lua GetSocketGroupWeaponSet, CalcSetup.lua:1074).
		const f2 = ((await fixtureReport("F2")).basis as unknown as Basis)
			.ehpWeaponSet;
		const f3 = ((await fixtureReport("F3")).basis as unknown as Basis)
			.ehpWeaponSet;
		expect(f2).toEqual({
			guide: { saved: 1, measured: 1, keptBy: "main-skill-set" },
			user: { saved: 1, measured: 1, keptBy: "main-skill-set" },
		});
		expect(f3).toEqual({
			// R-17l: F3 guide main skill switches to Primal Strikes (group 6), bound to set 1.
			guide: { saved: 1, measured: 1, keptBy: "main-skill-set" },
			user: { saved: 1, measured: 1, keptBy: "main-skill-set" },
		});
	});

	test("[R-17] Markdown names the EHP sets", async () => {
		const md = renderMarkdown(
			buildFullReport(await fixtureReport("F1"), version),
		);
		const lines = md.split("\n");
		const i = lines.findIndex((l) => l.startsWith("Rows measured under:"));
		expect(lines[i + 1]).toBe(
			"EHP measured in: guide weapon set 2 (saved: 1), your weapon set 1 (saved: 2)",
		);
	});
});
