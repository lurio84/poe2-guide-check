import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { readFacts } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

const PURE_BRUTALITY_GEM =
	'<Gem corruptLevel="nil" corrupted="nil" count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" level="1" nameSpec="Pure Brutality" quality="0" skillId="SupportBrutalityPlayerThree"/>';

function addPureBrutalityToMainGroup(xml: string): string {
	const m = xml.match(/mainSocketGroup="(\d+)"/);
	if (!m) throw new Error("expected mainSocketGroup in fixture XML");
	const groupIdx = Number(m[1]);
	let seen = 0;
	const updated = xml.replace(/<Skill\b[^>]*>[\s\S]*?<\/Skill>/g, (block) => {
		seen += 1;
		if (seen !== groupIdx) return block;
		return block.replace("</Skill>", `\t${PURE_BRUTALITY_GEM}\n\t\t</Skill>`);
	});
	if (seen < groupIdx) {
		throw new Error(`mainSocketGroup ${groupIdx} not found (saw ${seen})`);
	}
	return updated;
}

const okVersion: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

describe("R-37 main-skill DealNo* flags (engine)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	// F5 user main (Eviscerate) has no DealNo flag of its own (probed 2026-12-21; was F1 user, 0.5 tree).
	test("[R-37] Pure Brutality on F5 user main emits Elemental and Chaos in mainSkillDealsNo and warns in every output", async () => {
		const f5Guide = xmlOf("F5/guide.txt");
		const f5User = xmlOf("F5/user.txt");
		const cleanLoad = await host.call<{ buildId: number }>("load", {
			xml: f5User,
		});
		const cleanFacts = await readFacts(host, cleanLoad.buildId);
		expect("mainSkillDealsNo" in cleanFacts.skills).toBe(false);

		const modifiedUser = addPureBrutalityToMainGroup(f5User);
		const modLoad = await host.call<{ buildId: number }>("load", {
			xml: modifiedUser,
		});
		const modFacts = await readFacts(host, modLoad.buildId);
		expect(modFacts.skills.mainSkillDealsNo).toEqual(["Elemental", "Chaos"]);

		const report = await compareReport(host, f5Guide, modifiedUser);
		expect(report.mainSkill.user.dealsNo).toEqual(["Elemental", "Chaos"]);
		expect(report.mainSkill.guide.dealsNo).toBeUndefined();

		const expectedWarning =
			"Your main skill deals no Elemental or Chaos damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add Elemental or Chaos damage measure 0 % for it.";
		const full = buildFullReport(report, okVersion);
		expect(renderMarkdown(full)).toContain(`> ⚠ ${expectedWarning}`);
		expect(renderHtml(full, NO_ART)).toContain(expectedWarning);
		expect(
			(reportJson(report, full) as Record<string, unknown>).warnings,
		).toEqual([expectedWarning]); // R-09q's quest-tree warning is for tree 0_5 only; okVersion is 1_0
		expect(
			(JSON.parse(summarize(report, "r.json")) as Record<string, unknown>)
				.dealsNoWarning,
		).toBe(expectedWarning);
	}, 300_000);
});
