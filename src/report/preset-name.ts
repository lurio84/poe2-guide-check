import type { PresetName } from "../config/presets.ts";

/** The presets by the names the app's form gives them; the CLI, the MCP tool and the JSON use the keys. */
export const PRESET_NAMES: Readonly<Record<"none" | PresetName, string>> = {
	"pinnacle-boss": "Pinnacle boss",
	mapping: "Mapping",
	none: "As exported",
};

export const presetName = (key: string): string =>
	PRESET_NAMES[key as keyof typeof PRESET_NAMES] ?? key;
