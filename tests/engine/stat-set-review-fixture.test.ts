import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { parseBuild } from "../../src/parse.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { versionCheck } from "../../src/version.ts";

// R-09l (spec/R-09.md "R-09l"). No F4-F7 pair differs in stat set on an unswitched main skill (F6's
// guide switches, R-17o; F7 both Spark on set 1; F4/F5 mains have one stat set), so the guide is an
// in-test edit of F7: the guide's Spark gem saves stat set 2 ("Cold-Infused"), the user's Spark saves none
// (set 1, "Base"); the user's Spark group is not in FullDPS. Probes 2026-12-21 at the current pin,
// pinnacle-boss realistic config, dpsStat CombinedDPS: review row +81.09 % (42.91 CombinedDPS) with a top
// warning; the rows are the same as the unedited F7 pair's. User's saved config: TotalDPS 47.0646 ->
// 85.2272 with Cold-Infused. F7's user deals about 50 DPS, so the toBeCloseTo digits below are scaled to
// keep the old relative precision (F2's figures were in the millions).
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

const has = existsSync("tests/fixtures/F7/user.txt");
const userXml = () =>
	decodeShareCode(readFileSync("tests/fixtures/F7/user.txt", "utf8"));
/** The F7 guide with its Spark gem saved on stat set 2 (Cold-Infused). */
function guideXml(): string {
	const raw = decodeShareCode(
		readFileSync("tests/fixtures/F7/guide.txt", "utf8"),
	);
	const gem = /(<Gem [^>]*nameSpec="Spark"[^>]*)\/>/;
	expect(raw).toMatch(gem);
	return raw.replace(
		gem,
		'$1><StatSetIndex grantedEffect="SparkPlayer" index="2"/><StatSetCalcsIndex grantedEffect="SparkPlayer" index="2"/></Gem>',
	);
}

// Edited F7 pinnacle-boss rows (probe 2026-12-21), DPS rounded to 0.01: R-09l must not move them (equal to
// the unedited pair's rows in that probe). Since 2026-12-24 the amulet keeps the user's anoint (R-08-anoint) and
// the jewels stand in the user's own socket (R-08-jewel-place); fresh loads of the user's XML with each
// change made by hand give the same 11 values.
const F7_ROWS: Record<string, number> = {
	"node:144": 4.27,
	"node:1953": 0,
	"node:3567": 0,
	"node:4828": 0,
	"node:6951": 0,
	"node:8821": 4.27,
	"node:9620": 0,
	"node:10159": 0,
	"node:11736": 4.27,
	"node:11838": 0,
	"node:12078": 5.12,
	"node:12208": 0,
	"node:12611": 0,
	"node:13619": 0,
	"node:13738": 6.03,
	"node:15083": 0,
	"node:16256": 0,
	"node:16499": 0,
	"node:18651": 4.27,
	"node:19044": 10.24,
	"node:20820": 0,
	"node:22271": 0,
	"node:23608": 0,
	"node:23905": 0,
	"node:24401": 0,
	"node:25700": 4.27,
	"node:26098": 0,
	"node:26107": 8.54,
	"node:26905": 4.27,
	"node:27785": 4.1,
	"node:27875": 1.36,
	"node:28975": 3.41,
	"node:30372": 4.1,
	"node:30871": 0,
	"node:31345": 4.1,
	"node:31977": 0,
	"node:32009": 0,
	"node:32123": 4.27,
	"node:32155": 4.27,
	"node:32399": 0,
	"node:32813": 0,
	"node:32951": 0,
	"node:33713": 0,
	"node:35356": 0,
	"node:35809": 1.36,
	"node:36293": 4.1,
	"node:36639": 0,
	"node:36814": 0,
	"node:37806": 0,
	"node:39280": 0,
	"node:40166": 0,
	"node:40480": 0,
	"node:41096": 4.27,
	"node:41437": 0,
	"node:42065": 10.24,
	"node:44628": 0,
	"node:44669": 0,
	"node:48974": 0,
	"node:53958": 0,
	"node:54176": 4.27,
	"node:54678": 4.27,
	"node:55400": 4.1,
	"node:55463": 4.27,
	"node:55554": 0,
	"node:55708": 14.61,
	"node:56349": 0,
	"node:57424": 0,
	"node:57462": 0,
	"node:57513": 0,
	"node:61246": 4.27,
	"node:61741": 0,
	"node:63517": 0,
	"node:63759": 0,
	"node:63863": 4.27,
	"node:64213": 4.27,
	"node:65207": 0,
	"slot:Weapon 1": 151.54,
	"slot:Weapon 2": 27.94, // 3.41 until PoB2 #3049 (v0.28.0) counted Rathpith Globe's spell damage per Mana
	"slot:Helmet": 47.43,
	"slot:Body Armour": 0,
	"slot:Gloves": -4.72,
	"slot:Boots": 0,
	"slot:Amulet": 73.81,
	"slot:Ring 1": 9.77,
	"slot:Ring 2": 0,
	"slot:Ring 3": 8.14,
	"slot:Flask 2": 0,
	"slot:Charm 1": 0,
	"slot:Charm 2": 0,
	"slot:Charm 3": 0,
	"jewel:15438": 29.75,
	"jewel:22613": 0,
	"jewel:23960": 1.81,
	"jewel:26178": 1.97,
	"jewel:31683": 0.53,
	"jewel:32671": -0.62,
	"jewel:33989": 0.85,
	"jewel:36130": 0.75,
	"jewel:38296": 9.75,
	"jewel:48768": 0.55,
	"jewel:50864": -0.62,
	"jewel:61419": 0,
	"jewel:62152": 2.98,
	"group:1": 0,
	"group:2": 0,
	"group:3": 7.68,
	"group:4": 0,
	"group:5": 10.24,
	"group:6": 0,
	"group:7": 0,
	"group:8": 0,
	"group:9": 0,
	"support:8:Trickster's Shard": 0,
	"support:8:Efficiency II": 0,
	"support:8:Mobility": 0,
	"support:8:Ricochet II": 0,
	"config:conditionFullLife": 0,
	"config:conditionHaveEnergyShield": 0,
	"config:multiplierRage": 0,
	"config:conditionCritRecently": 0,
	"config:conditionEnemyChilled": 0,
	"config:conditionEnemyShocked": 10.58,
};
const WARNING_TEXT =
	'The guide and your build use different hits of Spark (stat set: guide "Cold-Infused", yours "Base"), so the DPS numbers compare different hits. Pick the same stat set as the guide in PoB to compare like for like.';

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
});

