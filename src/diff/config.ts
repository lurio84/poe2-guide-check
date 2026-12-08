/** R-07 unit (9) config options and custom mods. Contract: contracts/R-07-config.md. */
import type {
	ConfigFacts,
	ConfigValue,
	CustomModsBlock,
} from "./config-types.ts";

export type ConfigOptionUnit = {
	kind: "config";
	key: string;
	type: string;
	/** null = unset (at its default) on that side. */
	guide: ConfigValue | null;
	user: ConfigValue | null;
	default: ConfigValue | null;
	/** R-11d: PoB `ifSkill` names from ConfigOptions.lua, attached by compare report. */
	ifSkill?: string[];
};

export type CustomModsUnit = {
	kind: "custom-mods";
	guide: CustomModsBlock[];
	user: CustomModsBlock[];
};

export type ConfigDiffUnit = ConfigOptionUnit | CustomModsUnit;

function byteCompare(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

export function diffConfig(
	guide: ConfigFacts,
	user: ConfigFacts,
): ConfigDiffUnit[] {
	const guideByKey = new Map(guide.options.map((o) => [o.key, o]));
	const userByKey = new Map(user.options.map((o) => [o.key, o]));
	const keys = [...new Set([...guideByKey.keys(), ...userByKey.keys()])].sort(
		byteCompare,
	);

	const units: ConfigDiffUnit[] = [];
	for (const key of keys) {
		const g = guideByKey.get(key);
		const u = userByKey.get(key);
		const gv = g ? g.value : null;
		const uv = u ? u.value : null;
		if (gv === uv) continue;
		const entry = g ?? u;
		if (!entry) continue;
		units.push({
			kind: "config",
			key,
			type: entry.type,
			guide: gv,
			user: uv,
			default: entry.default,
		});
	}

	const gm = guide.customMods;
	const um = user.customMods;
	const modsDiffer =
		gm.length !== um.length ||
		gm.some((b, i) => b.title !== um[i]?.title || b.text !== um[i]?.text);
	if (modsDiffer) units.push({ kind: "custom-mods", guide: gm, user: um });

	return units;
}
