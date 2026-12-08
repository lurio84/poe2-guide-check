// Dev-only: reads item and gem art from a local Path of Exile 2 install (read-only) into the art cache, for
// scripts/art/build.mjs. Bundles are decompressed by pathofexile-dat (MIT, SnosMe/poe-dat-viewer; Oodle via the
// open-source ooz port). Names come from PoB2 (scripts/art/pob.mjs); art paths from the game's own tables:
//   uniques  UniqueStashLayout -> Words (name) + ItemVisualIdentity (DDS path)
//   bases    BaseItemTypes (name) -> ItemVisualIdentity
//   gems     BaseItemTypes by the metadata id PoB2 keys Gems.lua with, else by name -> ItemVisualIdentity
//   skills   ActiveSkills.Icon_DDSFile; skill and passive icons from the game's 4k set when it has them (64 -> 88 px)
// Writes <cache>/game/{u,b,g}/<slug>.dds and <cache>/game/index.json (name -> game path, misses).
// The dat column layout comes from the community dat-schema (downloaded once, cached as <cache>/game/schema.json).
// Usage: POE2GC_RUNTIME=<runtime> [POE2_GAME=<install dir>] node scripts/art-local/extract-game.mjs
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { FileLoader } from "pathofexile-dat/bundles.js";
import { getHeaderLength, readColumn } from "pathofexile-dat/dat.js";
import {
	bases,
	CACHE,
	gems,
	passiveSlug,
	pobSrc,
	slug,
	uniques,
} from "../art/pob.mjs";
import { readDatFile } from "./node_modules/pathofexile-dat/dist/dat/dat-file.js";

const GAME =
	process.env.POE2_GAME ??
	"C:/Program Files (x86)/Steam/steamapps/common/Path of Exile 2";
const SCHEMA_URL =
	"https://github.com/poe-tool-dev/dat-schema/releases/download/latest/schema.min.json";
const OUT = join(CACHE, "game");
const t0 = Date.now();
mkdirSync(OUT, { recursive: true });

// bundles are read whole and kept for the run (only reads; nothing is written under GAME)
const bundles = new Map();
const loader = await FileLoader.create({
	fetchFile: async (name) => {
		let b = bundles.get(name);
		if (!b) {
			b = await readFile(join(GAME, "Bundles2", name));
			bundles.set(name, b);
		}
		return b;
	},
});

const schemaFile = join(OUT, "schema.json");
if (!existsSync(schemaFile))
	writeFileSync(schemaFile, await (await fetch(SCHEMA_URL)).text());
const schema = JSON.parse(readFileSync(schemaFile, "utf8"));

const POE2 = 2;
async function table(name, cols) {
	const dat = readDatFile(
		".datc64",
		await loader.getFileContents(`Data/Balance/${name}.datc64`),
	);
	const sch = schema.tables
		.filter((s) => s.name === name)
		.find((s) => s.validFor & POE2);
	if (!sch) throw new Error(`no PoE2 schema for ${name}`);
	let offset = 0;
	const headers = [];
	for (const c of sch.columns) {
		const t = c.type;
		const h = {
			name: c.name || "",
			offset,
			type: {
				array: c.array,
				interval: c.interval,
				integer:
					t === "u16"
						? { unsigned: true, size: 2 }
						: t === "u32"
							? { unsigned: true, size: 4 }
							: t === "i16"
								? { unsigned: false, size: 2 }
								: t === "i32" || t === "enumrow"
									? { unsigned: false, size: 4 }
									: undefined,
				decimal: t === "f32" ? { size: 4 } : undefined,
				string: t === "string" ? {} : undefined,
				boolean: t === "bool" ? {} : undefined,
				key:
					t === "row" || t === "foreignrow"
						? { foreign: t === "foreignrow" }
						: undefined,
			},
		};
		headers.push(h);
		offset += getHeaderLength(h, dat);
	}
	const rows = Array.from({ length: dat.rowCount }, () => ({}));
	for (const col of cols) {
		const h = headers.find((x) => x.name === col);
		if (!h) throw new Error(`${name} has no column ${col}`);
		readColumn(h, dat).forEach((v, i) => {
			rows[i][col] = v;
		});
	}
	return rows;
}

const bit = await table("BaseItemTypes", ["Id", "Name", "ItemVisualIdentity"]);
const ivi = await table("ItemVisualIdentity", ["DDSFile"]);
const usl = await table("UniqueStashLayout", [
	"WordsKey",
	"ItemVisualIdentityKey",
	"IsAlternateArt",
	"RenamedVersion",
]);
const words = await table("Words", ["Text"]);
const active = await table("ActiveSkills", [
	"DisplayedName",
	"Icon_DDSFile",
	"IsGem",
]);
const dds = (k) => (k == null ? null : ivi[k]?.DDSFile || null);

