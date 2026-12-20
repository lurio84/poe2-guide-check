import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { readFacts } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { QUEST_TREE_WARNING } from "../../src/report/quest-tree.ts";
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
	tree: { guide: "0_5", user: "0_5", same: true },
	target: { guide: "0_5", user: "0_5", same: true },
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

	test("[R-37] Pure Brutality on F1 user main emits Elemental and Chaos in mainSkillDealsNo and warns in every output", async () => {
		const f1Guide = xmlOf("F1/guide.txt");
		const f1User = xmlOf("F1/user.txt");
		const cleanLoad = await host.call<{ buildId: number }>("load", {
			xml: f1User,
		});
		const cleanFacts = await readFacts(host, cleanLoad.buildId);
		expect("mainSkillDealsNo" in cleanFacts.skills).toBe(false);

		const modifiedUser = addPureBrutalityToMainGroup(f1User);
		const modLoad = await host.call<{ buildId: number }>("load", {
			xml: modifiedUser,
		});
		const modFacts = await readFacts(host, modLoad.buildId);
		expect(modFacts.skills.mainSkillDealsNo).toEqual(["Elemental", "Chaos"]);

		const report = await compareReport(host, f1Guide, modifiedUser);
		expect(report.mainSkill.user.dealsNo).toEqual(["Elemental", "Chaos"]);
		expect(report.mainSkill.guide.dealsNo).toBeUndefined();

		const expectedWarning =
			"Your main skill deals no Elemental or Chaos damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add Elemental or Chaos damage measure 0 % for it.";
		const full = buildFullReport(report, okVersion);
		expect(renderMarkdown(full)).toContain(`> ⚠ ${expectedWarning}`);
		expect(renderHtml(full, NO_ART)).toContain(expectedWarning);
		expect(
			(reportJson(report, full) as Record<string, unknown>).warnings,
		).toEqual([QUEST_TREE_WARNING, expectedWarning]); // R-09q: okVersion is tree 0_5
		expect(
			(JSON.parse(summarize(report, "r.json")) as Record<string, unknown>)
				.dealsNoWarning,
		).toBe(expectedWarning);
	}, 300_000);
});