describe.skipIf(!has)("saved stat sets on an edited F7 (R-09l)", () => {
	test("[R-09l] edited F7: stat set review row (user +81.09 % CombinedDPS with Cold-Infused) and a top warning; no number changed", async () => {
		engine ??= new EngineHost();
		const c = (await compareReport(engine, guideXml(), userXml(), {
			preset: "pinnacle-boss",
		})) as unknown as Report;
		// The numbers R-09l must leave alone (guide DPS at 60e8e7c4, moved by PoB2 #3049).
		expect(c.dpsStat).toBe("CombinedDPS");
		expect(c.dpsComparable).toBe(true);
		expect(c.mainSkill.guide.gem).toBe("Spark");
		expect(c.mainSkill.user.gem).toBe("Spark");
		expect(c.profiles.realistic.guide.CombinedDPS).toBeCloseTo(50386820, -1);
		expect(c.profiles.realistic.user.CombinedDPS).toBeCloseTo(52.91488, 4);
		expect(c.mainSkill.guide.CombinedDPS).toBeCloseTo(103895350.6, 0);
		expect(c.mainSkill.user.CombinedDPS).toBeCloseTo(52.914875, 5);
		expect(
			Object.fromEntries(
				c.rows.map((r) => [r.key, Math.round(r.dps * 100) / 100]),
			),
		).toEqual(F7_ROWS);
		expect(c.stageReview).toBeUndefined();
		// R-09l: bridge readings.
		expect(c.mainSkill.guide.statSet).toEqual({
			skillId: "SparkPlayer",
			saved: 2,
			effective: 2,
			labels: ["Base", "Cold-Infused"],
		});
		expect(c.mainSkill.user.statSet).toEqual({
			skillId: "SparkPlayer",
			saved: null,
			effective: 1,
			labels: ["Base", "Cold-Infused"],
		});
		expect(c.mainSkill.user.statSetGem).toEqual({
			index: 1,
			inFullDPS: false,
		});
		// R-09l: the row.
		const r = c.statSetReview;
		expect(r?.key).toBe("statSet:Spark");
		expect(r?.status).toBe("review");
		expect(r?.guide).toEqual({
			saved: 2,
			effective: 2,
			label: "Cold-Infused",
		});
		expect(r?.user).toEqual({ saved: null, effective: 1, label: "Base" });
		expect(r?.dpsStat).toBe("CombinedDPS");
		expect(r?.dps).toBeCloseTo(42.911079, 4);
		expect(r?.dpsPercent).toBeCloseTo(81.0945, 2);
		expect(r?.topWarning).toBe(true);
		expect(c.rows.some((x) => x.key.startsWith("statSet:"))).toBe(false);
		// R-09l: the top warning in report.md and the MCP summary.
		const md = renderMarkdown(
			buildFullReport(
				c as never,
				versionCheck(parseBuild(guideXml()), parseBuild(userXml())),
			),
		);
		expect(md.split("\n").slice(0, 25)).toContain(`> ⚠ ${WARNING_TEXT}`);
		const summary = JSON.parse(summarize(c as never, "r.json")) as Record<
			string,
			unknown
		>;
		expect(summary.statSetWarning).toBe(WARNING_TEXT);
	}, 900_000);

	test("[R-09l] F7: skillStatSet mutate switches the user's hit and restore brings back the unsaved set", async () => {
		engine ??= new EngineHost();
		const { buildId } = await engine.call<{ buildId: number }>("load", {
			xml: userXml(),
			name: "user",
		});
		const before = await engine.call<Main>("mainSkill", { buildId });
		// User's saved config.
		expect(before.group).toBe(7);
		expect(before.TotalDPS).toBeCloseTo(47.064643, 5);
		expect(before.statSet?.effective).toBe(1);
		const { token } = await engine.call<{ token: number }>("mutate", {
			buildId,
			kind: "skillStatSet",
			group: 7,
			index: 1,
			skillId: "SparkPlayer",
			statSet: 2,
		});
		const after = await engine.call<Main>("mainSkill", { buildId });
		await engine.call("restore", { buildId, token });
		const back = await engine.call<Main>("mainSkill", { buildId });
		expect(after.statSet).toEqual({
			skillId: "SparkPlayer",
			saved: 2,
			effective: 2,
			labels: ["Base", "Cold-Infused"],
		});
		expect(after.TotalDPS).toBeCloseTo(85.227188, 5);
		expect(back.statSet).toEqual(before.statSet);
		expect(back.TotalDPS).toBe(before.TotalDPS);
		expect(back.CombinedDPS).toBe(before.CombinedDPS);
	}, 600_000);
});
