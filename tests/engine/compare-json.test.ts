import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17 slice 2 (units, main skill, config basis, JSON) through the engine. Contract:
// contracts/archive/R-17-json.md. Engine facts: probes on F1 at pin 601768b, 2026-11-30 (index
// contracts/archive/R-17.md; F1 units, slots and guide group indexes from that probe's out2.json).
// Target tests written before the implementation: every test is `test.fails` until the
// implementer's gate removes `.fails`; never remove it by hand.
// src/compare/report.ts does not exist yet, so it is loaded with a dynamic import inside each
// test (a missing module fails the test at runtime, not `npm run typecheck`).

type Reason = "swap-slot" | "same-name-item" | "group-merged" | "other";
// assumed: each report unit is the R-07 unit's own fields plus measuredBy/rowKeys/reason/note.
type ReportUnit = {
	kind: string;
	op?: string;
	slot?: string;
	name?: string;
	sameName?: boolean;
	measuredBy: "compare" | "none";
	rowKeys?: string[];
	reason?: Reason;
	note?: string;
	nodes?: number[];
};
// assumed: main skill fields `group` (socket group index) and `gem` (active gem name).
type MainSkill = {
	group: number;
	gem: string;
	CombinedDPS: number;
	FullDPS: number;
	TotalDPS: number;
};
type ConfigEntry = {
	key: string;
	label: string;
	guide: unknown;
	user: unknown;
	setBy: "guide" | "user" | "both";
	same: boolean;
};
type Row = { key: string; category: string; dps: number; ehp: number };
type Report = {
	dpsStat: string;
	weaponSetMapping: "identity" | "swapped";
	mainSkill: { guide: MainSkill; user: MainSkill };
	dpsComparable: boolean;
	config: ConfigEntry[];
	units: ReportUnit[];
	rows: Row[];
	unmappedRows: string[];
	unrankedRows?: { key: string; reason: string }[];
	unallocatedPassives?: { guide: { id: number }[]; user: { id: number }[] };
};

const REPORT_TS = "../../src/compare/report.ts";
const loadReport = async () =>
	(await import(/* @vite-ignore */ REPORT_TS)) as {
		compareReport: (
			engine: EngineHost,
			guideXml: string,
			userXml: string,
		) => Promise<Report>;
	};

const pair = (side: "guide" | "user") => `tests/fixtures/F1/${side}.txt`;
const xmlOf = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(pair(side), "utf8"));

let host: EngineHost | undefined;
const run = async () => {
	host ??= new EngineHost();
	return (await loadReport()).compareReport(
		host,
		xmlOf("guide"),
		xmlOf("user"),
	);
};

