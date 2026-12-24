import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { KALANDRA_SET_KEY } from "../../src/compare/classify.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";
import {
	addItems,
	edit,
	itemBench,
	pct,
	slot,
	TOL,
	xmlOf,
} from "./_item-edits.ts";

// Item changes that stopped the report or were read wrong (spec/R-08.md items 1 and 4, R-08-anoint). Every build is an
// edited copy of an F7 fixture, and every expected number is PoB's own for the player's XML with that change.

const GUIDE = xmlOf("F7/guide.txt");
const USER = xmlOf("F7/user.txt");
const itemText = (xml: string, id: number) =>
	new RegExp(`<Item id="${id}">([\\s\\S]*?)</Item>`).exec(xml)?.[1] ?? "";
const copyOf = (id: number, text: string) =>
	`<Item id="${id}">${text}</Item>\n`;
const NEW_ITEM = 971;

describe("item rows (R-08)", () => {
	let host: EngineHost;
	const bench = itemBench(() => host);
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	/** PoB's change of each number when the player's XML becomes `changed`. */
	async function expected(r: CompareReport, player: string, changed: string) {
		const change = async (key: "dps" | "ehp") =>
			pct(
				await bench.oracle(r, player, key),
				await bench.oracle(r, changed, key),
			);
		return { dps: await change("dps"), ehp: await change("ehp") };
	}

	// The F7 guide wears Kalandra's Touch in Ring 2; the F7 player wears no copy of it.
	const kalandraAgainstEmpty = (empty: "Ring 1" | "Ring 2") => async () => {
		const other = empty === "Ring 1" ? "Ring 2" : "Ring 1";
		const ring = itemText(USER, empty === "Ring 1" ? 4 : 6);
		expect(ring).toContain("Gold Ring");
		const r = await bench.report(slot(USER, empty, 0), GUIDE);
		const rings = r.units.filter(
			(u) => u.kind === "item" && /^Ring [12]$/.test(u.slot),
		);
		expect(rings).toHaveLength(2);
		const changed = slot(
			slot(addItems(GUIDE, copyOf(NEW_ITEM, ring)), empty, 0),
			other,
			NEW_ITEM,
		);
		const want = await expected(r, GUIDE, changed);
		expect(Math.abs(want.ehp)).toBeGreaterThan(0.1);
		for (const u of rings) {
			if (u.measuredBy !== "loop") throw new Error(`${u.measuredBy}`);
			expect(u.setKey).toBe(KALANDRA_SET_KEY);
			expect(Math.abs((u.dpsPct ?? 0) - want.dps)).toBeLessThan(TOL);
			expect(Math.abs((u.ehpPct ?? 0) - want.ehp)).toBeLessThan(TOL);
		}
	};
	test(
		"[R-08-empty-ring] Kalandra's Touch against a guide with nothing in Ring 1",
		kalandraAgainstEmpty("Ring 1"),
		240_000,
	);
	test.fails(
		"[R-08-empty-ring] Kalandra's Touch against a guide with nothing in Ring 2",
		kalandraAgainstEmpty("Ring 2"),
		240_000,
	);

	test.fails("[R-08-one-row] the same unique on another base is one row", async () => {
		const guide = edit(USER, "Covert Hood", "Runemastered Covert Hood");
		const r = await bench.report(guide, USER);
		const helmet = buildRankedDifferences(r).filter((e) =>
			/Myris Uxor|slot:Helmet/.test(`${e.name} ${e.key}`),
		);
		const want = await expected(r, USER, guide);
		expect(Math.abs(want.ehp)).toBeGreaterThan(0.1);
		expect(helmet.map((e) => e.key)).toEqual(["slot:Helmet"]);
		expect(helmet[0]?.flags).toEqual([]);
		expect(Math.abs((helmet[0]?.dpsPercent ?? 0) - want.dps)).toBeLessThan(TOL);
		expect(Math.abs((helmet[0]?.ehpPercent ?? 0) - want.ehp)).toBeLessThan(TOL);
		const unit = r.units.find((u) => u.kind === "item" && u.slot === "Helmet");
		expect(unit).toMatchObject({
			sameName: true,
			measuredBy: "compare",
			rowKeys: ["slot:Helmet"],
		});
	}, 240_000);

	// The player's amulet is anointed with Hunting Companion; the guide's is the same one with Gem Enthusiast.
	test.fails.each([
		["{unscalable}{enchant}", "{custom}"],
		["{custom}", ""],
	])(
		"[R-08-anoint] an anoint written `%sAllocates`, the player's `%sAllocates`",
		async (guideTags, userTags) => {
			const anointed = (tags: string, notable: string) =>
				edit(
					USER,
					"{enchant}Allocates Hunting Companion",
					`${tags}Allocates ${notable}`,
				);
			const user = anointed(userTags, "Hunting Companion");
			const r = await bench.report(anointed(guideTags, "Gem Enthusiast"), user);
			const unit = r.units.find((u) => u.kind === "anoint");
			expect(unit).toMatchObject({
				slot: "Amulet",
				notable: "Gem Enthusiast",
				measuredBy: "loop",
			});
			const want = await expected(
				r,
				user,
				anointed("{enchant}", "Gem Enthusiast"),
			);
			expect(Math.abs(want.dps) + Math.abs(want.ehp)).toBeGreaterThan(0.1);
			const got = unit as { dpsPct?: number; ehpPct?: number };
			expect(Math.abs((got.dpsPct ?? 0) - want.dps)).toBeLessThan(TOL);
			expect(Math.abs((got.ehpPct ?? 0) - want.ehp)).toBeLessThan(TOL);
			// Only the anoint differs, so nothing else is ranked.
			expect(buildRankedDifferences(r).map((e) => e.key)).toHaveLength(1);
		},
		240_000,
	);
});
