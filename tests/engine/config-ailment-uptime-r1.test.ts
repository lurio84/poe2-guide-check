import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import { PRESETS } from "../../src/config/presets.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";
import { EngineHost } from "../../src/engine/host.ts";

const EMPTY_BUILD = {
	input: {} as Record<string, string | number | boolean>,
	customMods: [] as string[],
};

const values = PRESETS["pinnacle-boss"];

function buildXml(opts: {
	gemId: string;
	skillId: string;
	nameSpec: string;
	itemsXml: string;
	slotsXml: string;
}): string {
	return `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
	<Build level="90" targetVersion="0_1" className="Warrior" ascendClassName="None" mainSocketGroup="1"/>
	<Tree activeSpec="1">
		<Spec title="Default" treeVersion="0_5" classId="1" ascendClassId="0" nodes=""/>
	</Tree>
	<Skills activeSkillSet="1">
		<SkillSet id="1">
			<Skill enabled="true" slot="" mainActiveSkill="1" mainActiveSkillCalcs="1">
				<Gem nameSpec="${opts.nameSpec}" gemId="${opts.gemId}" skillId="${opts.skillId}" level="20" quality="0" enabled="true"/>
			</Skill>
		</SkillSet>
	</Skills>
	<Items activeItemSet="1">
		${opts.itemsXml}
		<ItemSet id="1">
			${opts.slotsXml}
		</ItemSet>
	</Items>
	<Config activeConfigSet="1">
		<ConfigSet id="1"/>
	</Config>
</PathOfBuilding2>`;
}

describe("config signals ailment duration & off-hand attacks (R-09d r1)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-09] flat ailment chance with no matching damage has duration 0 and never enables", async () => {
		// Frostbolt deals only Cold damage. Flat Shock chance with 0 Lightning damage leaves
		// ShockDuration unset (CalcOffence.lua:5726); flat Ignite chance with Deal no Fire Damage
		// leaves IgniteDuration unset (CalcOffence.lua:5198).
		const xml = buildXml({
			nameSpec: "Frostbolt",
			gemId: "Metadata/Items/Gems/SkillGemFrostBolt",
			skillId: "FrostboltPlayer",
			itemsXml: `<Item id="1">
Rarity: RARE
Test Ring
Iron Ring
Implicits: 0
5000% increased Cold Damage
50% chance to Ignite
50% chance to Shock
Deal no Fire Damage
</Item>`,
			slotsXml: `<Slot name="Ring 1" itemId="1"/>`,
		});
		await host.call("load", { xml });
		const { signals } = await host.call<{ signals: ConfigSignals }>(
			"configSignals",
			{ values },
		);
		const fb = signals.skills.find((s) => s.name === "Frostbolt");
		expect(fb).toBeDefined();
		expect(fb?.ailments.Ignite).toBeGreaterThan(0);
		expect(fb?.ailments.Shock).toBeGreaterThan(0);
		expect(fb?.ailmentDurations.Ignite).toBe(0);
		expect(fb?.ailmentDurations.Shock).toBe(0);
		expect(fb?.ailmentDurations.Bleed).toBe(0);
		expect(fb?.ailmentDurations.Poison).toBe(0);
		expect(fb?.ailmentDurations.Chill).toBeGreaterThan(0);

		const res = await evaluateRealisticConfig(
			signals,
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyIgnited" in res.values).toBe(false);
		expect("conditionEnemyShocked" in res.values).toBe(false);
		const igniteRow = res.rows.find((r) => r.key === "conditionEnemyIgnited");
		const shockRow = res.rows.find((r) => r.key === "conditionEnemyShocked");
		expect(igniteRow?.status).toBe("review");
		expect(igniteRow?.source).toMatch(/Ignite uptime 0 %/);
		expect(shockRow?.status).toBe("review");
		expect(shockRow?.source).toMatch(/Shock uptime 0 %/);
	}, 120_000);

	test("[R-09] off-hand-only attack (Shield Charge) reads hitChance, ailments, and duration from OffHand", async () => {
		// Shield Charge sets skillFlags.weapon2Attack = true and leaves output.MainHand = {}.
		const xml = buildXml({
			nameSpec: "Shield Charge",
			gemId: "Metadata/Items/Gems/SkillGemShieldCharge",
			skillId: "ShieldChargePlayer",
			itemsXml: `<Item id="1">
Rarity: RARE
Test Shield
Splintered Tower Shield
Armour: 500
Implicits: 0
</Item>
<Item id="2">
Rarity: RARE
Bleed Ring
Iron Ring
Implicits: 0
100% chance to Bleed on Hit
+200 to Accuracy Rating
</Item>`,
			slotsXml: `<Slot name="Weapon 2" itemId="1"/>
<Slot name="Ring 1" itemId="2"/>`,
		});
		await host.call("load", { xml });
		const { signals } = await host.call<{ signals: ConfigSignals }>(
			"configSignals",
			{ values },
		);
		const sc = signals.skills.find((s) => s.name === "Shield Charge");
		expect(sc).toBeDefined();
		expect(sc?.hitChance).toBeGreaterThan(0);
		expect(sc?.hitRate).toBeGreaterThan(0);
		expect(sc?.ailments.Bleed).toBeGreaterThan(0);
		expect(sc?.ailmentDurations.Bleed).toBeGreaterThan(0);

		const res = await evaluateRealisticConfig(
			signals,
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.conditionEnemyBleeding).toBe(true);
	}, 120_000);
});
