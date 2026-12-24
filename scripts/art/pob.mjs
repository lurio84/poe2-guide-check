// Dev-only helpers shared by the art scripts: read item, gem and passive-tree data from the pinned PoB2 runtime.
// Nothing here ships; the report reads only assets/art/manifest.json and the webp files it names.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export function pobSrc() {
	const rt = process.env.POE2GC_RUNTIME;
	if (!rt)
		throw new Error(
			"set POE2GC_RUNTIME to the runtime/ folder of a checkout with the pinned PoB2 staged",
		);
	const src = join(rt, "pob2", "src");
	if (!existsSync(join(src, "Data")))
		throw new Error(`no PoB2 Data under ${src}`);
	return src;
}

export const CACHE =
	process.env.POE2GC_ART_CACHE ??
	fileURLToPath(new URL("./.cache/", import.meta.url));

/** File-name-safe key: lower case, runs of other characters become "-". */
export const slug = (s) =>
	s
		.toLowerCase()
		.replace(/['’]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");

/** File key for a passive icon path from tree.json (the art cache and assets/art/passives use it). */
export const passiveSlug = (icon) =>
	slug(
		icon
			.replace(/^Art\/2DArt\/SkillIcons\/(passives\/)?/i, "")
			.replace(/\.(dds|png)$/i, ""),
	);

/** Uniques from Data/Uniques/*.lua (top level only): first line is the name, second the base type. */
export function uniques(src = pobSrc()) {
	const out = new Map();
	const dir = join(src, "Data", "Uniques");
	for (const f of readdirSync(dir).filter((f) => f.endsWith(".lua"))) {
		for (const block of readFileSync(join(dir, f), "utf8")
			.split("[[")
			.slice(1)) {
			const lines = block
				.split("]]")[0]
				.split(/\r?\n/)
				.map((l) => l.trim())
				.filter(Boolean);
			if (lines.length >= 2 && !out.has(lines[0]))
				out.set(lines[0], { name: lines[0], base: lines[1], file: f });
		}
	}
	// generated uniques (Special/Generated.lua builds their text in Lua): `local x = { "Name", "Base", ...`
	const gen = join(dir, "Special", "Generated.lua");
	const known = new Set(bases(src).map((b) => b.name));
	if (existsSync(gen))
		for (const m of readFileSync(gen, "utf8").matchAll(
			/=\s*\{\s*\r?\n\s*"([^"]+)",\s*\r?\n\s*"([^"]+)",/g,
		))
			if (!out.has(m[1]) && known.has(m[2]))
				out.set(m[1], {
					name: m[1],
					base: m[2],
					file: "Special/Generated.lua",
				});
	return [...out.values()];
}

/**
 * Base types from Data/Bases/*.lua: item type, hands (0 = not a weapon, 1, 2), hidden flag. Entries are keyed by game
 * metadata id with the name inside (older PoB2 releases: by the name itself); of several with one name, a visible one.
 */
export function bases(src = pobSrc()) {
	const out = new Map();
	const dir = join(src, "Data", "Bases");
	for (const f of readdirSync(dir).filter((f) => f.endsWith(".lua"))) {
		for (const m of readFileSync(join(dir, f), "utf8").matchAll(
			/itemBases\["([^"]+)"\] = \{([\s\S]*?)\n\}/g,
		)) {
			const body = m[2];
			const name = /\n\tname = "([^"]+)"/.exec(body)?.[1] ?? m[1];
			const hidden = /\n\thidden = true/.test(body);
			const tags = /tags = \{([^}]*)\}/.exec(body)?.[1] ?? "";
			const h = /\b(two_hand_weapon|twohand)\b/.test(tags)
				? 2
				: /\b(one_hand_weapon|onehand)\b/.test(tags)
					? 1
					: 0;
			if (!out.has(name) || (out.get(name).hidden && !hidden))
				out.set(name, {
					name,
					type: /type = "([^"]+)"/.exec(body)?.[1] ?? "",
					h,
					hidden,
					file: f,
				});
		}
	}
	return [...out.values()];
}

/** Gems from Data/Gems.lua: name, game metadata id, granted effect, support flag, dominant attribute colour. */
export function gems(src = pobSrc()) {
	const out = new Map();
	for (const block of readFileSync(join(src, "Data", "Gems.lua"), "utf8")
		.split(/\n\t\["Metadata\/Items\/Gems\//)
		.slice(1)) {
		const id = `Metadata/Items/Gems/${block.split('"]')[0]}`;
		const name = /\n\t\tname = "([^"]+)"/.exec(block)?.[1];
		const effect = /grantedEffectId = "([^"]+)"/.exec(block)?.[1];
		if (!name || !effect || out.has(name)) continue;
		const req = (k) =>
			Number(new RegExp(`${k} = (\\d+)`).exec(block)?.[1] ?? 0);
		const r = { str: req("reqStr"), dex: req("reqDex"), int: req("reqInt") };
		const max = Math.max(r.str, r.dex, r.int);
		const attr =
			max === 0
				? "none"
				: ["str", "dex", "int"].filter((k) => r[k] === max).join("-");
		out.set(name, {
			name,
			id,
			effect,
			support: /\n\t\t\tsupport = true/.test(block),
			attr,
		});
	}
	return [...out.values()];
}
