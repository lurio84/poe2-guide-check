/** R-11d: read PoB2's `ifSkill` option-to-skill map from the pinned ConfigOptions.lua. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runtimePaths } from "../engine/paths.ts";

const VAR_RE = /\bvar\s*=\s*"([^"]+)"/;
const IF_SKILL_STRING_RE = /\bifSkill\s*=\s*"([^"]+)"/;
const IF_SKILL_LIST_RE = /\bifSkill\s*=\s*\{([^}]*)\}/;
const QUOTED_STRING_RE = /"([^"]+)"/g;

const cache = new Map<string, Map<string, string[]>>();

function parseIfSkillLine(line: string): [string, string[]] | null {
	if (line.startsWith("--")) return null;
	const varName = VAR_RE.exec(line)?.[1];
	if (!varName) return null;
	const single = IF_SKILL_STRING_RE.exec(line)?.[1];
	if (single) return [varName, [single]];
	const listBody = IF_SKILL_LIST_RE.exec(line)?.[1];
	if (listBody === undefined) return null;
	const skills = Array.from(
		listBody.matchAll(QUOTED_STRING_RE),
		(m) => m[1],
	).filter((s): s is string => Boolean(s));
	return skills.length > 0 ? [varName, skills] : null;
}

/**
 * Parses PoB2's `ConfigOptions.lua` source and returns a map of config `var` name to its
 * `ifSkill` skill names (`ifSkill = "X"` or `ifSkill = { "A", "B" }`). Entries without a `var`
 * (e.g. section headers or `{ label = ... }` lines) are ignored.
 */
export function parseConfigIfSkill(source: string): Map<string, string[]> {
	const map = new Map<string, string[]>();
	for (const rawLine of source.split(/\r?\n/)) {
		const parsed = parseIfSkillLine(rawLine.trim());
		if (parsed) map.set(parsed[0], parsed[1]);
	}
	return map;
}

/**
 * Loads the `var -> ifSkill[]` map from the pinned `runtime/pob2/src/Modules/ConfigOptions.lua`.
 */
export function loadConfigIfSkill(): Map<string, string[]> {
	const filePath = join(
		runtimePaths().pob2,
		"src",
		"Modules",
		"ConfigOptions.lua",
	);
	let cached = cache.get(filePath);
	if (!cached) {
		cached = parseConfigIfSkill(readFileSync(filePath, "utf8"));
		cache.set(filePath, cached);
	}
	return new Map(
		Array.from(cached.entries(), ([key, skills]) => [key, [...skills]]),
	);
}
