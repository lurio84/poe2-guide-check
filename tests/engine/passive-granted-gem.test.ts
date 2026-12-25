import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import type { GemFact } from "../../src/diff/skills-types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport } from "../../src/report/render.ts";
import { CLEAN_VERSION } from "./_cards.ts";
import { withoutGroup } from "./_group-edits.ts";
import { impact } from "./_guide-edits.ts";
import { edit, itemBench, TOL, xmlOf } from "./_item-edits.ts";
import { pairReport, shutdownReportHost } from "./_reports.ts";

// R-08-usable item 8: Target: Cadigan's Forge (Infiltrator) grants Remnants of Kalguur, which is also a gem anyone can
// socket. The guide is F6's user as an Infiltrator with that passive and a support in its skill; the player is F6's
// guide at level 70, whose attacks can miss, with Spirit to spare. Expected values: the player's XML with the gem
// socketed, loaded fresh.

const has = existsSync("tests/fixtures/F6/user.txt");
const NODE = 15622;
const REMNANTS_OPTION = 51605;
const LEVEL = 70;
const GEM = "Remnants of Kalguur";

const gemTag = (name: string, skillId: string, level: number) =>
	`<Gem nameSpec="${name}" skillId="${skillId}" level="${level}" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1" corruptLevel="0"/>`;
const remnants = (level: number, source = "") =>
	`<Skill enabled="true" label="" mainActiveSkill="1"${source}>${gemTag(GEM, "MetaRemnantsOfKalguurPlayer", level)}${gemTag("Precision II", "SupportPrecisionPlayerTwo", 1)}</Skill>`;
const withGroup = (xml: string, group: string) =>
	edit(xml, "</SkillSet>", `${group}</SkillSet>`);

describe.skipIf(!has)("an ordinary gem that a passive grants", () => {
	let host: EngineHost;
	let report: CompareReport;
	const bench = itemBench(() => host);
	const f6 = xmlOf("F6/user.txt");
	const infiltrator = edit(
		f6,
		/<Spec [\s\S]*?<\/Spec>/,
		`<Spec ascendClassId="2" ascendancyInternalId="Shadow2" classId="4" classInternalId="4" masteryEffects="" nodes="45406,13317,${NODE}" secondaryAscendClassId="nil" treeVersion="1_0"><Sockets/><Overrides><VariantOverride effectId="${REMNANTS_OPTION}" nodeId="${NODE}"/></Overrides></Spec>`,
	);
	const guide = withGroup(infiltrator, remnants(20, ` source="Tree:${NODE}"`));
	const player = edit(
		withoutGroup(
			withoutGroup(xmlOf("F6/guide.txt"), "Ghost Dance"),
			"Wind Dancer",
		),
		/(?<=<Build [^>]*\blevel=")\d+/,
		String(LEVEL),
	);
	const socketed = (level: number) => {
		// The last group of the set in use, so that the player's main one keeps its place.
		const set = /<SkillSet id="2"[\s\S]*?(?=<\/SkillSet>)/;
		return edit(player, set, `${set.exec(player)?.[0]}${remnants(level)}`);
	};
	const groups = async (xml: string) =>
		(await host.call<BuildFacts>("facts", { buildId: await bench.load(xml) }))
			.skills.groups;
	const row = (): Row => {
		const found = report.rows.filter(
			(r) => r.key.startsWith("group:") && r.name.startsWith(GEM),
		);
		expect(found).toHaveLength(1);
		return found[0] as Row;
	};

	beforeAll(async () => {
		report = await pairReport("F6-kalguur", guide, player, "pinnacle-boss");
		await shutdownReportHost();
		host = new EngineHost();
	}, 600_000);
	afterAll(async () => {
		await host?.shutdown();
	});

	test("[R-08-usable] the facts say which skill of a passive is no gem", async () => {
		const mainGem = async (xml: string, source: string) =>
			(await groups(xml)).find((g) => g.source === source)?.gems[0] as GemFact;
		const gem = await mainGem(guide, `Tree:${NODE}`);
		expect(gem.name).toBe(GEM);
		expect(gem.grantedOnly).toBeUndefined();
		const form = await mainGem(f6, "Tree:1739");
		expect(form).toMatchObject({ name: "Hollow Form", grantedOnly: true });
	}, 120_000);

	test("[R-08-usable] it is ranked with its number, and nothing says it is locked or no gem", async () => {
		const r = row();
		expect(r.locked).toBeUndefined();
		expect(r.grantedBy).toBeUndefined();
		expect(r.zero).toBe(false);
		const real = await impact(bench, report, player, socketed(20));
		expect(Math.abs(r.dpsPercent - real.dps)).toBeLessThan(TOL);
		expect(Math.abs(r.ehpPercent - real.ehp)).toBeLessThan(TOL);
		expect(
			buildFullReport(report, CLEAN_VERSION).rankedDifferences.map(
				(d) => d.key,
			),
		).toContain(r.key);
	}, 120_000);

	test("[R-08-usable] it has the needs and the level that works of a gem the guide socketed itself", async () => {
		const r = row();
		expect(r.needs).toContainEqual(
			expect.objectContaining({
				what: "level",
				piece: GEM,
				need: 90,
				have: LEVEL,
				own: true,
			}),
		);
		const asked = async (xml: string) => {
			const index = (await groups(xml)).findIndex(
				(g) => g.gems[0]?.name === GEM,
			);
			const { changes } = await host.call<{
				changes: { needs: unknown[]; usable?: { level: number } }[];
			}>("requirements", {
				buildId: await bench.load(player),
				xml,
				changes: [{ id: "g", kind: "group", guideGroup: index + 1 }],
			});
			return changes[0];
		};
		const own = await asked(guide);
		expect(own).toEqual(await asked(withGroup(f6, remnants(20))));
		const now = r.usableNow;
		expect(now?.level).toBe(own?.usable?.level);
		expect(now?.level).toBeGreaterThan(1);
		const real = await impact(bench, report, player, socketed(now?.level ?? 0));
		expect(Math.abs((now?.dpsPct ?? 0) - real.dps)).toBeLessThan(TOL);
		expect(Math.abs((now?.ehpPct ?? 0) - real.ehp)).toBeLessThan(TOL);
	}, 180_000);
});
