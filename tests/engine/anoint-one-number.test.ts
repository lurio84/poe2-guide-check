import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { setItemAnoints } from "../../src/diff/anoints.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { impact, itemIn, wear } from "./_guide-edits.ts";
import { itemBench, TOL, xmlOf } from "./_item-edits.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-anoint: the row, the card and the Checklist show one number for an item that keeps the user's anoint.
// Expected value: the guide's amulet with that anoint in the user's XML, loaded fresh in the engine.

const ANOINT = /Allocates ([^\n]+)/;

describe.skipIf(!existsSync("tests/fixtures/F7/user.txt"))(
	"one number per item with another anoint (R-08-anoint)",
	() => {
		let host: EngineHost;
		let r: CompareReport;
		const bench = itemBench(() => host);
		const guide = xmlOf("F7/guide.txt");
		const user = xmlOf("F7/user.txt");

		beforeAll(async () => {
			r = await fixtureReport("F7", "pinnacle-boss");
			await shutdownReportHost();
			host = new EngineHost();
		}, 600_000);
		afterAll(async () => {
			await host?.shutdown();
		});

		test.fails("[R-08-anoint] the row holds the number with the user's own anoint and says so", async () => {
			const own = ANOINT.exec(itemIn(user, "Amulet"))?.[1]?.trim() ?? "";
			const theirs = itemIn(guide, "Amulet");
			expect(own).not.toBe("");
			expect(theirs).not.toContain(own);
			const swapped = setItemAnoints(theirs, [own]);
			expect(swapped).not.toBeNull();
			const real = await impact(
				bench,
				r,
				user,
				wear(user, "Amulet", swapped ?? ""),
			);
			const unit = r.units.find(
				(u) => u.kind === "item" && u.slot === "Amulet",
			);
			const row = r.rows.find((x) => x.key === "slot:Amulet");
			if (unit?.measuredBy !== "loop" || !row)
				throw new Error("no loop unit or row for the amulet");
			expect(Math.abs(row.dpsPercent - real.dps)).toBeLessThan(TOL);
			expect(Math.abs(row.ehpPercent - real.ehp)).toBeLessThan(TOL);
			expect([row.dpsPercent, row.ehpPercent]).toEqual([
				unit.dpsPct,
				unit.ehpPct,
			]);
			expect(row.flags).toContain(unit.note);
			expect(
				row.dps / (r.profiles?.realistic.user.CombinedDPS ?? 0),
			).toBeCloseTo(real.dps / 100, 3);
		}, 180_000);
	},
);
