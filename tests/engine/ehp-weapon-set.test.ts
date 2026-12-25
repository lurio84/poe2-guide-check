import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17k (spec/R-17.md). Migrated off F1-F3 to F5/F6/F7 (tree 1_0, fe64d19); main-skill-set case
// uses a synthetic edit of F6 binding the aligned Hollow Focus group to weapon set 1 on both sides.

const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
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

function bindSkillToSet1(xml: string, skillId: string): string {
	let hit = false;
	const out = xml.replace(
		/<Skill\b[^>]*>(?:(?!<\/Skill>)[\s\S])*?<\/Skill>/g,
		(block) => {
			if (hit || !block.includes(`skillId="${skillId}"`)) return block;
			hit = true;
			return block.replace(/^<Skill\b([^>]*)>/, (_m, attrs: string) => {
				const cleaned = attrs
					.replace(/\s*set1="[^"]*"/g, "")
					.replace(/\s*set2="[^"]*"/g, "");
				return `<Skill${cleaned} set1="true" set2="false">`;
			});
		},
	);
	expect(hit, `skill ${skillId}`).toBe(true);
	return out;
}

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-17k: EHP in each build's more defensive weapon set", () => {
	test("[R-17] F6: user measured set differs from saved", async () => {
		const report = await fixtureReport("F6");
		const basis = report.basis as unknown as Basis;
		expect(basis.ehpWeaponSet).toEqual({
			guide: { saved: 1, measured: 1, keptBy: "higher-ehp" },
			user: { saved: 1, measured: 2, keptBy: "higher-ehp" },
		});
	});

	test("[R-17] F6: EHP rows in the defensive set, DPS rows as saved", async () => {
		const rows = (await fixtureReport("F6")).rows as unknown as R[];
		const gloves = row(rows, "slot:Gloves");
		const amulet = row(rows, "slot:Amulet");
		const ring2 = row(rows, "slot:Ring 2");
		// Probed at fe64d19 on F6 (user EHP measured in set 2, DPS in saved set 1).
		expect(gloves.ehpPercent).toBeCloseTo(8.9, 0);
		expect(amulet.ehpPercent).toBeCloseTo(-15.0, 0);
		expect(ring2.ehpPercent).toBeCloseTo(-9.6, 0);
		// DPS rows stay in the saved set (as-saved report, preset none)
		expect(gloves.dpsPercent).toBeCloseTo(26.7, 0);
		// Was -6.8, all of it the anoint, which has its own row (R-08-anoint, 2026-12-24).
		expect(amulet.dpsPercent).toBeCloseTo(0, 1);
		expect(ring2.dpsPercent).toBeCloseTo(16.1, 0);
	});

	test("[R-17] F5 and F7: equal or saved-set-higher EHP keeps the saved set", async () => {
		for (const id of ["F5", "F7"] as const) {
			const basis = (await fixtureReport(id)).basis as unknown as Basis;
			const s = basis.ehpWeaponSet;
			expect(s, id).toBeDefined();
			expect(s?.guide.measured, id).toBe(s?.guide.saved);
			expect(s?.user.measured, id).toBe(s?.user.saved);
		}
	});

	test("[R-17] a main skill group bound to one weapon set keeps that set (synthetic F6)", async () => {
		// Maintainer's decision 2026-12-08; PoB2 keeps such a build in the group's set when the
		// Items tab is switched (SkillsTab.lua GetSocketGroupWeaponSet, CalcSetup.lua:1074).
		const guideXml = bindSkillToSet1(
			decodeShareCode(readFileSync("tests/fixtures/F6/guide.txt", "utf8")),
			"HollowFocusPlayer",
		);
		const userXml = bindSkillToSet1(
			decodeShareCode(readFileSync("tests/fixtures/F6/user.txt", "utf8")),
			"HollowFocusPlayer",
		);
		const host = new EngineHost();
		try {
			const report = await compareReport(host, guideXml, userXml);
			const s = (report.basis as unknown as Basis).ehpWeaponSet;
			expect(s).toEqual({
				guide: { saved: 1, measured: 1, keptBy: "main-skill-set" },
				user: { saved: 1, measured: 1, keptBy: "main-skill-set" },
			});
		} finally {
			await host.shutdown();
		}
	}, 300_000);

	// Only the F6 weapon of set 1 differs, and EHP is measured in set 2, which it is not in.
	test("[R-31] F6: the EHP of a weapon outside the measured set is not a +0.0 %", async () => {
		const report = await fixtureReport("F6");
		expect(row(report.rows, "slot:Weapon 1")).toMatchObject({
			ehpPercent: 0,
			ehpNotMeasured: true,
			ehpNotMeasuredSet: 1,
		});
		const full = buildFullReport(report, version);
		expect(
			full.rankedDifferences.find((e) => e.key === "slot:Weapon 1"),
		).toMatchObject({ ehpNotMeasured: true, ehpNotMeasuredSet: 1 });
		const line = renderMarkdown(full)
			.split("\n")
			.find((l) => l.startsWith("| `slot:Weapon 1` |"));
		expect(line).toContain("EHP not measured (weapon set 1)");
		// Nothing else is: a ring counts in every set.
		const flagged = report.rows.filter((r) => r.ehpNotMeasured);
		expect(flagged.map((r) => r.key)).toEqual(["slot:Weapon 1"]);
	});

	test("[R-17] Markdown names the EHP sets", async () => {
		const md = renderMarkdown(
			buildFullReport(await fixtureReport("F6"), version),
		);
		const lines = md.split("\n");
		// R-11-first-screen: the first line of its section, not of the header
		const i = lines.indexOf("## How this was measured");
		expect(i).toBeGreaterThan(-1);
		expect(lines[i + 2]).toBe(
			"EHP measured in: guide weapon set 1 (saved: 1), your weapon set 2 (saved: 1)",
		);
	});
});
