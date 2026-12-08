import { describe, expect, test } from "vitest";
import {
	type ArtManifest,
	loadArt,
	NO_ART,
	type ReportArt,
} from "../../src/report/art.ts";
import { imageSize, renderArtLayer } from "../../src/report/html-art.ts";
import { ART_JS } from "../../src/report/html-art-script.ts";
import { ART_CSS } from "../../src/report/html-art-style.ts";

// R-11-html art (spec/R-11.md): game art is never drawn above its stored size on a 1x screen, and inline
// icons sit on the text line. The page side is checked by screenshots; these pin the parts the CSS relies on.

const shipped = loadArt();
const bytes = (f: string) => {
	const b = shipped.read(f);
	if (!b) throw new Error(`no shipped art ${f}`);
	return b;
};

describe("R-11-html art: stored image sizes", () => {
	test("[R-11-html] imageSize reads the stored size of the shipped webp art", () => {
		const gems = shipped.manifest.gems;
		expect(imageSize(bytes(gems.Comet?.[2] ?? ""))).toEqual([88, 88]); // game 4k skill icon
		expect(imageSize(bytes(gems["Efficiency II"]?.[2] ?? ""))).toEqual([
			108, 108,
		]); // support gem art
		expect(
			imageSize(bytes(shipped.manifest.frames["pf-normal"] ?? "")),
		).toEqual([96, 96]);
	});

	test("[R-11-html] imageSize reads lossless webp and png headers and rejects anything else", () => {
		// VP8L: signature 0x2f, then 14-bit width-1 and height-1
		const vp8l = Buffer.alloc(30);
		vp8l.write("RIFF", 0, "ascii");
		vp8l.write("WEBP", 8, "ascii");
		vp8l.write("VP8L", 12, "ascii");
		vp8l[20] = 0x2f;
		vp8l.writeUInt32LE((84 - 1) | ((60 - 1) << 14), 21);
		expect(imageSize(vp8l)).toEqual([84, 60]);
		const png = Buffer.alloc(24);
		png.write("\x89PNG\r\n\x1a\n", 0, "latin1");
		png.write("IHDR", 12, "ascii");
		png.writeUInt32BE(16, 16);
		png.writeUInt32BE(32, 20);
		expect(imageSize(png)).toEqual([16, 32]);
		expect(imageSize(Buffer.from("img:gems/spark.webp"))).toBeNull();
		expect(imageSize(new Uint8Array(0))).toBeNull();
	});
});

describe("R-11-html art: size caps in the page", () => {
	const manifest: ArtManifest = {
		format: 1,
		frames: {},
		gems: { Comet: ["int", 0, "gems/comet.webp"] },
		uniques: {},
		bases: {},
		trees: ["0_4"],
		passives: {},
	};
	const layer = (art: ReportArt) =>
		renderArtLayer(
			{
				md: "",
				mainSkill: { guide: "Comet", user: "Comet" },
				treeVersion: "0_4",
				rows: [],
			},
			art,
		);

	test("[R-11-html] each image class carries its stored size next to its unchanged background-image rule", () => {
		const comet = bytes("gems/comet.webp");
		const html = layer({ manifest, read: () => comet });
		const uri = Buffer.from(comet).toString("base64");
		expect(html).toContain(
			`.gi-0{background-image:url(data:image/webp;base64,${uri})}`,
		);
		expect(html).toContain(".gi-0{--nw:88px;--nh:88px}");
	});

	test("[R-11-html] no size variables without a readable image header or without art", () => {
		const fake = layer({ manifest, read: () => Buffer.from("img:x") });
		expect(fake).toContain(".gi-0{background-image:");
		expect(fake).not.toContain("--nw:");
		expect(layer(NO_ART)).not.toContain("--nw:");
	});

	test("[R-11-html] the size caps divide by --z, which follows every page zoom step", () => {
		expect(ART_CSS).toContain(
			".ia,.gi,.pi{max-width:calc(var(--nw,9999px) / var(--z));max-height:calc(var(--nh,9999px) / var(--z))}",
		);
		const zooms = [
			...ART_CSS.matchAll(/@media ([^{]+)\{html\{zoom:([\d.]+)\}/g),
		];
		expect(zooms.length).toBeGreaterThan(0);
		for (const [, media, z] of zooms)
			expect(ART_CSS).toContain(`@media ${media}{:root{--z:${z}}}`);
	});

	test("[R-11-html] inline passive thumbs in the panel are styled by class, not inline styles", () => {
		expect(ART_JS).toContain('t.classList.add("th-inl")');
		expect(ART_JS).not.toMatch(
			/style\.(verticalAlign|display|marginRight)\s*=/,
		);
		expect(ART_CSS).toMatch(/\.th-inl\{[^}]*display:inline-grid/);
	});
});
