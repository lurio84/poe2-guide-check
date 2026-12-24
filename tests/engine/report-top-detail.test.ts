import { afterAll, describe, expect, test } from "vitest";
import {
	buildFullReport,
	GGG_NOTICE,
	type RankedDifference,
	readableFlag,
	renderMarkdown,
} from "../../src/report/render.ts";
import { MAX_UNIQUE_EXPLICIT_PER_SIDE } from "../../src/report/top-detail.ts";
import type { VersionCheck } from "../../src/version.ts";
import { gainNow } from "./_cards.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11-top (spec/R-11.md "Top differences detail"). Target test written by Claude before the
// implementation (safety invariants for an unreviewed report change). Why: maintainer, 2026-12-07, reading the
// Comet report: in the top 3 it was unclear which slot each entry was, and answering it meant first
// scrolling down to the compared items.

type Detail = {
	label: string;
	guide: string[];
	user: string[];
	mods?: string[];
};
type Entry = RankedDifference & { detail?: Detail };

const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} %`;

function topSection(md: string): string {
	const start = md.indexOf("### Top differences");
	const end = md.indexOf("\n## ", start);
	return md.slice(start, end === -1 ? undefined : end);
}

function blockOf(section: string, i: number): string[] {
	const lines = section.split("\n");
	const head = lines.findIndex((l) => l.startsWith(`${i + 1}. `));
	if (head === -1) return [];
	const out = [lines[head] as string];
	for (const l of lines.slice(head + 1)) {
		if (!l.startsWith("   ")) break;
		out.push(l);
	}
	return out;
}

type ItemUnit = {
	kind: string;
	slot?: string;
	rowKeys?: string[];
	measuredBy?: string;
	setKey?: string;
	guide?: { text: string } | null;
	user?: { text: string } | null;
};

/** Units behind one top entry (same lookup as buildEntryDetail: row key, then the slot's items). */
function unitsOf(
	entry: { key: string; flags?: string[] },
	compare: { units: unknown[] },
): ItemUnit[] {
	const all = compare.units as ItemUnit[];
	const byRow = all.filter((u) => (u.rowKeys ?? []).includes(entry.key));
	const own = byRow.filter((u) => u.measuredBy === "compare");
	const units = own.length > 0 ? own : byRow;
	if (units.length === 0 && entry.key.startsWith("loop:")) {
		// R-11-verdict: loop entries (e.g. a swapped weapon slotset) can now be top entries; their
		// units are the loop units carrying one of the entry's setKey flags.
		return all.filter(
			(u) => u.setKey !== undefined && (entry.flags ?? []).includes(u.setKey),
		);
	}
	if (units.length === 0 && entry.key.startsWith("slot:")) {
		return all.filter(
			(u) => u.kind === "item" && u.slot === entry.key.slice(5),
		);
	}
	return units;
}

const isUniquePair = (u: ItemUnit): boolean =>
	(u.kind === "item" || u.kind === "jewel") &&
	/^Rarity:\s*UNIQUE\s*$/m.test(u.guide?.text ?? "") &&
	/^Rarity:\s*UNIQUE\s*$/m.test(u.user?.text ?? "");

function implicitLines(text: string): string[] {
	const lines = text
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	const i = lines.findIndex((l) => /^Implicits:\s*\d+$/.test(l));
	if (i === -1) return [];
	const n = Number((lines[i] as string).replace(/\D/g, ""));
	return lines
		.slice(i + 1, i + 1 + n)
		.map((l) => l.replace(/^(\{[^}]*\})+/, "").trim());
}

/** Mod cap of one entry: 4, unless every unit behind it is a unique-vs-unique item pair. */
function expectModsCap(
	entry: { key: string; flags?: string[] },
	d: Detail,
	compare: { units: unknown[] },
): void {
	const mods = d.mods ?? [];
	const units = unitsOf(entry, compare);
	if (units.length === 0 || !units.every(isUniquePair)) {
		expect(mods.length, `${entry.key} mods`).toBeLessThanOrEqual(4);
		return;
	}
	const implicit = new Set(
		units.flatMap((u) => [
			...implicitLines(u.guide?.text ?? ""),
			...implicitLines(u.user?.text ?? ""),
		]),
	);
	const bare = (m: string) => m.replace(/^(Guide has|You have): /, "");
	for (const m of mods) expect(m).toMatch(/^(Guide has|You have): /);
	const explicit = mods.filter((m) => !implicit.has(bare(m)));
	const side = (p: string) => explicit.filter((m) => m.startsWith(p)).length;
	expect(side("Guide has: ")).toBeLessThanOrEqual(MAX_UNIQUE_EXPLICIT_PER_SIDE);
	expect(side("You have: ")).toBeLessThanOrEqual(MAX_UNIQUE_EXPLICIT_PER_SIDE);
	expect(mods.length - explicit.length).toBeLessThanOrEqual(
		Math.max(0, 4 - explicit.length),
	);
}

afterAll(async () => {
	await shutdownReportHost();
});

describe.each(["F6", "F7"] as const)(
	"top differences detail (R-11-top) %s",
	(f) => {
		test(`[R-11-top] ${f}: each top entry names its slot, the guide's and the user's side, and keeps numbers, flags and parity`, async () => {
			const compare = await fixtureReport(f, "pinnacle-boss");
			const full = buildFullReport(compare, version);
			const md = renderMarkdown(full);
			const top = full.topDifferences as Entry[];
			expect(top.length).toBeGreaterThan(0);
			const section = topSection(md);

			// One line saying what the numbers measure, above the list.
			expect(section).toContain(
				"Numbers: the guide's version applied to your build, under the preset above.",
			);
			// No internal keys in the top section (they stay in the JSON `key`).
			expect(section).not.toMatch(/`(slot|group|node|config|tree|gem):/);

			const dpsWord = compare.dpsStat === "AverageDamage" ? "Avg hit" : "DPS";
			top.forEach((entry, i) => {
				const d = entry.detail;
				expect(d, `entry ${i + 1} detail`).toBeDefined();
				if (!d) return;
				expect(d.label.trim().length).toBeGreaterThan(0);
				expect(d.label).not.toMatch(/^(slot|group|node|config|tree|gem):/);
				expect(d.label).not.toContain("`");
				expect(Array.isArray(d.guide) && Array.isArray(d.user)).toBe(true);
				expectModsCap(entry, d, compare);

				const block = blockOf(section, i);
				// Header line is the human label.
				expect(block[0]).toBe(`${i + 1}. ${d.label}`);
				// Markdown <-> JSON parity for both sides (empty side rendered as "(none)").
				const g = block.find((l) => l.startsWith("   - Guide: "));
				const u = block.find((l) => l.startsWith("   - You: "));
				expect(g).toBe(
					`   - Guide: ${d.guide.length ? d.guide.join(", ") : "(none)"}`,
				);
				expect(u).toBe(
					`   - You: ${d.user.length ? d.user.join(", ") : "(none)"}`,
				);
				// Same numbers and sign as the JSON entry.
				expect(block).toContain(
					`   - On your build: ${dpsWord} ${pct(entry.dpsPercent)}, EHP ${pct(entry.ehpPercent)}`,
				);
				// Mods: one line each, same text, at most 4.
				const modLines = block.filter((l) => l.startsWith("   - Mod: "));
				expect(modLines).toEqual((d.mods ?? []).map((m) => `   - Mod: ${m}`));
				// Every flag is kept (ambiguous, illegal, not measured, main skill changed, setKey…).
				// R-11-usable: what the change needs has a line of its own instead.
				const needs = block
					.find((l) => l.startsWith("   - Not usable yet: "))
					?.slice("   - Not usable yet: ".length);
				if (needs !== undefined) expect(entry.flags).toContain(needs);
				const flags = entry.flags.filter((x) => x !== needs);
				if (flags.length > 0) {
					// A flag whose text is an internal id has its reader's words in `flagLabels`; the raw one stays in `flags`.
					expect(block).toContain(
						`   - Flags: ${flags.map((f) => entry.flagLabels?.[f] ?? readableFlag(f)).join(", ")}`,
					);
					expect(block.join("\n")).not.toMatch(/gem-set-swap:|Player\w*#\d/);
				} else {
					expect(block.some((l) => l.startsWith("   - Flags: "))).toBe(false);
				}
			});

			// The JSON (FullReport) carries the same detail; ranked list unchanged in order and numbers.
			const json = JSON.parse(JSON.stringify(full)) as {
				topDifferences: Entry[];
			};
			expect(json.topDifferences.map((e) => e.detail)).toEqual(
				top.map((e) => e.detail),
			);
			// R-11-usable: top entries are the adopt entries with the biggest gain now, biggest first, same objects.
			const gains = top.map(gainNow);
			expect(gains).toEqual([...gains].sort((a, b) => b - a));
			for (const e of full.rankedDifferences as Entry[]) {
				if (e.verdict !== "adopt" || top.includes(e)) continue;
				expect(gainNow(e), e.key).toBeLessThanOrEqual(gains.at(-1) as number);
			}
			for (const e of top) expect(full.rankedDifferences).toContain(e);

			// Header, weapon-set note and the GGG notice survive.
			expect(md).toContain("Preset: pinnacle-boss");
			if (compare.weaponSetMapping === "swapped")
				expect(md).toContain(
					"Your weapon sets are numbered the other way round from the guide's.",
				);
			expect(md.trimEnd().endsWith(GGG_NOTICE)).toBe(true);
		}, 600_000);
	},
);
