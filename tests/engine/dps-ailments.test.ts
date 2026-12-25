import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	buildFullReport,
	plainSummaryOf,
	renderMarkdown,
} from "../../src/report/render.ts";
import {
	addItems,
	addMod,
	edit,
	itemBench,
	pct,
	savedInSet,
	slots,
	TOL,
	type Totals,
	xmlOf,
} from "./_item-edits.ts";

// R-17x (spec/R-17.md). F4: the guide's Thrashing Vines poisons, the player's does not. Decompose does poison only.

const GUIDE = xmlOf("F4/guide.txt");
const USER = xmlOf("F4/user.txt");
const RING_1 = 7;

/** The build saved on a Decompose in a group of its own. */
function onDecompose(xml: string): string {
	const from = xml.indexOf("<SkillSet ");
	const set = xml.slice(from, xml.indexOf("</SkillSet>", from));
	const groups = set.match(/<Skill /g)?.length ?? 0;
	return edit(
		edit(
			xml,
			"</SkillSet>",
			`<Skill enabled="true" includeInFullDPS="nil" label="" mainActiveSkill="1" set1="true" set2="true" set3="true"><Gem nameSpec="Decompose" skillId="CorpseCloudPlayer" gemId="Metadata/Items/Gems/SkillGemCorpseCloud" variantId="CorpseCloud" level="10" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1" corruptLevel="0"/></Skill></SkillSet>`,
		),
		/mainSocketGroup="\d+"/,
		`mainSocketGroup="${groups + 1}"`,
	);
}
const markdown = (r: CompareReport) => {
	const version = { guide: "1_0", user: "1_0", same: true };
	return renderMarkdown(
		buildFullReport(r, {
			tree: version,
			target: version,
			ok: true,
			warnings: [],
		}),
	);
};

describe("[R-17x] poison, bleed and ignite count in the DPS", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const { report, oracle, load } = itemBench(() => host);

	test("[R-17x] F4: what gives the guide's poison has its worth, as PoB loads the edited build", async () => {
		// With each build's own settings: under the profile the enemy is already Poisoned, and then PoB2 (since v0.28.1,
		// #3059) gives nothing for "against Enemies that are not Poisoned", the guide's only source.
		const r = await report(GUIDE, USER, "none");
		expect(r.dpsStat).toBe("CombinedDPS");
		expect(r.dpsAilments?.user).toEqual({});
		const { guide, user } = r.mainSkill;
		const poison = r.dpsAilments?.guide?.poison ?? 0;
		expect(poison).toBeGreaterThan(guide.CombinedDPS / 100);
		// The player's own DPS is the same number as before.
		expect(user.CombinedDPS).toBeCloseTo(9186.27, 1);
		// First Sting (node 6088) read +0.0 % on TotalDPS. Its two lines, on the player's ring:
		const row = r.rows.find((x) => x.key === "node:6088");
		const withNode = addMod(
			USER,
			RING_1,
			`50% chance to Poison on Hit against Enemies that are not Poisoned
30% increased Magnitude of Poison you inflict on targets that are not Poisoned`,
		);
		const fresh = pct(
			await oracle(r, USER, "dps"),
			await oracle(r, withNode, "dps"),
		);
		expect(fresh).toBeGreaterThan(20);
		expect(Math.abs((row?.dpsPercent ?? 0) - fresh)).toBeLessThan(TOL);
		expect(markdown(r)).toContain(
			'DPS here includes poison (Path of Building\'s "Combined DPS"). Only the guide has poison.',
		);
	}, 300_000);

	test("[R-17x] a skill that only poisons has a DPS: PoB's own Total DPS inc. Poison", async () => {
		const user = onDecompose(USER);
		const guide = addMod(
			user,
			RING_1,
			"40% increased Magnitude of Poison you inflict",
		);
		const r = await report(guide, user);
		expect(r.mainSkill.user.gem).toBe("Decompose");
		expect(r.dpsStat).toBe("CombinedDPS");
		expect(r.mainSkill.user.dpsNotMeasured).toBeUndefined();
		const buildId = await load(user);
		const { output } = await host.call<{ output: Totals }>("calc", {
			buildId,
			keys: ["TotalDPS", "PoisonDPS", "WithPoisonDPS"],
		});
		expect(output.TotalDPS ?? 0).toBe(0);
		expect(output.PoisonDPS).toBeGreaterThan(0);
		expect(r.mainSkill.user.CombinedDPS).toBe(output.WithPoisonDPS);
		const unit = r.units.find((u) => u.kind === "item");
		const fresh = pct(
			await oracle(r, user, "dps"),
			await oracle(r, guide, "dps"),
		);
		expect(fresh).toBeGreaterThan(1);
		const got = unit?.measuredBy === "loop" ? unit.dpsPct : Number.NaN;
		expect(Math.abs(got - fresh)).toBeLessThan(TOL);
		expect(plainSummaryOf(r)?.dpsRatio).toBeCloseTo(1 / (1 + fresh / 100), 3);
		expect(markdown(r)).toContain(
			'DPS here includes poison (Path of Building\'s "Total DPS inc. Poison").',
		);
	}, 300_000);

	test("[R-17x] [R-17u] a build that poisons with its other weapon is measured with that one", async () => {
		// F4's player, saved on set 1. Set 2 holds the same staff with less spell damage and poison; the guide has neither.
		const staff = /<Item id="1">[\s\S]*?<\/Item>/.exec(USER)?.[0] ?? "";
		const poisons = edit(
			edit(staff, "91% more Spell Damage", "85% more Spell Damage"),
			"Corrupted\n",
			"100% chance to Poison on Hit\n150% increased Magnitude of Poison you inflict\nCorrupted\n",
		);
		const both = (item: string) =>
			slots(addItems(USER, edit(item, '<Item id="1">', '<Item id="99">')), {
				"Weapon 1 Swap": 99,
				"Weapon 2 Swap": 0,
			});
		const user = both(poisons);
		const guide = addMod(both(staff), RING_1, "10% increased Spell Damage");
		const r = await report(guide, user);
		expect(r.dpsStat).toBe("CombinedDPS");
		expect(r.basis.dpsWeaponSet?.user).toEqual({ saved: 1, measured: 2 });
		const dps = r.profiles?.realistic.user.CombinedDPS ?? 0;
		expect(dps).toBeGreaterThan(1.4 * (await oracle(r, user, "dps")));
		expect(dps).toBeCloseTo(await oracle(r, savedInSet(user, 2), "dps"), 1);
	}, 300_000);

	test("[R-17x] a guide on another skill, one with an average hit, leaves the player's poison in", async () => {
		// F5 saved on Engage (R-17n), against F4's player on Decompose.
		const slam = edit(
			xmlOf("F5/user.txt"),
			'mainSocketGroup="6"',
			'mainSocketGroup="5"',
		);
		const user = onDecompose(USER);
		const r = await report(slam, user);
		expect(r.mainSkill.guide.gem).toBe("Engage");
		expect(r.dpsComparable).toBe(false);
		expect(r.dpsStat).toBe("CombinedDPS");
		const fresh = await oracle(r, user, "dps");
		expect(fresh).toBeGreaterThan(0);
		expect(r.profiles?.realistic.user.CombinedDPS).toBeCloseTo(fresh, 1);
		const md = markdown(r);
		expect(md).not.toContain("shows no DPS line");
		// PoB's Combined DPS of an average-hit skill is that hit, not a DPS.
		expect(md).toMatch(
			/\*\*Guide main skill:\*\* Engage \(group 5, DPS not measured\)/,
		);
	}, 300_000);
});
