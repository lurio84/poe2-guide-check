// Dev-only: builds assets/art (webp files + manifest.json). One source per kind of image:
//   items, gems, passive icons   the local game extract (scripts/art-local/extract-game.mjs): unique and
//                                base-type inventory art, skill icons (skills) and gem art (supports), the
//                                passive icons tree.json names, read from the game's own bundles
//   frames                       PoB2 runtime UI images the game extract does not cover: item/passive header
//                                frames, separators, slot glyphs, skill icon frame and gem backdrop from
//                                Assets/, and the passive node frames (BC7) from the newest TreeData sheet
// PoB2 also supplies the names (uniques, base types, gems, tree nodes) the art is looked up by.
// Usage: POE2GC_RUNTIME=<runtime dir> node scripts/art/build.mjs   (needs python with Pillow, see README.md)
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import {
	bases,
	CACHE,
	gems,
	passiveSlug,
	pobSrc,
	slug,
	uniques,
} from "./pob.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const OUT = join(ROOT, "assets", "art");
const STAGE = join(CACHE, "stage");
const src = pobSrc();
const pins = JSON.parse(readFileSync(join(ROOT, "pins.json"), "utf8"));
mkdirSync(STAGE, { recursive: true });

/** Conversion jobs for convert.py: { src, dst (relative to assets/art), max?, lossless?, crop?, width? }. */
const jobs = [];
const job = (j) => {
	jobs.push(j);
	return j.dst;
};
const stagePng = (name, bytes) => {
	const p = join(STAGE, name);
	mkdirSync(dirname(p), { recursive: true });
	if (!existsSync(p) || !readFileSync(p).equals(bytes)) writeFileSync(p, bytes);
	return p;
};

// ------------------------------------------------------------------ UI frames from Assets/ and the tree sheets
const ASSETS = join(src, "Assets");
const frames = {};
for (const r of ["unique", "rare", "magic", "white", "gem"]) {
	for (const part of ["left", "middle", "right"])
		frames[`hf-${r}-${part}`] = job({
			src: join(ASSETS, `itemsheader${r}${part}.png`),
			dst: `ui/itemsheader${r}${part}.webp`,
			lossless: true,
		});
	frames[`sep-${r}`] = job({
		src: join(ASSETS, `itemsseparator${r}.png`),
		dst: `ui/itemsseparator${r}.webp`,
		lossless: true,
	});
}
for (const [k, p] of Object.entries({
	normal: "normal",
	notable: "notable",
	keystone: "keystone",
	socket: "jewel",
}))
	for (const part of ["left", "middle", "right"])
		frames[`hf-pas-${k}-${part}`] = job({
			src: join(ASSETS, `${p}passiveheader${part}.png`),
			dst: `ui/${p}passiveheader${part}.webp`,
			lossless: true,
		});
for (const s of [
	"amulet",
	"belt",
	"body_armour",
	"boots",
	"bow",
	"gloves",
	"helmet",
	"quiver",
	"ring_left",
	"ring_right",
	"shield",
	"weapon",
	"weapon_2",
])
	frames[`slot-${s}`] = job({
		src: join(ASSETS, `icon_${s}.png`),
		dst: `ui/icon_${s}.webp`,
		lossless: true,
	});
frames["slot-frame"] = job({
	src: join(ASSETS, "skillpanelskilliconframe.png"),
	dst: "ui/skillpanelskilliconframe.webp",
	lossless: true,
});
frames["gem-bg"] = job({
	src: join(ASSETS, "gemhoverimageempty.png"),
	dst: "ui/gembg.webp",
	width: 420,
});

