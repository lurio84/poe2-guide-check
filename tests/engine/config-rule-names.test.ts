import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { runtimePaths } from "../../src/engine/paths.ts";

// R-09s (spec/R-09.md): PoB2 renames gems between pins ("Mark for Death" became "Mark for Death I" and "II"),
// and a rule that looks for the old name just stops matching. So every name in the rules is looked up in the
// pinned data: no engine process, only its files.
const src = join(runtimePaths().pob2, "src");
const read = (...path: string[]) => readFileSync(join(src, ...path), "utf8");
const luaFiles = (dir: string): string[] =>
	readdirSync(join(src, dir), { recursive: true, encoding: "utf8" })
		.filter((f) => f.endsWith(".lua"))
		.map((f) => read(dir, f));
const all = (text: string, re: RegExp) =>
	[...text.matchAll(re)].map((m) => (m[1] as string).trim());

function pobNames() {
	const trees = readdirSync(join(src, "TreeData")).filter((d) =>
		/^\d+_\d+$/.test(d),
	);
	const version = (d: string) => {
		const [major, minor] = d.split("_").map(Number) as [number, number];
		return major * 1000 + minor;
	};
	const latest = trees.sort((a, b) => version(b) - version(a))[0] as string;
	const types = /\nSkillType = \{([\s\S]*?)\n\}/.exec(
		read("Data", "Global.lua"),
	);
	return {
		skills: luaFiles("Data/Skills").flatMap((t) =>
			all(t, /^\tname = "([^"]+)"/gm),
		),
		uniques: luaFiles("Data/Uniques").flatMap((t) =>
			all(t, /\[\[\r?\n?([^\r\n\]]+)/g),
		),
		passives: all(
			read("TreeData", latest, "tree.lua"),
			/\bname"?\]?\s*=\s*"([^"]+)"/g,
		),
		skillTypes: all(types?.[1] ?? "", /^\t(\w+) = \d+/gm),
	};
}

/** Words of the rules that are no gem, item or passive. A name never belongs here: fix the rule instead. */
const NOT_NAMES = new Set([
	// charge and ailment kinds, damage types
	"Power",
	"Frenzy",
	"Endurance",
	"Any",
	"Bleed",
	"Poison",
	"Ignite",
	"Shock",
	"Chill",
	"Freeze",
	"Electrocute",
	"Pin",
	"Blind",
	"Daze",
	"Fire",
	"Cold",
	"Lightning",
	// what the bridge calls its own signals (lua/config-signals.lua)
	"HaveMaximumPowerCharges",
	"HaveMaximumFrenzyCharges",
	"HaveMaximumEnduranceCharges",
	"CanApplyFireExposure",
	"CanApplyColdExposure",
	"CanApplyLightningExposure",
	"FireExposure",
	"ColdExposure",
	"LightningExposure",
	// PoB2 option value; the buffs of the same name; the resource
	"None",
	"Onslaught",
	"Energy Shield",
	// the family of Charge Profusion I and II, matched by its start
	"Charge Profusion",
]);

/** The rules' string literals that read like a name: capitalised, no sentence. */
function namesInRules(): string[] {
	const code = ["rules.ts", "evaluate.ts"]
		.map((f) => readFileSync(join("src", "config", f), "utf8"))
		.join("\n")
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/^\s*\/\/.*$/gm, "")
		.replace(/^import[\s\S]*?;$/gm, "");
	const sentence = /[(),]| from | support$| with a | stacking$| failed$/;
	return [...new Set(all(code, /"([A-Z][^"\n]*)"/g))].filter(
		(s) => !sentence.test(s),
	);
}

describe("names in the config rules (R-09s)", () => {
	test("[R-09s] the pinned data is read: known names of every kind are found", () => {
		const { skills, uniques, passives, skillTypes } = pobNames();
		expect(skills).toContain("Armour Breaker");
		expect(skills).toContain("Corrosion");
		expect(uniques).toContain("Wylund's Stake");
		expect(passives).toContain("Anvil's Weight");
		expect(passives).toContain("Resolute Technique");
		expect(skillTypes).toContain("ComboStacking");
		expect(namesInRules().length).toBeGreaterThan(80);
	});

	test.fails("[R-09s] every gem, item and passive a rule names exists in PoB2", () => {
		const known = new Set(Object.values(pobNames()).flat());
		expect(
			namesInRules().filter((n) => !known.has(n) && !NOT_NAMES.has(n)),
		).toEqual([]);
	});
});
