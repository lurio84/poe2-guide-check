import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { dpsStatNote } from "../../src/report/dps-stat.ts";
import { plainSummaryOf, renderPlainSummary } from "../../src/report/render.ts";
import {
	addGem,
	groupOf,
	inFullDps,
	replaceGem,
	savedOn,
	supportTag,
	withoutGroup,
} from "./_group-edits.ts";
import { edit, itemBench, slot, xmlOf } from "./_item-edits.ts";

// R-17t rule 2 (spec/R-17.md): both builds count skills in Full DPS, but not the same ones. "The same build" cases are
// F7's user on both sides, so any ratio but 1 is false; Full DPS reads 1.6 for both.

const F7 = xmlOf("F7/user.txt");
const SPARK = inFullDps(F7, "Spark");
const ORB = inFullDps(F7, "Orb of Storms");
const BOTH = inFullDps(SPARK, "Orb of Storms");
const F4 = xmlOf("F4/user.txt");
const F4_GUIDE = inFullDps(
	withoutGroup(xmlOf("F4/guide.txt"), "Entangle"),
	"Thrashing Vines",
);
const ARC = edit(
	F7,
	"</SkillSet>",
	`<Skill enabled="true" includeInFullDPS="nil" label="" mainActiveSkill="1" set1="true" set2="true" set3="true"><Gem nameSpec="Arc" skillId="ArcPlayer" gemId="Metadata/Items/Gems/SkillGemArc" variantId="Arc" level="18" quality="20" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1" corruptLevel="0"/></Skill></SkillSet>`,
);
const ARC_LIVING = addGem(
	ARC,
	"Arc",
	supportTag("Living Lightning II", "SupportLivingLightningPlayerTwo"),
);
const ORB_NO_GLOVES = slot(ORB, "Gloves", 0);

/** Both weapon sets exchanged and the other one saved as active, as in full-dps-emptied. */
const mirrored = (xml: string) =>
	xml
		.replace(
			/(name|slot)="(Weapon [12])( Swap)?"/g,
			(_m, key, slot, swap) => `${key}="${slot}${swap ? "" : " Swap"}"`,
		)
		.replace(/<WeaponSet([12])\b/g, (_m, n) => `<WeaponSet${3 - Number(n)}`)
		.replace(/set1="(\w+)"(\s+)set2="(\w+)"/g, 'set1="$3"$2set2="$1"')
		.replace(/weaponSet="1"/g, 'weaponSet="2"');

const ratio = (r: CompareReport) => plainSummaryOf(r)?.dpsRatio;

describe("[R-17t] each build counts other skills in Full DPS", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const { report } = itemBench(() => host);

	const expectCombined = (r: CompareReport) => {
		expect(r.dpsStat).toBe("CombinedDPS");
		expect(r.skippedDpsStats).toEqual([
			{ stat: "FullDPS", reason: "other-skills" },
		]);
		expect(dpsStatNote(r)).toContain("count different skills in Full DPS");
	};

	test("[R-17t] the same build with other ticks has the same DPS", async () => {
		for (const [guide, user] of [
			[ORB, SPARK],
			[SPARK, BOTH],
		] as const) {
			const r = await report(guide, user);
			expectCombined(r);
			expect(ratio(r)).toBe(1);
		}
	}, 600_000);

	test("[R-17t] the same skill counted in one group and in two is not the same", async () => {
		const spark = groupOf(F7, "Spark");
		const counted = groupOf(SPARK, "Spark");
		const twice = (second: string) =>
			edit(SPARK, "</SkillSet>", `${second}</SkillSet>`);
		const r = await report(twice(spark), twice(counted));
		expectCombined(r);
		expect(ratio(r)).toBe(1);
		const same = await report(twice(counted), twice(counted));
		expect(same.dpsStat).toBe("FullDPS");
	}, 600_000);

	test("[R-17t] a main skill without damage: Full DPS stays for the player's rows, without a ratio", async () => {
		// Group 4 is Ghost Dance.
		const r = await report(savedOn(ORB, 4), savedOn(SPARK, 4));
		expect(r.dpsStat).toBe("FullDPS");
		expect(r.dpsComparable).toBe(true);
		const plain = plainSummaryOf(r);
		expect(plain).toMatchObject({
			dpsRatio: null,
			dpsWithheld: "full-dps-skills",
		});
		expect(renderPlainSummary(plain as NonNullable<typeof plain>)).toContain(
			"DPS is not compared because the guide's Full DPS counts different skills from yours",
		);
		expect(dpsStatNote(r)).toContain("The guide's counts other skills");
	}, 300_000);

	// The builds full-dps-emptied and dps-stat-both-builds used until 2026-12-25, when rule 2 took Full DPS from them.
	test.each([
		[
			"F4, Entangle against Thrashing Vines",
			F4_GUIDE,
			inFullDps(F4, "Entangle"),
			"none",
		],
		[
			"F4, both skills against one",
			F4_GUIDE,
			inFullDps(inFullDps(F4, "Entangle"), "Thrashing Vines"),
			"none",
		],
		[
			"F7, Orb of Storms against both",
			inFullDps(
				replaceGem(
					ORB_NO_GLOVES,
					"Orb of Storms",
					"Chain II",
					supportTag("Pure Brutality", "SupportBrutalityPlayerThree"),
				),
				"Spark",
			),
			ORB_NO_GLOVES,
			"none",
		],
		[
			"F7, Shard of Winter against Spark",
			xmlOf("F7/guide.txt"),
			mirrored(inFullDps(F7, "Shard of Winter")),
			"none",
		],
		[
			"F7, Arc against Spark",
			inFullDps(ARC_LIVING, "Spark"),
			inFullDps(ARC, "Arc"),
			"pinnacle-boss",
		],
	] as const)(
		"[R-17t] %s: the main skill on both sides",
		async (_name, guide, user, preset) => {
			expectCombined(await report(guide, user, preset));
		},
		300_000,
	);
});
