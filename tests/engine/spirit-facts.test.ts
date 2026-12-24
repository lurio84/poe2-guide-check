import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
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

// Moved off the 0.5 fixtures F1/F2 on 2026-12-21; values from the engine probe at the current pin. No 1.0
// pair reserves more Spirit than it has on the user side or reserves twice under one skill name, so the
// first case copies the F4 user's Cast on Critical group (in memory, appended after the last group so the
// main socket group keeps its index): 100 + 100 reserved against 110 Spirit.
const fx = (f: string, side: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));
function withSecondCastOnCritical(xml: string): string {
	const gem = xml.indexOf("SkillGemCastOnCritical");
	const open = xml.lastIndexOf("<Skill ", gem);
	const end = xml.indexOf("</Skill>", gem) + "</Skill>".length;
	const close = xml.indexOf("</SkillSet>");
	if (gem < 0 || open < 0 || close < 0)
		throw new Error("no Cast on Critical group");
	return `${xml.slice(0, close)}${xml.slice(open, end)}\n\t\t${xml.slice(close)}`;
}

function section(md: string, title: string): string {
	const start = md.indexOf(`\n## ${title}`);
	expect(start, `section ${title}`).toBeGreaterThanOrEqual(0);
	const next = md.indexOf("\n## ", start + 1);
	return md.slice(start, next < 0 ? undefined : next);
}

describe("Spirit facts and report on fixtures (R-11e)", () => {
	let host: EngineHost | undefined;
	afterAll(async () => {
		await host?.shutdown();
		await shutdownReportHost();
	});

	test("[R-11] F4 spirit totals (user Cast on Critical doubled), per-group reservations, and report under pinnacle-boss realistic profile", async () => {
		const userXml = withSecondCastOnCritical(fx("F4", "user"));
		expect(userXml).not.toBe(fx("F4", "user"));
		host ??= new EngineHost();
		const report = await compareReport(host, fx("F4", "guide"), userXml, {
			preset: "pinnacle-boss",
		});

		expect(report.basis.rowsConfig).toBe("realistic");
		const sp = report.spirit;
		expect(sp).toBeDefined();
		if (!sp) return;

		expect(sp.guide.total).toBe(160);
		expect(sp.guide.reserved).toBe(201);
		expect(sp.guide.unreserved).toBe(-41);

		expect(sp.user.total).toBe(110);
		expect(sp.user.reserved).toBe(200);
		expect(sp.user.unreserved).toBe(-90);

		const cocGroups = sp.user.groups.filter(
			(g) => g.name === "Cast on Critical",
		);
		expect(cocGroups.map((g) => g.reserved)).toEqual([100, 100]);
		expect(
			sp.guide.groups.find((g) => g.name === "Cast on Critical")?.reserved,
		).toBe(91);
		expect(
			sp.guide.groups.find((g) => g.name === "Convalescence")?.reserved,
		).toBe(50);
		expect(sp.guide.groups.find((g) => g.name === "Blink")?.reserved).toBe(60);

		const full = buildFullReport(report, okVersion);
		const fullSpirit = full.spirit;
		expect(fullSpirit).toBeDefined();
		if (!fullSpirit) return;
		const guideOnlyNames = fullSpirit.rows
			.filter((r) => r.side === "guide")
			.map((r) => r.skill);
		expect(guideOnlyNames).toContain("Blink");
		expect(guideOnlyNames).toContain("Convalescence");
		expect(fullSpirit.warnings).toEqual([
			"Guide reserves 201 Spirit but has 160 (41 over). Path of Building still counts every skill that reserves Spirit as active, so the guide's DPS and EHP may be higher than in game.",
			"User reserves 200 Spirit but has 110 (90 over). Path of Building still counts every skill that reserves Spirit as active, so your DPS and EHP may be higher than in game: check which ones you really use.",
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
		expect(spiritSec).toContain("| **Available** | 160 | 110 | |");
		expect(spiritSec).toContain("| **Reserved** | 201 | 200 | |");
		expect(spiritSec).toContain("| **Unreserved** | -41 | -90 | |");
		expect(spiritSec).toContain(
			"User reserves 200 Spirit but has 110 (90 over). Path of Building still counts every skill that reserves Spirit as active, so your DPS and EHP may be higher than in game: check which ones you really use.",
		);
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
	}, 300_000);

	test("[R-11] F6 spirit totals, guide-only and user-only skills, and no over-reservation warning under pinnacle-boss realistic profile", async () => {
		const report = await fixtureReport("F6", "pinnacle-boss");

		expect(report.basis.rowsConfig).toBe("realistic");
		const sp2 = report.spirit;
		expect(sp2).toBeDefined();
		if (!sp2) return;

		expect(sp2.guide.total).toBe(110);
		expect(sp2.guide.reserved).toBe(98);
		expect(sp2.guide.unreserved).toBe(12);

		expect(sp2.user.total).toBe(110);
		expect(sp2.user.reserved).toBe(93);
		expect(sp2.user.unreserved).toBe(17);

		expect(
			sp2.guide.groups.find((g) => g.name === "Wind Dancer")?.reserved,
		).toBe(36);
		expect(
			sp2.guide.groups.find((g) => g.name === "Herald of Ice")?.reserved,
		).toBe(27);
		expect(
			sp2.user.groups.find((g) => g.name === "Charge Regulation")?.reserved,
		).toBe(30);
		expect(
			sp2.user.groups.find((g) => g.name === "Convalescence")?.reserved,
		).toBe(30);

		const full = buildFullReport(report, okVersion);
		const fullSpirit = full.spirit;
		expect(fullSpirit).toBeDefined();
		if (!fullSpirit) return;
		const guideOnly = fullSpirit.rows.filter((r) => r.side === "guide");
		const userOnly = fullSpirit.rows.filter((r) => r.side === "user");
		expect(guideOnly.map((r) => r.skill)).toContain("Wind Dancer");
		expect(guideOnly.map((r) => r.skill)).toContain("Herald of Ice");
		expect(userOnly.map((r) => r.skill)).toContain("Charge Regulation");
		expect(userOnly.map((r) => r.skill)).toContain("Convalescence");
		expect(fullSpirit.warnings).toEqual([]);

		const md = renderMarkdown(full);
		const spiritSec = section(md, "Spirit");
		expect(spiritSec).toContain("| **Available** | 110 | 110 | |");
		expect(spiritSec).toContain("| **Reserved** | 98 | 93 | |");
		expect(spiritSec).toContain("| **Unreserved** | 12 | 17 | |");
		expect(spiritSec).not.toContain("Spirit but has");
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
	}, 300_000);
});