// passive frames: BC7 texture arrays in the newest tree; one layer (mip 0) per frame, written as a single-layer DDS
const PFRAMES = {
	normal: ["PSSkillFrameActive", 96],
	notable: ["NotableFrameAllocated", 128],
	keystone: ["KeystoneFrameAllocated", 160],
	socket: ["JewelFrameAllocated", 96],
};
const TREE_ROOT = join(src, "TreeData");
const VERSIONS = readdirSync(TREE_ROOT)
	.filter((v) => /^\d+_\d+$/.test(v))
	.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
{
	const T = join(TREE_ROOT, VERSIONS[0]);
	const tree = JSON.parse(readFileSync(join(T, "tree.json"), "utf8"));
	const blk = (w, h) => Math.ceil(w / 4) * Math.ceil(h / 4) * 16;
	for (const [kind, [name, max]] of Object.entries(PFRAMES)) {
		const file = Object.keys(tree.ddsCoords).find(
			(f) => tree.ddsCoords[f][name],
		);
		if (!file) throw new Error(`no ${name} in ${VERSIONS[0]}`);
		const b = zlib.zstdDecompressSync(readFileSync(join(T, file)));
		const h = b.readUInt32LE(12);
		const w = b.readUInt32LE(16);
		const mips = b.readUInt32LE(28);
		let layer = 0;
		for (
			let i = 0, ww = w, hh = h;
			i < mips;
			i++, ww = Math.max(1, ww >> 1), hh = Math.max(1, hh >> 1)
		)
			layer += blk(ww, hh);
		const [x, y, cw, ch, idx] = tree.ddsCoords[file][name];
		const o = 148 + (idx - 1) * layer;
		const hdr = Buffer.from(b.subarray(0, 148));
		hdr.writeUInt32LE(1, 28);
		hdr.writeUInt32LE(1, 140);
		hdr.writeUInt32LE(blk(w, h), 20);
		const dds = stagePng(
			`frames/${name}.dds`,
			Buffer.concat([hdr, b.subarray(o, o + blk(w, h))]),
		);
		frames[`pf-${kind}`] = job({
			src: dds,
			dst: `frames/${name}.webp`,
			crop: [x, y, cw, ch],
			max,
		});
	}
}

// ------------------------------------------------------------------ game art (scripts/art-local/extract-game.mjs)
// Every item, gem and passive image comes from the local game extract; nothing else is used for them.
const GAME = join(CACHE, "game");
if (!existsSync(join(GAME, "index.json")))
	throw new Error(
		`no game extract in ${GAME}: run scripts/art-local/extract-game.mjs first`,
	);
const gameArt = (dir, key) => {
	const p = join(GAME, dir, `${key}.dds`);
	return existsSync(p) ? p : null;
};
const gameJob = (dir, key, dst, size) => {
	const t = gameArt(dir, key);
	return t ? job({ src: t, dst, ...size }) : null;
};
// Stored sizes = min(game native, largest display size x 2 for HiDPI), never upscaled. Measured 2026-12-07 at
// 1920x1080 with the report's 1.16 zoom (>= 1800 px):
// - items: the largest box is the top-3 card art (.iside-art .ia, 150x118 CSS = 174x137 px) -> 348x274 px
//   contain-box; the game art is ~106 px per inventory cell (212 px for 2 cells), so only tall items shrink.
// - gems / skill icons: stored at native size (skill icons 88 px from the game's 4k set, gem art 108 px); the
//   report draws them at most at that size on a 1x screen (calc(px / var(--z)) caps in html-art-style.ts).
// - passives: at most 160 px; native is 88 or 176 px from the game's 4k set (64 / 128 where it has none).
const ITEM_SIZE = { fit: [348, 274], quality: 82 };
const GEM_SIZE = { quality: 85 };
const ICON_SIZE = { max: 160, quality: 85 };

// gems: the skill icon for skills, the gem item art for supports, at native size
const gemOut = {};
for (const g of gems(src))
	gemOut[g.name] = [
		g.attr,
		g.support ? 1 : 0,
		gameJob("g", slug(g.name), `gems/${slug(g.name)}.webp`, GEM_SIZE),
	];

// items: inventory art
const uniqueOut = {};
for (const u of uniques(src)) {
	const f = gameJob(
		"u",
		slug(u.name),
		`items/u-${slug(u.name)}.webp`,
		ITEM_SIZE,
	);
	if (f) uniqueOut[u.name] = f;
}
const baseOut = {};
for (const b of bases(src))
	baseOut[b.name] = [
		b.type,
		b.h,
		gameJob("b", slug(b.name), `items/b-${slug(b.name)}.webp`, ITEM_SIZE),
	];

// passives: every node of every tree version PoB2 ships; icons by the game path tree.json names, native up to 160 px
const nodeKind = (n) =>
	n.isKeystone
		? "keystone"
		: n.isNotable
			? "notable"
			: n.isJewelSocket
				? "socket"
				: "normal";
const iconFile = new Map(); // icon path -> dst | null
const iconOf = (icon) => {
	if (!iconFile.has(icon)) {
		const k = passiveSlug(icon);
		iconFile.set(icon, gameJob("p", k, `passives/${k}.webp`, ICON_SIZE));
	}
	return iconFile.get(icon);
};
const passives = {};
for (const v of VERSIONS) {
	const tree = JSON.parse(
		readFileSync(join(TREE_ROOT, v, "tree.json"), "utf8"),
	);
	for (const [id, n] of Object.entries(tree.nodes ?? {})) {
		if (!n?.name) continue;
		const entry = [n.name, nodeKind(n), n.icon ? iconOf(n.icon) : null];
		passives[id] ??= [];
		const list = passives[id];
		const same = list.find(
			(e) => e[0] === entry[0] && e[1] === entry[1] && e[2] === entry[2],
		);
		if (same) same[3] += ` ${v}`;
		else list.push([...entry, v]);
	}
}

