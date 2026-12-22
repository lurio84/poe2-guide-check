/**
 * R-11-html art layer (spec/R-11.md, "R-11-html art"): picks the art one report needs from the shipped
 * manifest and returns the block appended before `</body>`: one `<style>` (skin + one class per image, each
 * image embedded once as a data: URI), one JSON icon map and the decorator script. The decorator only wraps or
 * adds elements around the report's own text, so every Markdown fact stays as rendered by html.ts.
 */
import { lookup, type ReportArt } from "./art.ts";
import { ART_JS } from "./html-art-script.ts";
import { ART_CSS } from "./html-art-style.ts";
import { TWO_HANDED_BASES } from "./two-handed.ts";

/** The parts of a report row the art layer reads (same objects as the embedded #poe2gc-data rows). */
export type ArtRow = {
	key: string;
	name: string;
	category: string;
	detail: { guide?: readonly string[]; user?: readonly string[] };
	items: {
		guide: readonly ArtSide[];
		user: readonly ArtSide[];
	} | null;
};
type ArtSide = {
	slot: string;
	item: { rarity: string; name: string; base: string } | null;
};

/** Key of an item in the icon map; the page script builds the same string. */
export const itemKey = (it: { rarity: string; name: string; base: string }) =>
	`${it.rarity}|${it.name}|${it.base}`;

const SLOTS = [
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
];
const RARITY_FRAMES = ["unique", "rare", "magic", "white", "gem"];
const PASSIVE_KINDS = ["normal", "notable", "keystone", "socket"];
const NOISE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .55 0 0 0 0 .47 0 0 0 0 .36 0 0 0 .075 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;

const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

/** Stored pixel size of a webp (VP8, VP8L, VP8X) or png image, null when the header is not one of those. The
 * page caps each image at this size on a 1x screen, so no game art is drawn above its stored resolution. */
