/** R-07 config part: facts read from PoB2's active config set. Contract: contracts/R-07-config.md. */
import type { BuildFacts } from "./types.ts";

export type ConfigValue = boolean | number | string;

/** One config option set away from its default (`configTab.input[var]`). */
export type ConfigOptionFact = {
	/** varList `var`. */
	key: string;
	/** varList `type`: check, count, countAllowZero, integer, float, list, text. */
	type: string;
	value: ConfigValue;
	/** `defaultState`, else the `defaultIndex` list value, else null. */
	default: ConfigValue | null;
};

/** An enabled, non-empty custom-mods block of the active config set. */
export type CustomModsBlock = { title: string; text: string };

export type ConfigFacts = {
	/** `tostring(configTab.activeConfigSetId)`. */
	configSetId: string;
	/** Set options only, sorted by key (byte order). */
	options: ConfigOptionFact[];
	customMods: CustomModsBlock[];
};

/** `BuildFacts` once the Lua `facts` method returns `config` (the implementation adds it to types.ts). */
export type BuildFactsWithConfig = BuildFacts & { config: ConfigFacts };
