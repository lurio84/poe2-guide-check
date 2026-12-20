import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { parseBuild } from "../../src/parse.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { versionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09l (spec/R-09.md "R-09l") on the committed F2 fixture. Target tests written by Claude:
// `test.fails` until the fix lands; in each test the assertions that hold today come first, so the
// first failure is the missing R-09l field. Probes of 2026-12-09 (PoB2 601768b): both main skills
// are Falling Thunder; guide group 7 saved stat set 2 (Projectile), user group 8 not saved (Melee),
// gem 1 of each group, user group not in FullDPS. pinnacle-boss realistic config, dpsStat TotalDPS:
// user TotalDPS 4,812,466.38 -> 68,965,388.72 with Projectile (+1333.06 %). User's saved config:
// TotalDPS 1,944,402.89 -> 27,948,148.00. Probed at 868135a (2026-12-13, the tool's output, 1.0 data):
// review row +1551.38 % (11,006,216 TotalDPS); user's saved config TotalDPS 459,216.58 (as saved, equal to the R-05 GUI golden) ->
// 7,601,952.00 with Projectile; the as-saved main-skill CombinedDPS of both sides also equals the maintainer's
// GUI dump at 868135a; the realistic numbers and the review row are probed only.
type StatSetReading = {
	skillId: string;
	saved: number | null;
	effective: number;
	labels: string[];
};
type Main = {
	group: number;
	gem: string;
	CombinedDPS: number;
	TotalDPS: number;
	statSet?: StatSetReading;
	statSetGem?: { index: number; inFullDPS: boolean };
};
type Report = {
	dpsStat: string;
	dpsComparable: boolean;
	mainSkill: { guide: Main; user: Main };
	profiles: {
		realistic: {
			guide: { CombinedDPS: number };
			user: { CombinedDPS: number };
		};
	};
	rows: { key: string; dps: number }[];
	stageReview?: unknown;
	statSetReview?: {
		key: string;
		status: string;
		gem: string;
		guide: { saved: number | null; effective: number; label: string };
		user: { saved: number | null; effective: number; label: string };
		dpsStat: string;
		dps: number;
		dpsPercent: number;
		topWarning: boolean;
	};
};

