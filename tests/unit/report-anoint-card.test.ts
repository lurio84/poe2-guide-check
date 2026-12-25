import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";

/** The top card of an anoint difference, with the player's `item` text on that slot. */
function card(item: string): string {
	const unit: ClassifiedUnit = {
		kind: "anoint",
		slot: "Amulet",
		notable: "Deep Trance",
		user: { name: "Storm Beads", rarity: "RARE", text: item },
		guideAnoints: ["Deep Trance"],
		measuredBy: "loop",
		dpsPct: 6,
		ehpPct: 0,
	};
	const side = { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 };
	const compare = {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: side, user: side },
		dpsComparable: true,
		config: [],
		units: [unit],
		rows: [],
		unmappedRows: [],
	} as unknown as CompareReport;
	const version = { guide: "1_0", user: "1_0", same: true };
	const md = renderMarkdown(
		buildFullReport(compare, {
			tree: version,
			target: version,
			ok: true,
			warnings: [],
		}),
	);
	return /\n1\. Anoint on Amulet[\s\S]*?(?=\n\n)/.exec(md)?.[0] ?? md;
}

const AMULET = "Rarity: RARE\nStorm Beads\nSolar Amulet\nImplicits: 1\n";

describe("[R-08] the anoint card names the player's own anoint", () => {
	test("[R-08] the anoint on the player's item", () => {
		const text = card(`${AMULET}{enchant}Allocates Heavy Buffer\n`);
		expect(text).toContain("   - Guide: Deep Trance\n   - You: Heavy Buffer\n");
	});

	test("[R-08] none on it", () => {
		expect(card(AMULET)).toContain("   - You: (none)\n");
	});
});
