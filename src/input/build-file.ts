/** Parser and validator for GGG's in-game `.build` planner file (JSON). Pure: needs no PoB data. */

/** Longest accepted `.build` text, in UTF-8 bytes (the app page uses the same limit). Real files are a few KiB. */
export const MAX_BUILD_FILE_BYTES = 2 * 1024 * 1024;
export const BUILD_FILE_TOO_BIG_MESSAGE = `Invalid .build file: it is larger than ${MAX_BUILD_FILE_BYTES / 1024 / 1024} MiB, too big to be a build file. Use the file the guide site's "download build" button gives you.`;

export function isBuildFileTooBig(text: string): boolean {
	return (
		text.length > MAX_BUILD_FILE_BYTES ||
		new TextEncoder().encode(text).length > MAX_BUILD_FILE_BYTES
	);
}

export type LevelInterval = [min: number, max: number];

export interface BuildFilePassive {
	id: string;
	weaponSet?: 1 | 2 | 3;
}

export interface BuildFileSupport {
	id: string;
	levelInterval?: LevelInterval;
}

export interface BuildFileSkill {
	id: string;
	levelInterval?: LevelInterval;
	supports: BuildFileSupport[];
}

export interface BuildFileItem {
	inventoryId: string;
	slotX: number;
	slotY: number;
	levelInterval?: LevelInterval;
	/** First line of `additional_text`. */
	baseName?: string;
	/** Remaining lines of `additional_text`, without the "N. " prefix. */
	mods: string[];
	uniqueName?: string;
}

export interface ParsedBuildFile {
	name: string;
	author?: string;
	link?: string;
	ascendancy: string;
	passives: BuildFilePassive[];
	skills: BuildFileSkill[];
	items: BuildFileItem[];
}

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj =>
	typeof v === "object" && v !== null && !Array.isArray(v);

function fail(path: string, msg: string): never {
	throw new Error(`Invalid .build file: ${path} ${msg}`);
}

function str(o: Obj, key: string, path: string): string {
	const v = o[key];
	if (typeof v !== "string") fail(`${path}${key}`, "must be a string");
	return v;
}

function optStr(o: Obj, key: string, path: string): string | undefined {
	const v = o[key];
	if (v === undefined) return undefined;
	if (typeof v !== "string") fail(`${path}${key}`, "must be a string");
	return v;
}

function arr(o: Obj, key: string): unknown[] {
	const v = o[key];
	// PoB's own exporter (dkjson) writes an empty list as `{}`.
	if (isObj(v) && Object.keys(v).length === 0) return [];
	if (!Array.isArray(v)) fail(key, "must be an array");
	return v;
}

function num(o: Obj, key: string, path: string): number {
	const v = o[key];
	if (typeof v !== "number" || !Number.isFinite(v))
		fail(`${path}${key}`, "must be a number");
	return v;
}

function interval(o: Obj, path: string): LevelInterval | undefined {
	const v = o.level_interval;
	if (v === undefined) return undefined;
	const p = `${path}level_interval`;
	if (
		!Array.isArray(v) ||
		v.length !== 2 ||
		typeof v[0] !== "number" ||
		typeof v[1] !== "number" ||
		!Number.isFinite(v[0]) ||
		!Number.isFinite(v[1])
	) {
		fail(p, "must be two numbers [min, max]");
	}
	if (v[0] > v[1]) fail(p, "must have min <= max");
	return [v[0], v[1]];
}

function element(v: unknown, path: string): Obj {
	if (!isObj(v)) fail(path, "must be an object");
	return v;
}

function parsePassive(v: unknown, path: string): BuildFilePassive {
	const o = element(v, path);
	const p = `${path}.`;
	const out: BuildFilePassive = { id: str(o, "id", p) };
	// PoB's own exporter writes `weapon_set: 0` on base nodes; the game omits it.
	if (o.weapon_set !== undefined && o.weapon_set !== 0) {
		if (o.weapon_set !== 1 && o.weapon_set !== 2 && o.weapon_set !== 3)
			fail(`${p}weapon_set`, "must be 1, 2 or 3 (0 or absent for a base node)");
		out.weaponSet = o.weapon_set;
	}
	return out;
}

function parseSupport(v: unknown, path: string): BuildFileSupport {
	if (typeof v === "string") return { id: v };
	const o = element(v, path);
	const p = `${path}.`;
	const out: BuildFileSupport = { id: str(o, "id", p) };
	const li = interval(o, p);
	if (li) out.levelInterval = li;
	return out;
}

function parseSkill(v: unknown, path: string): BuildFileSkill {
	const o = element(v, path);
	const p = `${path}.`;
	const out: BuildFileSkill = { id: str(o, "id", p), supports: [] };
	const li = interval(o, p);
	if (li) out.levelInterval = li;
	const sup = o.support_skills;
	if (sup !== undefined) {
		if (!Array.isArray(sup)) fail(`${p}support_skills`, "must be an array");
		out.supports = sup.map((s, i) =>
			parseSupport(s, `${p}support_skills[${i}]`),
		);
	}
	return out;
}

function parseItem(v: unknown, path: string): BuildFileItem {
	const o = element(v, path);
	const p = `${path}.`;
	const out: BuildFileItem = {
		inventoryId: str(o, "inventory_id", p),
		slotX: num(o, "slot_x", p),
		// PoB's own exporter writes no `slot_y`; read as 0.
		slotY: o.slot_y === undefined ? 0 : num(o, "slot_y", p),
		mods: [],
	};
	const li = interval(o, p);
	if (li) out.levelInterval = li;
	const text = optStr(o, "additional_text", p);
	if (text !== undefined) {
		const lines = text
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter((l) => l !== "");
		if (lines.length > 0) out.baseName = lines[0];
		out.mods = lines.slice(1).map((l) => l.replace(/^\d+\.\s+/, ""));
	}
	const unique = optStr(o, "unique_name", p);
	if (unique !== undefined) out.uniqueName = unique;
	return out;
}

export function parseBuildFile(text: string): ParsedBuildFile {
	if (isBuildFileTooBig(text)) throw new Error(BUILD_FILE_TOO_BIG_MESSAGE);
	let json: unknown;
	try {
		json = JSON.parse(text.replace(/^\uFEFF/, ""));
	} catch (e) {
		throw new Error(
			`Invalid .build file: not valid JSON (${(e as Error).message})`,
		);
	}
	if (!isObj(json)) fail("$", "must be a JSON object");
	const out: ParsedBuildFile = {
		name: str(json, "name", ""),
		ascendancy: str(json, "ascendancy", ""),
		passives: arr(json, "passives").map((v, i) =>
			parsePassive(v, `passives[${i}]`),
		),
		skills: arr(json, "skills").map((v, i) => parseSkill(v, `skills[${i}]`)),
		items: arr(json, "inventory_slots").map((v, i) =>
			parseItem(v, `inventory_slots[${i}]`),
		),
	};
	const author = optStr(json, "author", "");
	if (author !== undefined) out.author = author;
	const link = optStr(json, "link", "");
	if (link !== undefined) out.link = link;
	return out;
}

/** "Mercenary3" -> "Mercenary" (drops the trailing variant digits). */
export function ascendancyClass(ascendancy: string): string {
	return ascendancy.replace(/\d+$/, "");
}
