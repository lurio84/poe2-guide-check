import { afterAll, describe, expect, test } from "vitest";
import type { PresetName } from "../../src/config/presets.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { gainNow } from "./_cards.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11-verdict (spec/R-11.md). Target test written by Claude before the implementation (safety
// invariants for an unreviewed report change).
// Fixture facts below were printed by the agy probe on 2026-12-08 (PoB2 601768b) under both presets.
// Moved off the 0.5 pairs F1-F3 to the 1.0 pairs F4-F7 (probe 2026-12-21, both presets): the illegal
// support row is F5's Rageforged II (was F2's Minion Pact II), the keep-yours item is F6's Boots (was F1's Belt).

type Entry = {
	key: string;
	name: string;
	dpsPercent: number;
	ehpPercent: number;
	flags: string[];
	verdict?: string;
	detail?: unknown;
	quest?: "guide-sets" | "guide-unset";
	/** R-11-condition; its texts on these fixtures are pinned in tests/engine/report-conditions.test.ts */
	condition?: { verdict: string };
	needs?: unknown[];
	usableNow?: { dpsPct: number; ehpPct: number };
};
type Full = {
	rankedDifferences: Entry[];
	topDifferences: Entry[];
	keepYours?: Entry[];
	configChecks?: Entry[];
};

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} %`;
const shown = (v: number) => Number(v.toFixed(1));
const UNCLEAR_FLAGS = ["illegal", "ambiguous", "ambiguous-replacement"];

function expectedVerdict(x: Entry): string {
	const isQuest = x.key.startsWith("config:quest");
	if (isQuest && x.quest === "guide-unset") return "quest-unset";
	if (x.key.startsWith("config:") && !(isQuest && x.quest === "guide-sets"))
		return "check-config";
	if (x.flags.some((f) => UNCLEAR_FLAGS.includes(f))) return "unclear";
	const d = Math.abs(x.dpsPercent);
	const h = Math.abs(x.ehpPercent);
	if (d === h) return "unclear";
	const dom = d > h ? x.dpsPercent : x.ehpPercent;
	return dom > 0 ? "adopt" : "keep-yours";
}

// R-17n: an average-damage main skill (F6 Hollow Focus) labels the DPS stat "Avg hit".
function verdictLine(x: Entry, dpsWord: string): string {
	const dpsDom = Math.abs(x.dpsPercent) > Math.abs(x.ehpPercent);
	const other = dpsDom ? x.ehpPercent : x.dpsPercent;
	const metric = dpsDom ? "EHP" : dpsWord;
	const v = expectedVerdict(x);
	if (v === "check-config")
		return `   - Verdict: ${x.condition?.verdict ?? "a PoB config setting, not a build difference: check your PoB config"}`;
	if (v === "adopt")
		return shown(other) < 0
			? `   - Verdict: adopt the guide's version (trade-off: you lose ${Math.abs(other).toFixed(1)} % ${metric})`
			: shown(other) === 0
				? `   - Verdict: adopt the guide's version (${pct(dpsDom ? x.dpsPercent : x.ehpPercent)} ${dpsDom ? dpsWord : "EHP"})`
				: "   - Verdict: adopt the guide's version";
	return shown(other) > 0
		? `   - Verdict: yours is better, keep it (the guide's would gain ${metric} ${pct(other)})`
		: "   - Verdict: yours is better, keep it";
}

