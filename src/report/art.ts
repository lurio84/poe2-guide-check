/**
 * R-11-html art: game art for report.html, read from the shipped `assets/art/` folder (built by
 * scripts/art/build.mjs) and inlined as data: URIs. No network. Lookups use exact manifest keys only;
 * file names always come from the manifest, never from report text. A missing folder, manifest or file
 * is not an error: the page falls back to the game-styled CSS treatments.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type ArtManifest = {
	format: number;
	frames: Record<string, string>;
	/** gem name -> [attribute, support 0/1, file or null] */
	gems: Record<string, [string, number, string | null]>;
	/** unique name -> file */
	uniques: Record<string, string>;
	/** base type -> [item type, hands 0/1/2, file or null] */
	bases: Record<string, [string, number, string | null]>;
	/** tree versions, newest first */
	trees: string[];
	/** node id -> [name, kind, file or null, space-separated versions][] */
	passives: Record<string, [string, string, string | null, string][]>;
};

export type ReportArt = {
	manifest: ArtManifest;
	/** bytes of a manifest file (path relative to the art folder), or null when it is missing */
	read(file: string): Uint8Array | null;
};

const EMPTY: ArtManifest = {
	format: 1,
	frames: {},
	gems: {},
	uniques: {},
	bases: {},
	trees: [],
	passives: {},
};

/** An art source with no files: every lookup misses, the page uses its fallbacks. */
export const NO_ART: ReportArt = { manifest: EMPTY, read: () => null };

const has = (o: object, k: string) => Object.hasOwn(o, k);
export const lookup = <T>(o: Record<string, T>, k: string): T | undefined =>
	has(o, k) ? o[k] : undefined;

/**
 * The art folder: `assets/art` in the package root, found by walking up from this module (repo:
 * src/report/ -> ../../; bundled .zip/.mcpb: dist/ -> ../). POE2GC_ART overrides it.
 */
export function artDir(): string | null {
	if (process.env.POE2GC_ART) return process.env.POE2GC_ART;
	let dir = dirname(fileURLToPath(import.meta.url));
	for (let i = 0; i < 4; i++) {
		const cand = join(dir, "assets", "art");
		if (existsSync(join(cand, "manifest.json"))) return cand;
		dir = resolve(dir, "..");
	}
	return null;
}

/** A parsed manifest.json as the report reads it; null when it is not a format-1 manifest. */
export function parseArtManifest(m: unknown): ArtManifest | null {
	if ((m as { format?: unknown } | null)?.format !== 1) return null;
	return { ...EMPTY, ...(m as Partial<ArtManifest>) };
}

/** Loads the art folder; NO_ART when it is absent or its manifest is unreadable. */
export function loadArt(dir: string | null = artDir()): ReportArt {
	if (!dir) return NO_ART;
	let manifest: ArtManifest | null;
	try {
		manifest = parseArtManifest(
			JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")),
		);
	} catch {
		return NO_ART;
	}
	if (!manifest) return NO_ART;
	const root = resolve(dir);
	return {
		manifest,
		read(file) {
			const p = resolve(root, file);
			if (!p.startsWith(root) || !/\.(webp|png)$/i.test(p)) return null;
			try {
				return readFileSync(p);
			} catch {
				return null;
			}
		},
	};
}

let cached: ReportArt | undefined;
/** The shipped art, loaded once per process. */
export function defaultArt(): ReportArt {
	cached ??= loadArt();
	return cached;
}