describe.skipIf(!existsSync(pair("user")))(
	"Compare JSON (R-17 slice 2)",
	() => {
		const report = () => fixtureReport("F1") as unknown as Promise<Report>;
		const itemUnit = (r: Report, slot: string) =>
			r.units.find((u) => u.kind === "item" && u.slot === slot);

		afterAll(async () => {
			await host?.shutdown();
			await shutdownReportHost();
		});

		test("[R-17] F1 weaponSetMapping is swapped and the inactive-set weapon unit is swap-slot", async () => {
			const r = await report();
			expect(r.weaponSetMapping).toBe("swapped");
			// assumed: "weapon units" = item units on a Weapon slot (F1: Weapon 1, Weapon 1 Swap, Weapon 2).
			const weapons = r.units.filter(
				(u) => u.kind === "item" && u.slot?.startsWith("Weapon"),
			);
			expect(weapons.map((u) => u.slot).sort()).toEqual([
				"Weapon 1",
				"Weapon 1 Swap",
				"Weapon 2",
			]);
			// R-08-swap: the guide's active-set weapons (Weapon 1/2) are now one loop slotset, asserted
			// in tests/engine/r08-swap.test.ts; only the inactive-set weapon stays swap-slot.
			const swap = weapons.find((u) => u.slot === "Weapon 1 Swap");
			expect(swap?.measuredBy).toBe("none");
			expect(swap?.reason).toBe("swap-slot");
		}, 300_000);

		// R-08 (contracts/R-08-loop-items.md): same-name items moved from none/same-name-item to the loop.
		test("[R-08] F1 same-name items Helmet, Amulet, Flask 2 are loop units", async () => {
			const r = await report();
			for (const slot of ["Helmet", "Amulet", "Flask 2"]) {
				const u = itemUnit(r, slot);
				expect(u, slot).toBeDefined();
				expect(u?.measuredBy, slot).toBe("loop");
			}
		}, 300_000);

		test("[R-17] F1 Charm 2 is identical in both builds: no unit and no row", async () => {
			const r = await report();
			// Charm 2 holds the identical item in both builds (probe out2.json), so R-07 makes no unit
			// for it and Compare skips it as same-name: no unit and no row.
			expect(itemUnit(r, "Charm 2")).toBeUndefined();
			expect(r.rows.some((x) => x.key === "slot:Charm 2")).toBe(false);
		}, 300_000);

		test("[R-17] F1 tree removals are other/removal and the Freezing Mark group add is measured", async () => {
			const r = await report();
			const removals = r.units.filter(
				(u) => u.kind === "tree" && u.op === "remove",
			);
			// probe: units 13-30 (18 at 601768b). PoB2 868135a leaves the user's 51446 (Leather Bound
			// Gauntlets, reached through From Nothing) unallocated on load, so its removal unit is gone;
			// the report now warns about it (R-35).
			expect(removals).toHaveLength(17);
			expect(removals.some((u) => (u.nodes ?? []).includes(51446))).toBe(false);
			expect(r.unallocatedPassives?.user.map((n) => n.id)).toContain(51446);
			for (const u of removals) {
				expect(u.measuredBy).toBe("none");
				expect(u.reason).toBe("other");
				expect(u.note).toBe("removal");
			}
			const fm = r.units.find(
				(u) =>
					u.kind === "skill-group" &&
					u.op === "add" &&
					u.name === "Freezing Mark",
			);
			expect(fm?.measuredBy).toBe("compare");
			// Freezing Mark is guide group 6 (probe out2.json `cands.groups`).
			expect(fm?.rowKeys).toEqual(["group:6"]);
		}, 300_000);

		// R-17l (maintainer 2026-12-08): the guide's main skill follows the user's Frostbolt (guide group 7).
		// Values: Claude opus probe 2026-12-08 (mainSocketGroup -> 7, engine run): CombinedDPS = FullDPS 642.51.
		// Probed at 868135a (2026-12-13, the tool's output): guide 683.16, user CombinedDPS 3540.68. Two of
		// them are as-saved stats the maintainer's GUI dump at 868135a also shows: the guide's FullDPS
		// 683.1588 (unchanged by the main-skill switch) and the user's CombinedDPS 3540.6811; the guide's
		// switched CombinedDPS is not in the GUI.
		test("[R-17] F1 guide main skill switched from Sorcery Ward to Frostbolt, dpsComparable true, user CombinedDPS 3540.68 (2 dp)", async () => {
			const r = await report();
			expect(r.mainSkill.guide.group).toBe(7);
			expect(r.mainSkill.guide.gem).toBe("Frostbolt");
			expect(
				(r.mainSkill.guide as { switchedFrom?: unknown }).switchedFrom,
			).toEqual({
				group: 1,
				gem: "Sorcery Ward",
			});
			expect(r.mainSkill.guide.CombinedDPS).toBeCloseTo(683.16, 2);
			expect(r.mainSkill.guide.FullDPS).toBeCloseTo(683.16, 2);
			expect(r.mainSkill.user.group).toBe(11);
			expect(r.mainSkill.user.gem).toBe("Frostbolt");
			expect(r.mainSkill.user.CombinedDPS).toBeCloseTo(3317.79, 2); // fe64d19 (#2951): was 3540.68
			expect(r.mainSkill.user.FullDPS).toBe(0);
			expect(r.dpsComparable).toBe(true);
		}, 300_000);

		test("[R-17] F1 config basis: 9 user-only, 5 differing, 40 same; conditionEnemyBlinded setBy user with an ehp row", async () => {
			const r = await report();
			const userOnly = r.config.filter((c) => c.setBy === "user");
			const differing = r.config.filter((c) => c.setBy === "both" && !c.same);
			const same = r.config.filter((c) => c.same);
			expect(userOnly).toHaveLength(9);
			// fe64d19 (#2951): the 5 differing and 3 same entries were all quest* keys, gone with the quest options.
			expect(differing).toHaveLength(0);
			expect(same).toHaveLength(0);
			const blind = r.config.find((c) => c.key === "conditionEnemyBlinded");
			expect(blind?.setBy).toBe("user");
			const row = r.rows.find((x) => x.key === "config:conditionEnemyBlinded");
			expect(row).toBeDefined();
			expect(row?.ehp).not.toBe(0);
		}, 300_000);

		test("[R-17] F1 unmapped rows: one Support gem row and the two swap-slot weapon rows", async () => {
			const r = await report();
			// R-17k (maintainer 2026-12-08): measured in the user's weapon set 1, F1's Compare
			// slot:Weapon 1/2 rows have nonzero EHP; under the swapped mapping they are swap-slot rows,
			// unranked and listed with their reason in unrankedRows (Markdown and MCP summary too).
			expect([...r.unmappedRows].sort()).toEqual([
				"slot:Weapon 1",
				"slot:Weapon 2",
				"support:1:Cold Mastery",
			]);
			expect(
				r.rows.find((x) => x.key === "support:1:Cold Mastery")?.category,
			).toBe("Support gem");
			expect(r.unrankedRows).toEqual([
				{ key: "slot:Weapon 1", reason: "swap-slot" },
				{ key: "slot:Weapon 2", reason: "swap-slot" },
			]);
		}, 300_000);

		test("[R-17] two runs give byte-identical JSON", async () => {
			const a = JSON.stringify(await run());
			const b = JSON.stringify(await run());
			expect(b).toBe(a);
		}, 600_000);
	},
);