export function imageSize(b: Uint8Array): [number, number] | null {
	const ascii = (at: number, n: number) =>
		String.fromCharCode(...b.subarray(at, at + n));
	const u16 = (at: number) => (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
	const u24 = (at: number) => u16(at) | ((b[at + 2] ?? 0) << 16);
	if (b.length >= 24 && ascii(1, 3) === "PNG" && ascii(12, 4) === "IHDR") {
		const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
		return [v.getUint32(16), v.getUint32(20)];
	}
	if (b.length < 30 || ascii(0, 4) !== "RIFF" || ascii(8, 4) !== "WEBP")
		return null;
	const chunk = ascii(12, 4);
	if (chunk === "VP8X") return [u24(24) + 1, u24(27) + 1];
	if (chunk === "VP8 ") return [u16(26) & 0x3fff, u16(28) & 0x3fff];
	if (chunk === "VP8L" && b[20] === 0x2f) {
		const bits =
			(b[21] ?? 0) |
			((b[22] ?? 0) << 8) |
			((b[23] ?? 0) << 16) |
			((b[24] ?? 0) << 24);
		return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
	}
	return null;
}
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A passive's display name without its "(near <notable>)" location and "(weapon set N)" or "(guide's weapon set N)", for lookups in the tree data. */
function plainNodeName(name: string): string {
	return name
		.replace(/\s+\((?:guide's )?weapon set [123]\)$/, "")
		.replace(/\s+\(near [^()]+\)$/, "");
}

function mdSection(md: string, h: string): string[] {
	const lines = md.split("\n");
	const at = lines.indexOf(`## ${h}`);
	if (at < 0) return [];
	const end = lines.findIndex((l, k) => k > at && l.startsWith("## "));
	return lines.slice(at + 1, end < 0 ? undefined : end);
}
const firstCells = (lines: string[]) =>
	lines
		.filter((l) => l.startsWith("|") && !/^\|[\s:|-]+\|?$/.test(l))
		.map((l) => l.split("|")[1]?.replace(/[*`]/g, "").trim() ?? "");

const GEM_FREE = new Set([
	"item",
	"jewel",
	"anoint",
	"tree",
	"ascendancy",
	"attribute",
	"passive-choice",
	"config",
]);

type ArtInput = {
	md: string;
	mainSkill: { guide: string; user: string };
	treeVersion: string;
	rows: readonly ArtRow[];
};

/** Base type of an item: its own base, else the name when it is a base, else the longest base in the name. */
function baseOf(
	art: ReportArt,
	it: { name: string; base: string },
	sorted: () => string[],
): string | null {
	const { bases } = art.manifest;
	if (it.base && lookup(bases, it.base)) return it.base;
	if (lookup(bases, it.name)) return it.name;
	return (
		sorted().find((b) =>
			new RegExp(`(?:^|\\s)${escRe(b)}(?:\\s|$)`).test(it.name),
		) ?? null
	);
}

/** Two-handed weapon by its base type (own base, the name itself, or a base inside a magic item's name).
 * From the baked PoB2 list, so it holds with or without the art folder. */
let twoHandedByLength: string[] | null = null;
function isTwoHanded(it: { name: string; base: string }): boolean {
	if (TWO_HANDED_BASES.has(it.base) || TWO_HANDED_BASES.has(it.name))
		return true;
	if (it.base) return false;
	twoHandedByLength ??= [...TWO_HANDED_BASES].sort(
		(a, b) => b.length - a.length,
	);
	return twoHandedByLength.some((b) =>
		new RegExp(`(?:^|\\s)${escRe(b)}(?:\\s|$)`).test(it.name),
	);
}

export function renderArtLayer(input: ArtInput, art: ReportArt): string {
	const m = art.manifest;
	const css: string[] = [];
	const images = new Map<string, string>(); // file -> class
	const dataUri = (file: string, b: Uint8Array) =>
		`url(data:${file.endsWith(".png") ? "image/png" : "image/webp"};base64,${b64(b)})`;
	const uri = (file: string): string | null => {
		const b = art.read(file);
		return b ? dataUri(file, b) : null;
	};
	/** one CSS class per image file, the data: URI written once */
	const cls = (prefix: string, file: string | null | undefined) => {
		if (!file) return null;
		const known = images.get(file);
		if (known) return known;
		const b = art.read(file);
		if (!b) return null;
		const c = `${prefix}-${images.size}`;
		images.set(file, c);
		css.push(`.${c}{background-image:${dataUri(file, b)}}`);
		// its stored size, so the page never draws it larger on a 1x screen (html-art-style.ts)
		const wh = imageSize(b);
		if (wh) css.push(`.${c}{--nw:${wh[0]}px;--nh:${wh[1]}px}`);
		return c;
	};

	// ---------- shared frames (only those present; CSS defaults to none)
	const frame = (id: string) => {
		const f = lookup(m.frames, id);
		return f ? uri(f) : null;
	};
	const frameWidth = (id: string) => {
		const f = lookup(m.frames, id);
		const b = f ? art.read(f) : null;
		return b ? (imageSize(b)?.[0] ?? null) : null;
	};
	const vars: string[] = [
		`--noise:url(data:image/svg+xml;base64,${b64(Buffer.from(NOISE_SVG))})`,
	];
	const frames: Record<string, 1> = {};
	for (const r of RARITY_FRAMES) {
		const sep = frame(`sep-${r}`);
		if (sep) vars.push(`--sep-${r}:${sep}`);
		const parts = ["left", "right", "middle"].map((p) => frame(`hf-${r}-${p}`));
		if (parts.every(Boolean)) {
			frames[r] = 1;
			if (r === "white") frames.normal = 1;
			css.push(
				`.hf-${r}${r === "white" ? ",.hf-normal,.hf-none" : ""}{background-image:${parts.join(",")}}`,
			);
		}
	}
	for (const k of PASSIVE_KINDS) {
		const parts = ["left", "right", "middle"].map((p) =>
			frame(`hf-pas-${k}-${p}`),
		);
		if (parts.every(Boolean))
			css.push(`.hf-pas-${k}{background-image:${parts.join(",")}}`);
		const pf = frame(`pf-${k}`);
		if (pf) vars.push(`--pf-${k}:${pf}`);
		const pw = frameWidth(`pf-${k}`);
		if (pf && pw) vars.push(`--pf-${k}-w:${pw}px`);
	}
	const slots: Record<string, string> = {};
	for (const s of SLOTS) {
		const g = frame(`slot-${s}`);
		if (!g) continue;
		slots[s] = `sl-${s}`;
		css.push(`.sl-${s}{--m:${g}}`);
	}
	const gemBg = frame("gem-bg");
	if (gemBg) vars.push(`--gem-bg:${gemBg}`);
	const gemBgW = frameWidth("gem-bg");
	if (gemBg && gemBgW) vars.push(`--gem-bg-w:${gemBgW}px`);
	css.unshift(`:root{${vars.join(";")}}`);

	// ---------- gems named in gem rows, the main skill and the Spirit table
	const gemText = [
		input.mainSkill.guide,
		input.mainSkill.user,
		...firstCells(mdSection(input.md, "Spirit")),
	];
	for (const r of input.rows) {
		const c = r.category.toLowerCase();
		if (GEM_FREE.has(c) || c.startsWith("weapon-set-node")) continue;
		gemText.push(JSON.stringify(r));
	}
	const text = gemText.join("\n");
	const gems: Record<string, { a: string; s: boolean; c: string | null }> = {};
	for (const [name, g] of Object.entries(m.gems)) {
		if (!text.includes(name)) continue;
		if (!new RegExp(`(?<![\\w'])${escRe(name)}(?![\\w'])`).test(text)) continue;
		gems[name] = { a: g[0], s: g[1] === 1, c: cls("gi", g[2]) };
	}
	// "Overabundance" inside "Overabundance II" is not a mention of its own
	for (const name of Object.keys(gems)) {
		const longer = Object.keys(gems).some(
			(o) => o !== name && o.includes(name),
		);
		if (
			longer &&
			!new RegExp(`(?<![\\w'])${escRe(name)}(?![\\w' ]|\\s+I)`).test(text)
		)
			delete gems[name];
	}

	// ---------- items: unique art, else base-type art; two-handed from the baked base list (not the art)
	let sortedBases: string[] | null = null;
	const sorted = () => {
		sortedBases ??= Object.keys(m.bases).sort((a, b) => b.length - a.length);
		return sortedBases;
	};
	const items: Record<string, string> = {};
	const hands: Record<string, number> = {};
	for (const r of input.rows)
		for (const side of [r.items?.guide ?? [], r.items?.user ?? []])
			for (const s of side) {
				const it = s.item;
				if (!it) continue;
				const key = itemKey(it);
				if (Object.hasOwn(items, key) || Object.hasOwn(hands, key)) continue;
				if (isTwoHanded(it)) hands[key] = 2;
				const base = baseOf(art, it, sorted);
				const b = base ? lookup(m.bases, base) : undefined;
				const u =
					it.rarity === "UNIQUE" ? lookup(m.uniques, it.name) : undefined;
				const c = cls("ii", u ?? b?.[2]);
				if (c) items[key] = c;
			}

	// ---------- an empty Weapon 2 slot next to a two-handed Weapon 1 (same swap set) holds nothing: no placeholder
	const no2h: Record<string, 1> = {};
	input.rows.forEach((r, i) => {
		for (const side of ["guide", "user"] as const) {
			const slots = r.items?.[side] ?? [];
			slots.forEach((s, k) => {
				if (s.item || !/weapon 2/i.test(s.slot)) return;
				const swap = /swap/i.test(s.slot);
				const main = slots.find(
					(x) =>
						x.item && /weapon 1/i.test(x.slot) && /swap/i.test(x.slot) === swap,
				);
				if (main?.item && hands[itemKey(main.item)] === 2)
					no2h[`${i}|${side}|${k}`] = 1;
			});
		}
	});

	// ---------- passives: tree version where most `node:` rows resolve to the same name, then declared, newest
	const nodeRows = input.rows
		.map(
			(r) => [/^node:(\d+)$/.exec(r.key)?.[1], plainNodeName(r.name)] as const,
		)
		.filter((x): x is readonly [string, string] => Boolean(x[0]));
	const entryIn = (id: string, v: string) =>
		lookup(m.passives, id)?.find((e) => e[3].split(" ").includes(v));
	const score = (v: string) =>
		nodeRows.filter(([id, nm]) => entryIn(id, v)?.[0] === nm).length;
	const order = [...m.trees].sort(
		(a, b) =>
			score(b) - score(a) ||
			(b === input.treeVersion ? 1 : 0) - (a === input.treeVersion ? 1 : 0),
	);
	const tree: Record<string, { c: string | null; k: string; n: string }> = {};
	const addNode = (id: string) => {
		if (Object.hasOwn(tree, id)) return;
		const v = order.find((x) => entryIn(id, x));
		const e = v && entryIn(id, v);
		if (!e) return;
		tree[id] = { c: cls("pn", e[2]), k: e[1], n: e[0] };
	};
	let byName: Map<string, string> | null = null;
	const idByName = (nm: string): string | undefined => {
		if (!byName) {
			byName = new Map();
			const rank = (e: [string, string, string | null, string]) =>
				(e[1] === "notable" || e[1] === "keystone" ? 2 : 0) +
				order.length -
				Math.min(...e[3].split(" ").map((v) => order.indexOf(v)));
			const best = new Map<string, number>();
			for (const [id, list] of Object.entries(m.passives))
				for (const e of list) {
					const r = rank(e);
					if ((best.get(e[0]) ?? -1) < r) {
						best.set(e[0], r);
						byName.set(e[0], id);
					}
				}
		}
		return byName.get(nm);
	};
	const names = new Set(firstCells(mdSection(input.md, "Tree")));
	for (const r of input.rows) {
		const nm = /^node:(\d+)$/.exec(r.key);
		if (nm?.[1]) addNode(nm[1]);
		for (const x of [...(r.detail.guide ?? []), ...(r.detail.user ?? [])])
			names.add(x.replace(/\s*\(\d+ nodes?\)\s*$/, "").trim());
	}
	const treeNames: Record<string, string> = {};
	for (const nm of names) {
		const id = idByName(plainNodeName(nm));
		if (!id) continue;
		addNode(id);
		if (Object.hasOwn(tree, id)) treeNames[nm] = id;
	}
	const foldTree =
		Object.values(tree).find((t) => t.k === "notable" && t.c)?.c ?? null;

	const map = {
		gems,
		items,
		hands,
		no2h,
		tree,
		treeNames,
		foldTree,
		slots,
		frames,
	};
	const json = JSON.stringify(map)
		.replace(/</g, "\\u003c")
		.replaceAll(String.fromCharCode(0x2028), "\\u2028")
		.replaceAll(String.fromCharCode(0x2029), "\\u2029");
	return `<style>${ART_CSS}\n${css.join("\n")}</style>
<script type="application/json" id="poe2gc-icons">${json}</script>
<script>${ART_JS}</script>
`;
}
