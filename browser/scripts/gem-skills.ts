// The names Path of Building gives to the skills of a gem, for the page's "Main skill" list (spec/R-17.md,
// R-17w rule 7): a code only has the gem's own name. Read from the pinned Path of Building when the app
// is built, because the list is shown before the engine is downloaded.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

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

/**
 * `{ [skillId of the gem]: names }`: the active skills the gem grants, in PoB's order. Left out when it is
 * just the gem's own name, and for supports. A creature's skill ("Spectre: {0}") goes by the word before
 * the colon.
 */
export function gemSkills(pobDir: string): Record<string, string[]> {
	const data = join(pobDir, "src", "Data");
	const effects = new Map<string, { name: string; support: boolean }>();
	for (const file of readdirSync(join(data, "Skills")))
		if (file.endsWith(".lua"))
			for (const [id, body] of entries(
				readFileSync(join(data, "Skills", file), "utf8"),
				"skills",
			))
				effects.set(id, {
					name: (text(body, "name") ?? "").replace(/: \{0\}\s*$/, ""),
					support: /^\t+support = true/m.test(body),
				});
	const out: Record<string, string[]> = {};
	for (const [, body] of entries(
		readFileSync(join(data, "Gems.lua"), "utf8"),
		"",
	)) {
		const id = text(body, "grantedEffectId");
		if (!id) continue;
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
			?.map((n) => ids[Number(n)]);
		const names = [...new Set([...(order ?? []), ...ids])]
			.flatMap((i) => effects.get(i ?? "") ?? [])
			.filter((e) => e.name && !e.support)
			.map((e) => e.name);
		if (names.length === 0) continue; // a support
		if (!(names.length === 1 && names[0] === text(body, "name")))
			out[id] = names;
	}
	return out;
}
