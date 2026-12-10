// Game art for the browser report (R-11-html art): the same manifest and files as the desktop
// report, served next to the page under art/. Only the files one report needs are fetched; the
// report renders with the shared renderer (src/report/html-art.ts) and a reader backed by those
// bytes. Any failure falls back per image, or to NO_ART when the manifest itself is unusable.
import {
	type ArtManifest,
	NO_ART,
	type ReportArt,
} from "../../src/report/art.ts";

/** How the art went for one report; the page keeps its "icons omitted" note unless it is "full". */
export type ArtUse = "full" | "partial" | "none";

/** A manifest file name the page may fetch: a plain relative path to a .webp/.png, no "..", no scheme. */
export function isArtFile(file: string): boolean {
	return (
		/^[A-Za-z0-9_-][A-Za-z0-9_./-]*\.(webp|png)$/i.test(file) &&
		!file.split("/").some((seg) => seg === "" || seg === "." || seg === "..")
	);
}

/** URL path of a manifest file under the art folder, each segment encoded. */
export function artPath(file: string): string {
	return `art/${file.split("/").map(encodeURIComponent).join("/")}`;
}

/**
 * The art files one report reads: `render` runs once with an art source that records every read and
 * returns nothing. Every read in html-art.ts is unconditional on earlier reads (frames, gems, items and
 * passives are looked up from the report text and the manifest only), so this is the same set a render
 * with the real files reads. File names come from the manifest; unsafe names are dropped.
 */
export function artFilesUsed(
	manifest: ArtManifest,
	render: (art: ReportArt) => unknown,
): string[] {
	const seen = new Set<string>();
	render({
		manifest,
		read(file) {
			seen.add(file);
			return null;
		},
	});
	return [...seen].filter(isArtFile).sort();
}

/** An art source over fetched bytes: a file that was not fetched reads as missing (the page's fallback). */
export function artFromBytes(
	manifest: ArtManifest,
	bytes: ReadonlyMap<string, Uint8Array>,
): ReportArt {
	return { manifest, read: (file) => bytes.get(file) ?? null };
}

/**
 * Fetches `files` (at most `concurrency` at a time) and returns the art source for the report. A file
 * whose fetch throws is left out (its slot keeps the fallback). `use` is "full" when every file arrived,
 * "partial" when some did, "none" when files were needed and none arrived.
 */
export async function fetchReportArt(
	manifest: ArtManifest,
	files: readonly string[],
	fetchFile: (file: string) => Promise<Uint8Array>,
	opts: {
		concurrency?: number;
		onFile?: (done: number, total: number) => void;
		isCancelled?: () => boolean;
	} = {},
): Promise<{ art: ReportArt; use: ArtUse; failed: number; bytes: number }> {
	const got = new Map<string, Uint8Array>();
	let next = 0;
	let done = 0;
	let bytes = 0;
	const worker = async () => {
		while (next < files.length && !opts.isCancelled?.()) {
			const file = files[next++] as string;
			try {
				const b = await fetchFile(file);
				got.set(file, b);
				bytes += b.byteLength;
			} catch {
				// this image falls back to its placeholder
			}
			done += 1;
			opts.onFile?.(done, files.length);
		}
	};
	const n = Math.max(1, Math.min(opts.concurrency ?? 6, files.length));
	await Promise.all(Array.from({ length: n }, worker));
	const failed = files.length - got.size;
	if (files.length > 0 && got.size === 0)
		return { art: NO_ART, use: "none", failed, bytes };
	return {
		art: artFromBytes(manifest, got),
		use: failed > 0 ? "partial" : "full",
		failed,
		bytes,
	};
}