const xml = (side: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/F2/${side}.txt`, "utf8"));
const has = existsSync("tests/fixtures/F2/user.txt");

// F2 pinnacle-boss rows on main f20cf51 (probe report 2026-12-09), DPS rounded: R-09l must not move them.
// Probed at 868135a (2026-12-13, the tool's report output snapshot).
const F2_ROWS: Record<string, number> = {
	"node:14958": 19103,
	"node:29408": 0,
	"node:31888": 0,
	"node:32543": 0,
	"node:34300": 0,
	"node:34316": 0,
	"node:34968": 0,
	"node:61632": 0,
	"node:64637": 0,
	"node:64700": 0,
	"node:65212": 0,
	"slot:Weapon 1": 13287,
	"slot:Helmet": -6672,
	"slot:Gloves": -144630,
	"slot:Boots": 0,
	"slot:Amulet": 0,
	"slot:Ring 1": 4,
	"slot:Ring 2": 43285,
	"slot:Flask 2": 0,
	"slot:Charm 2": 0,
	"slot:Charm 3": 0,
	"jewel:11184": -9840,
	"jewel:21984": 2271,
	"jewel:26178": 22707,
	"jewel:32763": -9507,
	"jewel:46882": -27248,
	"jewel:60735": -106433,
	"jewel:61834": -73047,
	"jewel:62152": 26491,
	"group:1": 0,
	"group:2": 0,
	"group:3": 0,
	"group:4": 0,
	"group:5": 0,
	"group:6": 0,
	"group:7": 0,
	"group:9": 0,
	"group:10": 125787,
	"group:11": 0,
	"group:12": 0,
	"support:7:Ricochet II": 0,
	"support:7:Minion Pact II": 248852,
	"config:conditionEnemyMaimed": 0,
	"config:conditionEnemyShocked": 185807,
	"config:questAct 2Valley of the TitansMedallion": 0,
};
const WARNING_TEXT =
	'The guide and your build use different hits of Falling Thunder (stat set: guide "Projectile", yours "Melee"), so the DPS numbers compare different hits. Pick the same stat set as the guide in PoB to compare like for like.';

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
	await shutdownReportHost();
});

describe.skipIf(!has)("saved stat sets on F2 (R-09l)", () => {
	test("[R-09l] F2: stat set review row (user +1551.4 % TotalDPS with Projectile) and a top warning; no number changed", async () => {
		const c = (await fixtureReport("F2", "pinnacle-boss")) as unknown as Report;
		// Holds today: the numbers R-09l must leave alone.
		expect(c.dpsStat).toBe("TotalDPS");
		expect(c.dpsComparable).toBe(true);
		expect(c.mainSkill.guide.gem).toBe("Falling Thunder");
		expect(c.mainSkill.user.gem).toBe("Falling Thunder");
		expect(c.profiles.realistic.guide.CombinedDPS).toBeCloseTo(10149487, -1);
		expect(c.profiles.realistic.user.CombinedDPS).toBeCloseTo(759606, -1);
		expect(c.mainSkill.guide.CombinedDPS).toBeCloseTo(19228728.5, 0);
		expect(c.mainSkill.user.CombinedDPS).toBeCloseTo(488281.83, 0);
		expect(
			Object.fromEntries(c.rows.map((r) => [r.key, Math.round(r.dps)])),
		).toEqual(F2_ROWS);
		expect(c.stageReview).toBeUndefined();
		// R-09l: bridge readings.
		expect(c.mainSkill.guide.statSet).toEqual({
			skillId: "FallingThunderPlayer",
			saved: 2,
			effective: 2,
			labels: ["Melee", "Projectile"],
		});
		expect(c.mainSkill.user.statSet).toEqual({
			skillId: "FallingThunderPlayer",
			saved: null,
			effective: 1,
			labels: ["Melee", "Projectile"],
		});
		expect(c.mainSkill.user.statSetGem).toEqual({
			index: 1,
			inFullDPS: false,
		});
		// R-09l: the row.
		const r = c.statSetReview;
		expect(r?.key).toBe("statSet:Falling Thunder");
		expect(r?.status).toBe("review");
		expect(r?.guide).toEqual({ saved: 2, effective: 2, label: "Projectile" });
		expect(r?.user).toEqual({ saved: null, effective: 1, label: "Melee" });
		expect(r?.dpsStat).toBe("TotalDPS");
		expect(r?.dps).toBeCloseTo(11006216.45, -2);
		expect(r?.dpsPercent).toBeCloseTo(1551.38, 1);
		expect(r?.topWarning).toBe(true);
		expect(c.rows.some((x) => x.key.startsWith("statSet:"))).toBe(false);
		// R-09l: the top warning in report.md and the MCP summary.
		const guideXml = xml("guide");
		const userXml = xml("user");
		const md = renderMarkdown(
			buildFullReport(
				c as never,
				versionCheck(parseBuild(guideXml), parseBuild(userXml)),
			),
		);
		expect(md.split("\n").slice(0, 25)).toContain(`> ⚠ ${WARNING_TEXT}`);
		const summary = JSON.parse(summarize(c as never, "r.json")) as Record<
			string,
			unknown
		>;
		expect(summary.statSetWarning).toBe(WARNING_TEXT);
	}, 900_000);

	test("[R-09l] F2: skillStatSet mutate switches the user's hit and restore brings back the unsaved set", async () => {
		engine = new EngineHost();
		const { buildId } = await engine.call<{ buildId: number }>("load", {
			xml: xml("user"),
			name: "user",
		});
		const before = await engine.call<Main>("mainSkill", { buildId });
		// Holds today (user's saved config).
		expect(before.group).toBe(8);
		expect(before.TotalDPS).toBeCloseTo(423449.9, 1); // fe64d19 (PoB2 #2932); 3d6df1a: 459216.58
		// R-09l.
		expect(before.statSet?.effective).toBe(1);
		const { token } = await engine.call<{ token: number }>("mutate", {
			buildId,
			kind: "skillStatSet",
			group: 8,
			index: 1,
			skillId: "FallingThunderPlayer",
			statSet: 2,
		});
		const after = await engine.call<Main>("mainSkill", { buildId });
		await engine.call("restore", { buildId, token });
		const back = await engine.call<Main>("mainSkill", { buildId });
		expect(after.statSet).toEqual({
			skillId: "FallingThunderPlayer",
			saved: 2,
			effective: 2,
			labels: ["Melee", "Projectile"],
		});
		expect(after.TotalDPS).toBeCloseTo(7009678.5, -1); // fe64d19 (PoB2 #2932); 3d6df1a: 7601952.0
		expect(back.statSet).toEqual(before.statSet);
		expect(back.TotalDPS).toBe(before.TotalDPS);
		expect(back.CombinedDPS).toBe(before.CombinedDPS);
	}, 600_000);
});
