import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { PresetName } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11-quest (spec/R-11.md). Target test written by Claude. Corrected 2026-12-08: the probe's claim
// "F1/F3 guides set no quest reward" was false (F1 guide XML sets all 7, e.g. Interlude 2 =
// "3% increased Movement Speed"), so the expectations are derived from each report's config basis.

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};
type Entry = {
	key: string;
	dpsPercent: number;
	ehpPercent: number;
	flags: string[];
	verdict?: string;
	quest?: string;
};
type Full = {
	compare: {
		config: { key: string; setBy: string }[];
		rows: { key: string; zero: boolean }[];
	};
	rankedDifferences: Entry[];
	topDifferences: Entry[];
	keepYours: Entry[];
	configChecks: Entry[];
};
const UNCLEAR = ["illegal", "ambiguous", "ambiguous-replacement"];
function dominant(x: Entry): string {
	if (x.flags.some((f) => UNCLEAR.includes(f))) return "unclear";
	const d = Math.abs(x.dpsPercent);
	const h = Math.abs(x.ehpPercent);
	if (d === h) return "unclear";
	return (d > h ? x.dpsPercent : x.ehpPercent) > 0 ? "adopt" : "keep-yours";
}

function expectQuestRowsKeptAndHeadlinesExact(
	f: Full,
	quests: Entry[],
	id: string,
) {
	// No quest row is dropped: every nonzero quest Compare row is ranked.
	const nonzeroQuest = f.compare.rows
		.filter((r) => r.key.startsWith("config:quest") && !r.zero)
		.map((r) => r.key)
		.sort();
	expect(quests.map((q) => q.key).sort()).toEqual(nonzeroQuest);
	// R-09q (PoB2 v0.27.0 #2951/#2970): quest rewards left the config, so no fixture has a
	// config:quest row any more; R-11-quest stays dormant (unit coverage in report-quest.test.ts).
	expect(quests, `${id} quest rows`).toEqual([]);
	// Headlines are exactly the first 3 adopt / keep-yours entries (spec R-11 verdict).
	const firstOf = (v: string) =>
		f.rankedDifferences
			.filter((x) => x.verdict === v)
			.slice(0, 3)
			.map((x) => x.key);
	expect(f.topDifferences.map((x) => x.key)).toEqual(firstOf("adopt"));
	expect(f.keepYours.map((x) => x.key)).toEqual(firstOf("keep-yours"));
}

const CASES: [string, "F1" | "F2" | "F3", PresetName | undefined][] = [];
for (const id of ["F1", "F2", "F3"] as const)
	for (const p of ["pinnacle-boss", undefined] as const)
		CASES.push([`${id} ${p ?? "none"}`, id, p]);

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-11-quest on fixtures", () => {
	test.each(CASES)(
		"[R-11] %s: quest rows follow who set them",
		async (_l, id, preset) => {
			const full = buildFullReport(await fixtureReport(id, preset), version);
			const f = full as unknown as Full;
			const setBy = new Map(f.compare.config.map((c) => [c.key, c.setBy]));
			const quests = f.rankedDifferences.filter((x) =>
				x.key.startsWith("config:quest"),
			);
			expectQuestRowsKeptAndHeadlinesExact(f, quests, id);
			let unset = 0;
			for (const q of quests) {
				const by = setBy.get(q.key.slice("config:".length));
				expect(by, `${q.key} has no config entry`).toBeDefined();
				const guideSets = by === "guide" || by === "both";
				expect(q.quest, q.key).toBe(guideSets ? "guide-sets" : "guide-unset");
				expect(q.verdict, q.key).toBe(guideSets ? dominant(q) : "quest-unset");
				if (!guideSets) unset++;
			}
			// "Check your PoB config" is exactly the non-quest config rows.
			const cfg = f.configChecks.map((x) => x.key).sort();
			const nonQuestConfig = f.rankedDifferences
				.filter(
					(x) =>
						x.key.startsWith("config:") && !x.key.startsWith("config:quest"),
				)
				.map((x) => x.key)
				.sort();
			expect(cfg).toEqual(nonQuestConfig);
			const md = renderMarkdown(full);
			const line =
				unset === 0
					? null
					: `Quest rewards: the guide doesn't specify them, so your ${unset} ${unset === 1 ? "choice is" : "choices are"} not compared.`;
			if (line) expect(md).toContain(line);
			else
				expect(md).not.toContain(
					"Quest rewards: the guide doesn't specify them",
				);
		},
	);

	// R-09q (PoB2 v0.27.0 #2951/#2970): the Interlude 2 quest row (guide-sets, keep-yours) is gone with
	// the quest config options; only the config-check half of this test still applies.
	test("[R-11] F1: no config check left (its quest row is gone since PoB2 v0.27.0, R-09q)", async () => {
		const f = buildFullReport(
			await fixtureReport("F1", "pinnacle-boss"),
			version,
		) as unknown as Full;
		expect(
			f.rankedDifferences.find(
				(x) => x.key === "config:questInterlude 2QimahSeven Pillars",
			),
		).toBeUndefined();
		// 868135a (1.0 data): no config check left. conditionEnemyBlinded came from the user's realistic
		// Blind uptime on Bow Shot (Blind II); Blinding Potency no longer blinds, so the key is unset on both.
		expect(f.configChecks.map((x) => x.key)).toEqual([]);
	});

	// Witness for the [] above (review 2026-12-13): give the F1 user a Blind source available at 868135a
	// (one explicit line on the Amulet of an in-memory copy; ModParser.lua:867) and the user's realistic
	// Blind uptime brings config:conditionEnemyBlinded back as a row and a config check.
	test("[R-11] F1 witness: a Blind source on the user's amulet makes conditionEnemyBlinded a config check again", async () => {
		const xmlOf = (side: string) =>
			decodeShareCode(readFileSync(`tests/fixtures/F1/${side}.txt`, "utf8"));
		const user = xmlOf("user");
		const slot =
			/<Slot\b[^>]*\bitemId="(\d+)"[^>]*\bname="Amulet"|<Slot\b[^>]*\bname="Amulet"[^>]*\bitemId="(\d+)"/.exec(
				user,
			);
		const itemId = slot?.[1] ?? slot?.[2];
		const open = new RegExp(`<Item\\b[^>]*\\bid="${itemId}"[^>]*>`).exec(user);
		if (!itemId || !open) throw new Error("no Amulet item");
		const at = user.indexOf("<", open.index + open[0].length);
		const edited = `${user.slice(0, at).replace(/\s*$/, "")}\n100% chance to Blind Enemies on Hit\n${user.slice(at)}`;
		expect(edited).not.toBe(user);
		const host = new EngineHost();
		try {
			const r = await compareReport(host, xmlOf("guide"), edited, {
				preset: "pinnacle-boss",
			});
			expect(r.rows.map((x) => x.key)).toContain(
				"config:conditionEnemyBlinded",
			);
			const f = buildFullReport(r, version) as unknown as Full;
			expect(f.configChecks.map((x) => x.key)).toContain(
				"config:conditionEnemyBlinded",
			);
		} finally {
			await host.shutdown();
		}
	}, 900_000);
});