// ------------------------------------------------------------------ two-handed base list baked into src
// The report hides the empty off-hand next to a two-handed weapon; that must not depend on the art folder.
// Bows are left out: their off-hand slot holds the quiver, so an empty one is a real gap.
const TWO_HANDED_TS = join(ROOT, "src", "report", "two-handed.ts");
writeFileSync(
	TWO_HANDED_TS,
	`// Generated by scripts/art/build.mjs from PoB2 ${pins.pob2.commit} Data/Bases (two-handed weapon tags, bows excluded: their off-hand is the quiver). Do not edit.
export const TWO_HANDED_BASES: ReadonlySet<string> = new Set(${JSON.stringify(
		[
			...new Set(
				bases(src)
					.filter((b) => b.h === 2 && b.type !== "Bow")
					.map((b) => b.name),
			),
		].sort(),
	)});
`,
);

// ------------------------------------------------------------------ convert, prune, manifest
const dedup = [...new Map(jobs.map((j) => [j.dst, j])).values()];
writeFileSync(join(STAGE, "jobs.json"), JSON.stringify(dedup));
const res = JSON.parse(
	execFileSync(
		process.env.PYTHON ?? "python",
		["-I", join(HERE, "convert.py"), join(STAGE, "jobs.json"), OUT],
		{
			encoding: "utf8",
			maxBuffer: 64 << 20,
			stdio: ["ignore", "pipe", "inherit"],
		},
	),
);
const ok = new Set(res.ok);
for (const f of res.failed) console.warn("conversion failed:", f);
const keep = (f) => (f && ok.has(f) ? f : null);
for (const k of Object.keys(frames))
	if (!keep(frames[k])) throw new Error(`frame ${k} failed to convert`);
for (const g of Object.values(gemOut)) g[2] = keep(g[2]);
for (const [k, f] of Object.entries(uniqueOut))
	if (!keep(f)) delete uniqueOut[k];
for (const b of Object.values(baseOut)) b[2] = keep(b[2]);
for (const list of Object.values(passives))
	for (const e of list) e[2] = keep(e[2]);

// prune files no job produced (e.g. renamed sources)
const walk = (d) =>
	readdirSync(d).flatMap((f) =>
		statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)],
	);
for (const f of walk(OUT)) {
	const rel = relative(OUT, f).replaceAll("\\", "/");
	if (rel !== "manifest.json" && !ok.has(rel)) rmSync(f);
}

const manifest = {
	format: 1,
	note: "Item, gem and passive art (c) Grinding Gear Games, used in a free non-commercial tool. Built by scripts/art/build.mjs.",
	pob2: pins.pob2.commit,
	frames,
	gems: gemOut,
	uniques: uniqueOut,
	bases: baseOut,
	trees: VERSIONS,
	passives,
};
writeFileSync(join(OUT, "manifest.json"), `${JSON.stringify(manifest)}\n`);
// the repo lints every JSON file: leave the manifest in biome's own format
execFileSync(
	process.execPath,
	[
		join(ROOT, "node_modules", "@biomejs", "biome", "bin", "biome"),
		"format",
		"--write",
		join(OUT, "manifest.json"),
		TWO_HANDED_TS,
	],
	{ cwd: ROOT, stdio: "ignore" },
);

const count = (o, f) => Object.values(o).filter(f).length;
const size = walk(OUT).reduce((s, f) => s + statSync(f).size, 0);
console.log(
	JSON.stringify(
		{
			uniques: `${Object.keys(uniqueOut).length}/${uniques(src).length}`,
			bases: `${count(baseOut, (b) => b[2])}/${Object.keys(baseOut).length}`,
			gems: `${count(gemOut, (g) => g[2])}/${Object.keys(gemOut).length} (supports ${count(gemOut, (g) => g[2] && g[1])}/${count(gemOut, (g) => g[1])})`,
			passiveIcons: `${[...iconFile.values()].filter(Boolean).length}/${iconFile.size}`,
			passiveNodesWithIcon: count(passives, (l) => l.some((e) => e[2])),
			passiveNodes: Object.keys(passives).length,
			files: walk(OUT).length,
			bytes: size,
			mb: (size / 1048576).toFixed(2),
		},
		null,
		1,
	),
);
