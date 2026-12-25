// The names Path of Building gives to the skills of a gem, for the page's "Main skill" list (spec/R-17.md,
// R-17w rule 7): a code only has the gem's own name. Read from the pinned Path of Building when the app
// is built, because the list is shown before the engine is downloaded.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { GemSkill, GemSkills } from "../worker/player-skills.ts";

/** Top-level entries of a PoB data table: [key, body]. */
const entries = (text: string, open: string): [string, string][] =>
	[
		...text.matchAll(
			new RegExp(
				`^(\\t?)${open}\\["([^"]+)"\\] = \\{\\r?\\n([\\s\\S]*?)^\\1\\}`,
				"gm",
			),
		),
	].map((m) => [m[2] ?? "", m[3] ?? ""]);
const text = (body: string, key: string) =>
	new RegExp(`^\\t+${key} = "([^"]*)"`, "m").exec(body)?.[1];

type Effect = {
	name: string;
	support: boolean;
	listed: boolean;
	gated: boolean;
};

/**
 * The stats whose entry in SkillStatMap.lua has a global effect: PoB2 marks a skill that has one as soon as
 * it calculates it (Data.lua). Some of those it does list with the box off, so the list can leave one out.
 */
function globalStats(data: string): string[] {
	const map = readFileSync(join(data, "SkillStatMap.lua"), "utf8");
	return [...map.matchAll(/^\[(["'])([^"'\]]+)\1\] = \{\r?\n([\s\S]*?)^\}/gm)]
		.filter((m) => m[3]?.includes("GlobalEffect"))
		.map((m) => `"${m[2]}"`);
}

/** Every skill of PoB2's data, with what CalcSetup.lua asks before it lists one. */
function readEffects(data: string): Map<string, Effect> {
	const stats = globalStats(data);
	const effects = new Map<string, Effect>();
	for (const file of readdirSync(join(data, "Skills")))
		if (file.endsWith(".lua"))
			for (const [id, body] of entries(
				readFileSync(join(data, "Skills", file), "utf8"),
				"skills",
			)) {
				const support = /^\t+support = true/m.test(body);
				effects.set(id, {
					name: (text(body, "name") ?? "").replace(/: \{0\}\s*$/, ""),
					support,
					// some command gems have no stat set to calculate
					listed: !support && /^\tstatSets = \{/m.test(body),
					// Data.lua's hasGlobalEffect, from the skill's own entry or from one of its stats
					gated:
						body.includes("GlobalEffect") ||
						stats.some((stat) => body.includes(stat)),
				});
			}
	return effects;
}

/** The skills of a gem in PoB2's order (`grantedEffectList`). */
function grantedIds(body: string): string[] {
	const id = text(body, "grantedEffectId");
	if (!id) return [];
	const ids = [id];
	for (let n = 1; ; n++) {
		const more = text(body, `additionalGrantedEffectId${n}`);
		if (!more) break;
		ids.push(more);
	}
	// Data.lua: positions counted from 0; the ones it leaves out go last
	const order = /^\t+grantedEffectDisplayOrder = \{([^}]*)\}/m
		.exec(body)?.[1]
		?.match(/\d+/g)
		?.map((n) => ids[Number(n)] ?? "");
	return [...new Set([...(order ?? []), ...ids])].filter((i) => i !== "");
}

/**
 * `{ [skillId of the gem]: skills }`: the active skills PoB2 lists for the gem, in its order. A skill it
 * lists only while the gem's global effect is on comes as `[name, n]`, for the gem's `enableGlobal<n>`.
 * Left out when it is just the gem's own name, and for supports. A creature's skill ("Spectre: {0}") goes
 * by the word before the colon.
 */
export function gemSkills(pobDir: string): GemSkills {
	const data = join(pobDir, "src", "Data");
	const effects = readEffects(data);
	const out: GemSkills = {};
	for (const [, body] of entries(
		readFileSync(join(data, "Gems.lua"), "utf8"),
		"",
	)) {
		const ids = grantedIds(body);
		if (ids.every((i) => effects.get(i)?.support !== false)) continue; // a support
		const skills = ids.flatMap((i, at): GemSkill[] => {
			const e = effects.get(i);
			if (!e?.listed || !e.name) return [];
			return [e.gated ? [e.name, at + 1] : e.name];
		});
		if (!(skills.length === 1 && skills[0] === text(body, "name")))
			out[text(body, "grantedEffectId") ?? ""] = skills;
	}
	return out;
}
