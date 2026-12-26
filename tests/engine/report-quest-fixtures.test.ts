import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { PresetName } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { topCards } from "./_cards.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11-quest (spec/R-11.md). Target test written by Claude. Corrected 2026-12-08: the probe's claim
// that some guides set no quest reward was false for one 0.5 guide (it set all 7), so the expectations
// are derived from each report's config basis. Moved off the 0.5 fixtures F1-F3 to F4-F7 on 2026-12-21
// (engine probe at the current pin); the config-check case and its witness run on F5 (were on F1).

const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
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
	needs?: unknown[];
	usableNow?: { dpsPct: number; ehpPct: number };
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
	// Headlines are exactly the 3 adopt entries R-11-usable puts first and the first 3 keep-yours entries.
	const ofVerdict = (v: string) =>
		f.rankedDifferences.filter((x) => x.verdict === v);
	const keys = (list: Entry[]) => list.map((x) => x.key);
	expect(keys(f.topDifferences)).toEqual(keys(topCards(ofVerdict("adopt"))));
	// F7's Ring 2 is a loss alone and a gain with Ring 1: no card (R-11-whole-change).
	const keep = ofVerdict("keep-yours").filter(
		(x) => !(id.startsWith("F7") && x.key === "slot:Ring 2"),
	);
	expect(keys(f.keepYours)).toEqual(keys(keep.slice(0, 3)));
}

const CASES: [string, "F4" | "F5" | "F6" | "F7", PresetName | undefined][] = [];
for (const id of ["F4", "F5", "F6", "F7"] as const)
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
			// "Conditions and PoB settings" is exactly the non-quest config rows.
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
	test("[R-11] F5: no quest row, and conditionEnemyBlinded is no config check (R-09q)", async () => {
		const f = buildFullReport(
			await fixtureReport("F5", "pinnacle-boss"),
			version,
		) as unknown as Full;
		expect(
			f.rankedDifferences.find(
				(x) => x.key === "config:questInterlude 2QimahSeven Pillars",
			),
		).toBeUndefined();
		// F5 has no config check: conditionEnemyArmourBroken is on in both builds since R-09t (Eroding Sands
		// in the guide), and no Blind source on either side leaves conditionEnemyBlinded unset on both (F1's
		// came from Bow Shot's Blind II on 0.5).
		expect(f.configChecks.map((x) => x.key)).toEqual([]);
	});

	// Witness for the list above (review 2026-12-13): give the F5 user a Blind source (one explicit line on
	// the Amulet of an in-memory copy; ModParser.lua:867) and the user's realistic Blind uptime brings
	// config:conditionEnemyBlinded in as a row and a config check.
	test("[R-11] F5 witness: a Blind source on the user's amulet makes conditionEnemyBlinded a config check", async () => {
		const xmlOf = (side: string) =>
			decodeShareCode(readFileSync(`tests/fixtures/F5/${side}.txt`, "utf8"));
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
