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

const LABEL_RE = /\blabel\s*=\s*"((?:[^"\\]|\\.)*)"/;
const labelCache = new Map<string, Map<string, string>>();

/** Strips PoB colour codes (`^7`, `^xFF9922`) and the trailing colon from a ConfigOptions label. */
export function cleanPobLabel(raw: string): string {
	return raw
		.replace(/\^x[0-9A-Fa-f]{6}/g, "")
		.replace(/\^\d/g, "")
		.replace(/\\"/g, '"')
		.replace(/\s+/g, " ")
		.trim()
		.replace(/:$/, "")
		.trim();
}

/**
 * Parses PoB2's `ConfigOptions.lua` source and returns a map of config `var` name to PoB's own
 * option label (colour codes stripped). Only entries with `var` and `label` on the same line.
 */
export function parseConfigLabels(source: string): Map<string, string> {
	const map = new Map<string, string>();
	for (const rawLine of source.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (line.startsWith("--")) continue;
		const varName = VAR_RE.exec(line)?.[1];
		const raw = LABEL_RE.exec(line)?.[1];
		if (!varName || raw === undefined) continue;
		const label = cleanPobLabel(raw);
		if (label.length > 0 && !map.has(varName)) map.set(varName, label);
	}
	return map;
}

/** Loads the `var -> label` map from the pinned ConfigOptions.lua; empty when unreadable. */
export function loadConfigLabels(): Map<string, string> {
	try {
		const filePath = join(
			runtimePaths().pob2,
			"src",
			"Modules",
			"ConfigOptions.lua",
		);
		let cached = labelCache.get(filePath);
		if (!cached) {
			cached = parseConfigLabels(readFileSync(filePath, "utf8"));
			labelCache.set(filePath, cached);
		}
		return new Map(cached);
	} catch {
		return new Map();
	}
}