function section(md: string, heading: string): string | null {
	const start = md.indexOf(`\n${heading}\n`);
	if (start === -1) return null;
	const rest = md.slice(start + heading.length + 2);
	const end = rest.search(/\n##? |\n### /);
	return end === -1 ? rest : rest.slice(0, end);
}

function entryBlocks(sec: string): string[][] {
	const blocks: string[][] = [];
	for (const l of sec.split("\n")) {
		if (/^\d+\. /.test(l)) blocks.push([l]);
		else if (l.startsWith("   ") && blocks.length > 0) blocks.at(-1)?.push(l);
	}
	return blocks;
}

const CASES: [string, "F4" | "F5" | "F6" | "F7", PresetName | undefined][] = [];
for (const id of ["F4", "F5", "F6", "F7"] as const)
	for (const p of ["pinnacle-boss", undefined] as const)
		CASES.push([`${id} ${p ?? "none"}`, id, p]);

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-11-verdict on F4-F7", () => {
	test.each(CASES)(
		"[R-11] %s: verdicts, lists, detail, Markdown sections",
		async (_label, id, preset) => {
			const compare = await fixtureReport(id, preset);
			const full = buildFullReport(compare, version) as unknown as Full;
			const dpsWord = compare.dpsStat === "AverageDamage" ? "Avg hit" : "DPS";
			const ranked = full.rankedDifferences;
			for (const x of ranked) expect(x.verdict, x.key).toBe(expectedVerdict(x));

			const top = full.topDifferences;
			const keep = full.keepYours ?? [];
			const cfg = full.configChecks ?? [];
			const want = (v: string, n?: number) => {
				const all = ranked.filter((x) => expectedVerdict(x) === v);
				return (n === undefined ? all : all.slice(0, n)).map((x) => x.key);
			};
			// R-11-usable (2026-12-24): the three best the player can make now, then the others in ranked order.
			const adopt = ranked.filter((x) => expectedVerdict(x) === "adopt");
			const usable = adopt.filter((x) => gainNow(x) >= 0.5);
			const cards = [
				...usable.sort((a, b) => gainNow(b) - gainNow(a)),
				...adopt.filter((x) => gainNow(x) < 0.5),
			];
			expect(top.map((x) => x.key)).toEqual(
				cards.slice(0, 3).map((x) => x.key),
			);
			expect(keep.map((x) => x.key)).toEqual(want("keep-yours", 3));
			expect(cfg.map((x) => x.key)).toEqual(want("check-config"));
			for (const x of [...top, ...keep, ...cfg])
				expect(x.detail, x.key).toBeDefined();

			const md = renderMarkdown(full as never);
			const lists: [string, Entry[]][] = [
				["### Top differences", top],
				["### Yours is better (keep it)", keep],
				["### Conditions and PoB settings", cfg],
			];
			for (const [heading, list] of lists) {
				const sec = section(md, heading);
				if (heading !== "### Top differences" && list.length === 0) {
					expect(sec, heading).toBeNull();
					continue;
				}
				expect(sec, heading).not.toBeNull();
				const blocks = entryBlocks(sec as string);
				expect(blocks.length, heading).toBe(list.length);
				list.forEach((x, i) => {
					expect(blocks[i]?.[0], heading).toMatch(new RegExp(`^${i + 1}\\. `));
					expect(blocks[i], `${heading} ${x.key}`).toContain(
						verdictLine(x, dpsWord),
					);
					expect(blocks[i], `${heading} ${x.key}`).toContain(
						`   - On your build: ${dpsWord} ${pct(x.dpsPercent)}, EHP ${pct(x.ehpPercent)}`,
					);
				});
				if (heading === "### Top differences" && list.length === 0)
					expect(sec).toContain(
						"No difference where the guide's version improves your build.",
					);
			}
			const lines = md.trimEnd().split("\n");
			expect(lines.at(-1)).toBe(GGG_NOTICE);
			expect(md).toContain(`Preset: ${preset ?? "none"}`);
		},
	);

	test("[R-11] F5: the illegal Rageforged II row never headlines", async () => {
		for (const p of ["pinnacle-boss", undefined] as const) {
			const full = buildFullReport(
				await fixtureReport("F5", p),
				version,
			) as unknown as Full;
			const key = "support:3:Rageforged II";
			expect(
				full.rankedDifferences.find((x) => x.key === key)?.flags,
			).toContain("illegal");
			expect(full.rankedDifferences.map((x) => x.key)).toContain(key);
			expect(full.topDifferences.map((x) => x.key)).not.toContain(key);
		}
	});

	test("[R-11] F6: the guide's boots go to keep-yours", async () => {
		for (const p of ["pinnacle-boss", undefined] as const) {
			const full = buildFullReport(
				await fixtureReport("F6", p),
				version,
			) as unknown as Full;
			expect((full.keepYours ?? []).map((x) => x.key)).toContain("slot:Boots");
			expect(full.topDifferences.map((x) => x.key)).not.toContain("slot:Boots");
		}
	});
});
