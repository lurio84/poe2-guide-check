import { describe, expect, test } from "vitest";
import { diffConfig } from "../../src/diff/config.ts";
import type {
	ConfigFacts,
	ConfigOptionFact,
} from "../../src/diff/config-types.ts";

// R-07 config part (unit 9) on synthetic facts (no engine). Contract: contracts/R-07-config.md.

const opt = (
	key: string,
	value: ConfigOptionFact["value"],
	type = "check",
	def: ConfigOptionFact["default"] = null,
): ConfigOptionFact => ({ key, type, value, default: def });
const facts = (
	options: ConfigOptionFact[],
	customMods: ConfigFacts["customMods"] = [],
): ConfigFacts => ({ configSetId: "1", options, customMods });

describe("config diff (R-07 unit 9)", () => {
	test("[R-07] equal configs give no units", () => {
		const f = facts(
			[opt("buffOnslaught", true), opt("multiplierRage", 30, "count")],
			[{ title: "Default", text: "+10 to Strength" }],
		);
		expect(diffConfig(f, structuredClone(f))).toEqual([]);
	});

	test("[R-07] a key set on one side only is a unit with null on the other side", () => {
		const g = facts([opt("multiplierRage", 30, "count")]);
		const u = facts([opt("conditionEnemyIgnited", true)]);
		expect(diffConfig(g, u)).toEqual([
			{
				kind: "config",
				key: "conditionEnemyIgnited",
				type: "check",
				guide: null,
				user: true,
				default: null,
			},
			{
				kind: "config",
				key: "multiplierRage",
				type: "count",
				guide: 30,
				user: null,
				default: null,
			},
		]);
	});

	test("[R-07] a differing value is one unit; type and default come from the guide entry", () => {
		const q = "questAct 2Valley of the TitansMedallion";
		const g = facts([
			opt(
				q,
				"30% increased Charm Effect Duration\n\t+1 Charm Slot",
				"list",
				"None",
			),
		]);
		const u = facts([
			opt(
				q,
				"30% increased Charm Charges Gained\n\t+1 Charm Slot",
				"list",
				"None",
			),
		]);
		expect(diffConfig(g, u)).toEqual([
			{
				kind: "config",
				key: q,
				type: "list",
				guide: "30% increased Charm Effect Duration\n\t+1 Charm Slot",
				user: "30% increased Charm Charges Gained\n\t+1 Charm Slot",
				default: "None",
			},
		]);
	});

	test('[R-07] values compare strictly (1 vs "1" differ)', () => {
		const g = facts([opt("enemyDistance", 1, "count")]);
		const u = facts([opt("enemyDistance", "1", "count")]);
		expect(diffConfig(g, u)).toHaveLength(1);
	});

	test("[R-07] units are ordered by key byte order, not input order", () => {
		const g = facts([opt("b", true), opt("a", true), opt("Z", true)]);
		const u = facts([]);
		expect(
			diffConfig(g, u).map((x) => (x.kind === "config" ? x.key : "")),
		).toEqual(["Z", "a", "b"]);
		const g2 = facts([opt("Z", true), opt("a", true), opt("b", true)]);
		expect(diffConfig(g2, u)).toEqual(diffConfig(g, u));
	});

	test("[R-07] custom mods differing give exactly one whole-list unit, after the option units", () => {
		const gm = [
			{ title: "Default", text: "+44% Lightning Resistance" },
			{ title: "Buffs", text: "Gain 69% of Damage as Chaos Damage" },
		];
		const g = facts([opt("buffOnslaught", true)], gm);
		const u = facts([], []);
		const units = diffConfig(g, u);
		expect(units.map((x) => x.kind)).toEqual(["config", "custom-mods"]);
		expect(units[1]).toEqual({ kind: "custom-mods", guide: gm, user: [] });
	});

	test("[R-07] custom mods: same blocks give none; a different title or order gives one", () => {
		const a = { title: "A", text: "x" };
		const b = { title: "B", text: "y" };
		expect(diffConfig(facts([], [a, b]), facts([], [a, b]))).toEqual([]);
		expect(diffConfig(facts([], [a, b]), facts([], [b, a]))).toHaveLength(1);
		expect(
			diffConfig(facts([], [a]), facts([], [{ title: "Other", text: "x" }])),
		).toHaveLength(1);
	});
});
