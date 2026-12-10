import { describe, expect, test } from "vitest";
import {
	artFilesUsed,
	artFromBytes,
	artPath,
	fetchReportArt,
	isArtFile,
} from "../../browser/worker/report-art.ts";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { loadArt, NO_ART, type ReportArt } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-html art in the browser edition: the worker fetches only the art files one report reads, then
// renders with the shared renderer; the page must equal the desktop one built from the same files.

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};
const row = (o: Partial<Row> & { key: string }): Row => ({
	category: "Tree",
	name: `Name ${o.key}`,
	dps: 0,
	dpsPercent: 0,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
	...o,
});
const skill = {
	group: 1,
	gem: "Spark",
	CombinedDPS: 1000,
	FullDPS: 0,
	TotalDPS: 1000,
};
const compare = {
	basis: {
		config: "each build's own active set",
		preset: "pinnacle-boss",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: { guide: skill, user: skill },
	dpsComparable: true,
	config: [],
	units: [],
	rows: [
		row({ key: "node:7777", name: "Breaking Point", dpsPercent: 4.2, dps: 1 }),
		row({
			key: "support:Spark:Elemental Focus",
			category: "Support",
			name: "Elemental Focus",
			dpsPercent: 2,
			dps: 1,
		}),
	],
	unmappedRows: [],
} as unknown as CompareReport;
const full = buildFullReport(compare, version);
const render = (art: ReportArt) => renderHtml(full, art);

/** The shipped art, recording every file a render reads. */
function recorded(): { art: ReportArt; reads: Set<string> } {
	const real = loadArt();
	const reads = new Set<string>();
	return {
		reads,
		art: {
			manifest: real.manifest,
			read: (f) => {
				reads.add(f);
				return real.read(f);
			},
		},
	};
}

describe("R-11-html art: browser edition", () => {
	test("[R-11-html] the files a report needs are exactly the files the desktop render reads", () => {
		const { art, reads } = recorded();
		expect(art.manifest.trees.length).toBeGreaterThan(0);
		const desktop = render(art);
		const needed = artFilesUsed(art.manifest, render);
		expect(needed.length).toBeGreaterThan(0);
		expect(needed).toEqual([...reads].sort());
		expect(desktop).toMatch(/url\(data:image\/webp;base64,/);
	});

	test("[R-11-html] a report built from only the fetched files is byte-identical to the desktop one", async () => {
		const real = loadArt();
		const needed = artFilesUsed(real.manifest, render);
		const res = await fetchReportArt(real.manifest, needed, async (f) => {
			const b = real.read(f);
			if (!b) throw new Error(`missing ${f}`);
			return b;
		});
		expect(res.use).toBe("full");
		expect(res.failed).toBe(0);
		expect(render(res.art)).toBe(render(real));
	});

	test("[R-11-html] a file that fails keeps only its slot on the placeholder; all failing renders as no art", async () => {
		const real = loadArt();
		const needed = artFilesUsed(real.manifest, render);
		const lost = needed[0] as string;
		const partial = await fetchReportArt(real.manifest, needed, async (f) => {
			if (f === lost) throw new Error("404");
			return real.read(f) as Uint8Array;
		});
		expect(partial.use).toBe("partial");
		expect(partial.failed).toBe(1);
		expect(partial.art.read(lost)).toBeNull();
		const desktopWithout = render({
			manifest: real.manifest,
			read: (f) => (f === lost ? null : real.read(f)),
		});
		expect(render(partial.art)).toBe(desktopWithout);

		const none = await fetchReportArt(real.manifest, needed, async () => {
			throw new Error("offline");
		});
		expect(none.use).toBe("none");
		expect(none.art).toBe(NO_ART);
		expect(render(none.art)).toBe(render(NO_ART));
	});

	test("[R-11-html] only plain relative image names from the manifest are fetched", () => {
		expect(isArtFile("items/b-heavy-belt.webp")).toBe(true);
		expect(isArtFile("ui/x.png")).toBe(true);
		for (const bad of [
			"../package.json",
			"items/../../x.webp",
			"/abs.webp",
			"https://evil.example/x.webp",
			"items//x.webp",
			"items/x.webp?y",
			"manifest.json",
			"items\\x.webp",
		])
			expect(isArtFile(bad)).toBe(false);
		const manifest = {
			...loadArt().manifest,
			frames: { "sep-rare": "../secret.webp" },
		};
		expect(artFilesUsed(manifest, (a) => a.read("../secret.webp"))).toEqual([]);
		expect(artPath("items/a b.webp")).toBe("art/items/a%20b.webp");
		expect(
			artFromBytes(manifest, new Map([["x.webp", new Uint8Array(1)]])).read(
				"y.webp",
			),
		).toBeNull();
	});
});
