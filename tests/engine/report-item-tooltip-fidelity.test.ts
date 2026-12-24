import { existsSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import type { ItemFact } from "../../src/diff/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import { itemTooltip, parseItemText } from "../../src/report/item-tooltip.ts";
import { buildFullReport } from "../../src/report/render.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// Tooltip fidelity: every mod line of a PoB item text reaches the rendered tooltip (the model the page
// prints verbatim), in the right block, exactly as often as the source has it. The source is parsed here
// with its own simple rules, not with src/report/item-tooltip.ts.

type Src = {
	block: "rune" | "enchant" | "implicit" | "explicit" | "state";
	text: string;
};

// lines of the item text that say what happened to the item: the tooltip shows them as its state, like the game
const STATES = ["Mirrored", "Twice Corrupted"];

const META =
	/^(Unique ID|League|Crafted|Prefix|Suffix|Variant|Selected Variant|Item Level|Quality|Sockets|LevelReq|Armour|Evasion|Energy Shield|Ward|Spirit|Radius|Limited to|Charm|Charm Slots|Uses|\w+BasePercentile):/;

function sourceMods(text: string): Src[] {
	const lines = text
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter(Boolean);
	const at = lines.findIndex((l) => l.startsWith("Implicits:"));
	if (at < 0) return [];
	const n = Number.parseInt(lines[at]?.slice(10) ?? "0", 10) || 0;
	const out: Src[] = [];
	lines.slice(at + 1).forEach((l, i) => {
		if (l === "Corrupted" || META.test(l)) return;
		const tags = [...l.matchAll(/\{([^}]+)\}/g)].map((m) =>
			(m[1] ?? "").toLowerCase(),
		);
		const t = l
			.replace(/\{[^}]+\}/g, "")
			.replace(/\s+/g, " ")
			.trim();
		const block = STATES.includes(t)
			? "state"
			: tags.includes("rune")
				? "rune"
				: tags.includes("enchant")
					? "enchant"
					: i < n
						? "implicit"
						: "explicit";
		out.push({ block, text: t });
	});
	return out;
}

const count = (xs: readonly string[], t: string) =>
	xs.filter((x) => x === t).length;

function checkItem(slot: string, item: ItemFact, pairItem: ItemFact | null) {
	const parsed = parseItemText(item);
	if (!parsed) throw new Error(`${slot}: item text not parsed`);
	const t = itemTooltip(
		slot,
		parsed,
		pairItem ? parseItemText(pairItem) : null,
	);
	const shown = {
		rune: t.runeMods.map((m) => m.text),
		implicit: t.implicits.map((m) => m.text),
		explicit: t.explicits.map((m) => m.text),
		state: t.states.filter((s) => s !== "Corrupted"),
	};
	const all = [
		...shown.rune,
		...shown.implicit,
		...shown.explicit,
		...shown.state,
	];
	const src = sourceMods(item.text);
	const problems: string[] = [];
	for (const s of src) {
		// enchant lines may sit with the rune effects or the implicits; rune lines only with the runes
		const where =
			s.block === "rune"
				? shown.rune
				: s.block === "enchant"
					? [...shown.rune, ...shown.implicit]
					: shown[s.block];
		if (!where.includes(s.text))
			problems.push(
				`${slot} "${item.name}": ${s.block} line missing/misplaced: ${s.text}`,
			);
	}
	// no line twice: each text appears in the tooltip exactly as often as in the source
	for (const text of new Set(all)) {
		const want = count(
			src.map((s) => s.text),
			text,
		);
		const got = count(all, text);
		// the synthetic "Runes: ..." line (rune names, no effects) has no source mod line
		if (want === 0 && text.startsWith("Runes: ")) continue;
		if (got !== want)
			problems.push(
				`${slot} "${item.name}": "${text}" shown ${got}x, source has ${want}x`,
			);
	}
	return problems;
}

function allItems(
	units: readonly {
		kind: string;
		slot?: string;
		nodeId?: number;
		guide?: ItemFact | null;
		user?: ItemFact | null;
	}[],
) {
	const out: { slot: string; item: ItemFact; pair: ItemFact | null }[] = [];
	for (const u of units) {
		if (u.kind !== "item" && u.kind !== "jewel") continue;
		const slot =
			u.kind === "jewel" ? `Jewel socket ${u.nodeId}` : (u.slot ?? "");
		if (u.guide?.text) out.push({ slot, item: u.guide, pair: u.user ?? null });
		if (u.user?.text) out.push({ slot, item: u.user, pair: u.guide ?? null });
	}
	return out;
}

const CLEAN = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
} as never;

const has = ["F4", "F5", "F6", "F7"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);
afterAll(shutdownReportHost);

describe.skipIf(!has)("tooltip fidelity (fixtures)", () => {
	for (const id of ["F4", "F5", "F6", "F7"] as const) {
		test(`[R-11-html] ${id}: every item mod appears once, in the right tooltip block`, async () => {
			const full = buildFullReport(await fixtureReport(id), CLEAN);
			const items = allItems(full.compare.units as never);
			expect(items.length).toBeGreaterThan(0);
			const problems = items.flatMap((i) => checkItem(i.slot, i.item, i.pair));
			expect(problems).toEqual([]);
			// the page builds from the same model
			expect(renderHtml(full).startsWith("<!DOCTYPE html>")).toBe(true);
		}, 300_000);
	}
});