// name -> game path, first match wins (regular art before alternate art)
const uniquePath = new Map();
for (const r of [...usl].sort((a, b) => a.IsAlternateArt - b.IsAlternateArt)) {
	const n = words[r.WordsKey]?.Text;
	const p = dds(r.ItemVisualIdentityKey);
	if (n && p && !uniquePath.has(slug(n))) uniquePath.set(slug(n), p);
}
/** Name without diacritics (the game writes "Oisín", PoB2 "Oisin"). */
const plain = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const baseByName = new Map();
const gemById = new Map();
const gemByName = new Map();
for (const b of bit) {
	const p = dds(b.ItemVisualIdentity);
	if (!p) continue;
	if (/^Metadata\/Items\/Gems?\//.test(b.Id)) {
		// BlankGem is the game's placeholder for gems without their own art: the report's fallback reads better
		if (/\/BlankGem\.dds$/i.test(p)) continue;
		gemById.set(b.Id, p);
		if (b.Name && !gemByName.has(plain(b.Name)))
			gemByName.set(plain(b.Name), p);
	} else if (b.Name && !baseByName.has(b.Name)) baseByName.set(b.Name, p);
}

// skill icon by displayed name (gem skills first): the round icon the game shows in the skill bar
const skillIcon = new Map();
for (const a of [...active].sort((x, y) => y.IsGem - x.IsGem))
	if (a.DisplayedName && a.Icon_DDSFile && !skillIcon.has(a.DisplayedName))
		skillIcon.set(a.DisplayedName, a.Icon_DDSFile);

// passive icons: the exact game paths PoB2's tree files name, for every tree version PoB2 ships
const treeRoot = join(pobSrc(), "TreeData");
const passiveIcons = new Set();
for (const v of readdirSync(treeRoot).filter((v) => /^\d+_\d+$/.test(v))) {
	const f = join(treeRoot, v, "tree.json");
	if (!existsSync(f)) continue;
	for (const n of Object.values(
		JSON.parse(readFileSync(f, "utf8")).nodes ?? {},
	))
		if (n?.icon) passiveIcons.add(n.icon);
}

const plan = [
	...uniques().map((u) => ["u", u.name, uniquePath.get(slug(u.name))]),
	...bases().map((b) => ["b", b.name, baseByName.get(b.name)]),
	// skills: the skill icon, else the gem item art; supports: the gem item art. Gem items by PoB2's metadata
	// id, else by name (ids drift between the PoB2 pin and the installed game)
	...gems().map((g) => {
		const item = gemById.get(g.id) ?? gemByName.get(plain(g.name));
		return ["g", g.name, g.support ? item : (skillIcon.get(g.name) ?? item)];
	}),
	...[...passiveIcons].map((i) => ["p", i, i.replace(/\.png$/i, ".dds")]),
];
const index = {
	game: GAME,
	found: {},
	missing: { u: [], b: [], g: [], p: [] },
};
let written = 0;
for (const [dir, name, planned] of plan) {
	if (!planned) {
		index.missing[dir].push(name);
		continue;
	}
	// skill and passive icons: the game's 4k set (64 -> 88 px, 128 -> 176 px) when it has the icon there
	const hi = /\/SkillIcons\//i.test(planned)
		? planned.replace(/\/([^/]+)$/, "/4k/$1")
		: null;
	const hiBytes = hi ? await loader.tryGetFileContents(hi) : null;
	const path = hiBytes ? hi : planned;
	const bytes = hiBytes ?? (await loader.tryGetFileContents(path));
	if (!bytes) {
		index.missing[dir].push(`${name} (${path} not in bundles)`);
		continue;
	}
	mkdirSync(join(OUT, dir), { recursive: true });
	const f = join(
		OUT,
		dir,
		`${dir === "p" ? passiveSlug(name) : slug(name)}.dds`,
	);
	if (!existsSync(f) || !readFileSync(f).equals(Buffer.from(bytes))) {
		writeFileSync(f, bytes);
		written++;
	}
	index.found[`${dir}:${name}`] = path;
}
writeFileSync(join(OUT, "index.json"), JSON.stringify(index, null, 1));
const n = (d) => plan.filter((p) => p[0] === d).length;
console.log(
	JSON.stringify({
		uniques: `${n("u") - index.missing.u.length}/${n("u")}`,
		bases: `${n("b") - index.missing.b.length}/${n("b")}`,
		gems: `${n("g") - index.missing.g.length}/${n("g")}`,
		passiveIcons: `${n("p") - index.missing.p.length}/${n("p")}`,
		written,
		seconds: ((Date.now() - t0) / 1000).toFixed(1),
	}),
);
