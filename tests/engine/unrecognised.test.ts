import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuild } from "../../src/parse.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { versionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-20 target tests (spec/R-20.md). Edits mimic 1.0 renames on F5's user build.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const f5Guide = xmlOf("F5/guide.txt");
const f5User = xmlOf("F5/user.txt");
// Migrated 2026-12-21 from F1/F2 (0.5 trees). The unmodified F5 pair flags nothing (probed). F1's guide
// was flagged for real (Cold Penetration, a 0.5 gem the 1.0 data no longer resolves); no 1.0 pair has
// such a gem, so the guide-side check uses the renamed gem below on the guide instead.

/** Applies a string/regex replacement and checks it changed the XML. */
const replaceChecked = (xml: string, from: string | RegExp, to: string) => {
	const out = xml.replace(from, to);
	if (out === xml) throw new Error(`fixture changed: no match for ${from}`);
	return out;
};
// Probe 2026-12-08: renamed support -> grantedEffect nil; unknown jewel base -> item dropped.
// Each attribute occurs twice in F5's user (two Momentum gems): the first one is renamed.
const renamedGem = replaceChecked(
	replaceChecked(
		replaceChecked(f5User, 'nameSpec="Momentum"', 'nameSpec="Momentum Zzz"'),
		'skillId="SupportMomentumPlayer"',
		'skillId="SupportMomentumZzz"',
	),
	'gemId="Metadata/Items/Gems/SupportGemMomentum"',
	'gemId="Metadata/Items/Gems/SupportGemZzz"',
);
const JEWEL_BASE = /(Rarity: RARE\s*\r?\n\s*Pandemonium Heart\s*\r?\n\s*)Ruby/;
const unknownBase = replaceChecked(f5User, JEWEL_BASE, "$1Zzz Ruby");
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
		await shutdownReportHost();
	});

	test("[R-20] a renamed gem and an unknown item base are flagged per side, in JSON and at the top of the Markdown", async () => {
		expect(renamedGem).not.toBe(f5User);
		expect(unknownBase).not.toBe(f5User);
		const both = replaceChecked(renamedGem, JEWEL_BASE, "$1Zzz Ruby");
		const report = await compareReport(host, f5Guide, both);
		const u = unrecOf(report);
		expect(u?.user.gems).toEqual(["Momentum Zzz"]);
		expect(u?.user.items).toEqual(["Pandemonium Heart Zzz Ruby"]);
		expect(u?.guide).toEqual({ gems: [], items: [] });
		const md = renderMarkdown(
			buildFullReport(
				report,
				versionCheck(parseBuild(f5Guide), parseBuild(both)),
			),
		);
		const top = md.split("\n").slice(0, 25).join("\n");
		expect(top).toMatch(/does not recognise/);
		expect(top).toContain("Momentum Zzz");
		expect(top).toContain("Pandemonium Heart Zzz Ruby");
	}, 900_000);

	test("[R-20] the unmodified F5 pair flags nothing and has no unrecognised key; a renamed gem on the guide flags only the guide", async () => {
		const report = await fixtureReport("F5");
		expect(unrecOf(report)).toBeUndefined();
		const g = await compareReport(host, renamedGem, f5User);
		expect(unrecOf(g)).toEqual({
			guide: { gems: ["Momentum Zzz"], items: [] },
			user: { gems: [], items: [] },
		});
	}, 900_000);
});
