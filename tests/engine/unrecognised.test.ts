import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuild } from "../../src/parse.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { versionCheck } from "../../src/version.ts";

// R-20 target tests (spec/R-20.md). Edits mimic 1.0 renames on F1's user build.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const f1Guide = xmlOf("F1/guide.txt");
const f1User = xmlOf("F1/user.txt");
const f2Guide = xmlOf("F2/guide.txt");
const f2User = xmlOf("F2/user.txt");
// PoB2 868135a (1.0 data) no longer resolves the F1 guide's Cold Penetration support (its gem id now maps to
// Elemental Penetration in Data/Gems.lua and no gem entry carries SupportColdPenetrationPlayer, so PoB2
// leaves it without gem data), so the F1 guide is genuinely
// flagged; the clean pair for "flags nothing" is F2.

// Probe 2026-12-08: renamed support -> grantedEffect nil; unknown jewel base -> item dropped.
const renamedGem = f1User
	.replace('nameSpec="Bleed III"', 'nameSpec="Bleed Zzz"')
	.replace('skillId="SupportBleedPlayerThree"', 'skillId="SupportBleedZzz"')
	.replace(
		'gemId="Metadata/Items/Gems/SupportGemLacerateThree"',
		'gemId="Metadata/Items/Gems/SupportGemZzz"',
	);
const unknownBase = f1User.replace(
	/(Rarity: RARE\s*\r?\n\s*Blight Bliss\s*\r?\n\s*)Emerald/,
	"$1Zzz Emerald",
);
const unrecOf = (r: unknown) =>
	(
		r as {
			unrecognised?: {
				guide: { gems: string[]; items: string[] };
				user: { gems: string[]; items: string[] };
			};
		}
	).unrecognised;

describe("R-20 unrecognised gems and items", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-20] a renamed gem and an unknown item base are flagged per side, in JSON and at the top of the Markdown", async () => {
		expect(renamedGem).not.toBe(f1User);
		expect(unknownBase).not.toBe(f1User);
		const both = renamedGem.replace(
			/(Rarity: RARE\s*\r?\n\s*Blight Bliss\s*\r?\n\s*)Emerald/,
			"$1Zzz Emerald",
		);
		const report = await compareReport(host, f1Guide, both);
		const u = unrecOf(report);
		expect(u?.user.gems).toEqual(["Bleed Zzz"]);
		expect(u?.user.items).toEqual(["Blight Bliss Zzz Emerald"]);
		expect(u?.guide).toEqual({ gems: ["Cold Penetration"], items: [] });
		const md = renderMarkdown(
			buildFullReport(
				report,
				versionCheck(parseBuild(f1Guide), parseBuild(both)),
			),
		);
		const top = md.split("\n").slice(0, 25).join("\n");
		expect(top).toMatch(/does not recognise/);
		expect(top).toContain("Bleed Zzz");
		expect(top).toContain("Blight Bliss Zzz Emerald");
	}, 900_000);

	test("[R-20] the unmodified F2 pair flags nothing and has no unrecognised key; F1 flags only the guide's Cold Penetration", async () => {
		const report = await compareReport(host, f2Guide, f2User);
		expect(unrecOf(report)).toBeUndefined();
		const f1 = await compareReport(host, f1Guide, f1User);
		expect(unrecOf(f1)).toEqual({
			guide: { gems: ["Cold Penetration"], items: [] },
			user: { gems: [], items: [] },
		});
		const g = await compareReport(host, renamedGem, f1User);
		expect(unrecOf(g)?.guide.gems).toEqual(["Bleed Zzz"]);
	}, 900_000);
});
