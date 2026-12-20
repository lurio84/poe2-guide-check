import { afterAll, describe, expect, test } from "vitest";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function section(md: string, title: string): string {
	const start = md.indexOf(`\n## ${title}`);
	expect(start, `section ${title}`).toBeGreaterThanOrEqual(0);
	const next = md.indexOf("\n## ", start + 1);
	return md.slice(start, next < 0 ? undefined : next);
}

describe("Spirit facts and report on fixtures (R-11e)", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});

	test("[R-11] F1 spirit totals, per-group reservations, and report under pinnacle-boss realistic profile", async () => {
		// Read-only assertions: reuse the shared pinnacle-boss report (same report the R-09 tests
		// need), so the expensive profile run happens once per CI run instead of once per file.
		const report = await fixtureReport("F1", "pinnacle-boss");

		expect(report.basis.rowsConfig).toBe("realistic");
		const sp = report.spirit;
		expect(sp).toBeDefined();
		if (!sp) return;

		// fe64d19 (#2951): the quest Spirit (+100 on this 0_5 tree) is gone on both sides.
		expect(sp.guide.total).toBe(0);
		expect(sp.guide.reserved).toBe(96);
		expect(sp.guide.unreserved).toBe(-96);

		expect(sp.user.total).toBe(0);
		// Probed at 868135a (1.0 data): Blasphemy 54 -> 55 and Archmage 89 -> 91 Spirit, so 344 -> 347.
		expect(sp.user.reserved).toBe(347);
		expect(sp.user.unreserved).toBe(-347);

		const blinkGroups = sp.user.groups.filter((g) => g.name === "Blink");
		expect(blinkGroups.map((g) => g.reserved)).toEqual([60, 60]);
		expect(
			sp.user.groups.find((g) => g.name === "Mana Remnants")?.reserved,
		).toBe(36);
		expect(sp.user.groups.find((g) => g.name === "Archmage")?.reserved).toBe(
			91,
		);
		expect(
			sp.user.groups.find((g) => g.name === "Time of Need")?.reserved,
		).toBe(45);

		const full = buildFullReport(report, okVersion);
		const fullSpirit = full.spirit;
		expect(fullSpirit).toBeDefined();
		if (!fullSpirit) return;
		const userOnlyNames = fullSpirit.rows
			.filter((r) => r.side === "user")
			.map((r) => r.skill);
		expect(userOnlyNames).toContain("Blink");
		expect(userOnlyNames).toContain("Mana Remnants");
		expect(userOnlyNames).toContain("Archmage");
		expect(userOnlyNames).toContain("Time of Need");
		expect(fullSpirit.warnings).toEqual([
			"Guide reserves 96 Spirit but has 0 (96 over). Path of Building counts all of these as active, so the guide's DPS and EHP may be higher than in game.",
			"User reserves 347 Spirit but has 0 (347 over). Path of Building counts all of these as active, so your DPS and EHP may be higher than in game: check which ones you really use.",
		]);

		const md = renderMarkdown(full);
		expect(md.indexOf("\n## Spirit")).toBeGreaterThan(
			md.indexOf("\n## Config"),
		);
		expect(md.indexOf("\n## Spirit")).toBeLessThan(
			md.indexOf("\n## Ranked differences"),
		);
		const spiritSec = section(md, "Spirit");
		expect(spiritSec).toContain(
			"| Skill | Guide Spirit | User Spirit | Note |",
		);
		expect(spiritSec).toContain("| **Total** | 0 | 0 | |");
		expect(spiritSec).toContain("| **Reserved** | 96 | 347 | |");
		expect(spiritSec).toContain("| **Unreserved** | -96 | -347 | |");
		expect(spiritSec).toContain(
			"User reserves 347 Spirit but has 0 (347 over). Path of Building counts all of these as active, so your DPS and EHP may be higher than in game: check which ones you really use.",
		);
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
	}, 300_000);

	test("[R-11] F2 spirit totals, guide-only and user-only skills, and over-reservation warnings under pinnacle-boss realistic profile", async () => {
		const report = await fixtureReport("F2", "pinnacle-boss");

		expect(report.basis.rowsConfig).toBe("realistic");
		const sp2 = report.spirit;
		expect(sp2).toBeDefined();
		if (!sp2) return;

		// fe64d19 (#2951): the quest Spirit (+100 on this 0_5 tree) is gone on both sides.
		expect(sp2.guide.total).toBe(55);
		expect(sp2.guide.reserved).toBe(250);
		expect(sp2.guide.unreserved).toBe(-195);

		expect(sp2.user.total).toBe(50);
		expect(sp2.user.reserved).toBe(249);
		expect(sp2.user.unreserved).toBe(-199);

		expect(
			sp2.guide.groups.find((g) => g.name === "Eternal Rage")?.reserved,
		).toBe(100);
		expect(sp2.guide.groups.find((g) => g.name === "Berserk")?.reserved).toBe(
			27,
		);
		expect(sp2.user.groups.find((g) => g.name === "Trinity")?.reserved).toBe(
			100,
		);
		expect(
			sp2.user.groups.find((g) => g.name === "Herald of Thunder")?.reserved,
		).toBe(30);

		const full = buildFullReport(report, okVersion);
		const fullSpirit = full.spirit;
		expect(fullSpirit).toBeDefined();
		if (!fullSpirit) return;
		const guideOnly = fullSpirit.rows.filter((r) => r.side === "guide");
		const userOnly = fullSpirit.rows.filter((r) => r.side === "user");
		expect(guideOnly.map((r) => r.skill)).toContain("Eternal Rage");
		expect(guideOnly.map((r) => r.skill)).toContain("Berserk");
		expect(userOnly.map((r) => r.skill)).toContain("Trinity");
		expect(userOnly.map((r) => r.skill)).toContain("Herald of Thunder");
		expect(fullSpirit.warnings).toEqual([
			"Guide reserves 250 Spirit but has 55 (195 over). Path of Building counts all of these as active, so the guide's DPS and EHP may be higher than in game.",
			"User reserves 249 Spirit but has 50 (199 over). Path of Building counts all of these as active, so your DPS and EHP may be higher than in game: check which ones you really use.",
		]);

		const md = renderMarkdown(full);
		const spiritSec = section(md, "Spirit");
		expect(spiritSec).toContain("| **Total** | 55 | 50 | |");
		expect(spiritSec).toContain("| **Reserved** | 250 | 249 | |");
		expect(spiritSec).toContain("| **Unreserved** | -195 | -199 | |");
		expect(spiritSec).toContain(
			"Guide reserves 250 Spirit but has 55 (195 over). Path of Building counts all of these as active, so the guide's DPS and EHP may be higher than in game.",
		);
		expect(spiritSec).toContain(
			"User reserves 249 Spirit but has 50 (199 over). Path of Building counts all of these as active, so your DPS and EHP may be higher than in game: check which ones you really use.",
		);
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
	}, 300_000);
});
