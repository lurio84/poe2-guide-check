import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";
import { render } from "./_cards.ts";
import {
	addGem,
	gemLevel,
	gemOff,
	gemTag,
	groupOff,
	supportTag,
	withoutGroup,
} from "./_group-edits.ts";
import { itemBench, type Preset, pct, TOL, xmlOf } from "./_item-edits.ts";

// R-08-group-toggle (spec/R-08.md). Both sides are F7's guide build (main skill Spark, whose damage hangs on the
// Archmage buff) with edits to its groups. Expected numbers are PoB's, never the tool's: the user's XML with the
// switch changed, loaded fresh and read with `calc`.

const FULL = xmlOf("F7/guide.txt");
const GROUP_OFF = groupOff(FULL, "Archmage");
const GEM_OFF = gemOff(FULL, "Archmage");
const SPARE = supportTag("Heft", "SupportHeftPlayer", false);

type Toggle = CompareReport["units"][number] & {
	dpsPct?: number;
	ehpPct?: number;
	reason?: string;
	note?: string;
	flags?: string[];
};

describe("[R-08-group-toggle] a skill group only one build has on", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const { report, load, totals, oracle } = itemBench(() => host);

	const toggleOf = (r: CompareReport): Toggle => {
		const found = r.units.filter(
			(u) => u.kind === "skill-group" && u.op === "toggle",
		);
		expect(found).toHaveLength(1);
		return found[0] as Toggle;
	};
	/** The toggle has PoB's numbers for `user` saved as `changed`, and it is the only ranked row. */
	async function expectTrueValue(
		r: CompareReport,
		user: string,
		changed: string,
	) {
		const unit = toggleOf(r);
		expect(unit.measuredBy).toBe("loop");
		for (const key of ["dps", "ehp"] as const) {
			const want = pct(
				await oracle(r, user, key),
				await oracle(r, changed, key),
			);
			const got = key === "dps" ? unit.dpsPct : unit.ehpPct;
			expect(Math.abs((got ?? Number.NaN) - want), key).toBeLessThan(TOL);
		}
		const ranked = buildRankedDifferences(r);
		expect(ranked).toHaveLength(1);
		expect(ranked[0]?.dpsPercent).toBe(unit.dpsPct);
		expect(r.unmappedRows).toEqual([]);
		return { unit, ranked, md: render(r).md };
	}

	test.fails.each<[string, Preset, string]>([
		["the group", "none", GROUP_OFF],
		["the group", "pinnacle-boss", GROUP_OFF],
		["its active gem", "none", GEM_OFF],
		["its active gem", "pinnacle-boss", GEM_OFF],
		["both", "none", gemOff(GROUP_OFF, "Archmage")],
	])(
		"[R-08-group-toggle] the user has %s off (%s): ranked once, with PoB's number for switching it on",
		async (_what, preset, user) => {
			const r = await report(FULL, user, preset);
			const { unit, ranked, md } = await expectTrueValue(r, user, FULL);
			expect(unit.dpsPct).toBeGreaterThan(400);
			expect(ranked[0]?.verdict).toBe("adopt");
			expect(md).toContain("You: your Archmage group (disabled)");
			expect(md).toContain(
				"skill-group (toggle): Archmage (disabled) -> Archmage",
			);
			expect(md).not.toContain("No nonzero differences");
		},
		300_000,
	);

	test.fails.each([
		["the group", GROUP_OFF],
		["its active gem", GEM_OFF],
	])(
		"[R-08-group-toggle] the guide has %s off: the user's group is measured off",
		async (_what, guide) => {
			const r = await report(guide, FULL, "none");
			const { unit, ranked, md } = await expectTrueValue(r, FULL, guide);
			expect(ranked[0]?.verdict).toBe("keep-yours");
			expect(md).toContain("Guide: the Archmage group (disabled)");
			// It undoes the other direction.
			const on = toggleOf(await report(FULL, guide, "none")).dpsPct ?? 0;
			expect((1 + on / 100) * (1 + (unit.dpsPct ?? 0) / 100)).toBeCloseTo(1, 9);
		},
		300_000,
	);

	test.fails("[R-08-group-toggle] every active gem the guide has on is switched on with the group", async () => {
		const armour = gemTag(FULL, "Arctic Armour");
		const guide = addGem(
			withoutGroup(FULL, "Arctic Armour"),
			"Archmage",
			armour,
		);
		const user = gemOff(gemOff(guide, "Archmage"), "Archmage", "Arctic Armour");
		const r = await report(guide, user, "none");
		await expectTrueValue(r, user, guide);
		expect(r.units).toHaveLength(1);
	}, 300_000);

	test.fails("[R-08-group-toggle] a spare disabled gem in the group changes neither the number nor the count", async () => {
		const user = addGem(GROUP_OFF, "Archmage", SPARE);
		await expectTrueValue(await report(FULL, user, "none"), user, FULL);
	}, 300_000);

	test.fails("[R-08-group-toggle] the main skill's group counts on or off: no number, and no second copy of it", async () => {
		const user = addGem(groupOff(FULL, "Spark"), "Spark", SPARE);
		const keys = ["FullDPS", "CombinedDPS", "TotalEHP"];
		expect(await totals(await load(user), keys)).toEqual(
			await totals(await load(FULL), keys),
		);
		const r = await report(FULL, user, "none");
		expect(toggleOf(r)).toMatchObject({
			measuredBy: "none",
			reason: "main-group",
		});
		expect(buildRankedDifferences(r)).toEqual([]);
	}, 300_000);

	test.fails("[R-08-group-toggle] the user's main skill gem is off: the report says so", async () => {
		const r = await report(FULL, gemOff(FULL, "Spark"), "none");
		expect(toggleOf(r)).toMatchObject({
			measuredBy: "none",
			name: "Spark",
			note: expect.stringContaining("your main skill is disabled"),
		});
	}, 300_000);

	test.fails.each([
		["the group", GROUP_OFF],
		["its active gem", GEM_OFF],
	])(
		"[R-08-group-toggle] with %s off, its gems get no number",
		async (_what, off) => {
			const r = await report(FULL, gemLevel(off, "Archmage", 10), "none");
			expect(r.units.find((u) => u.kind === "gem-level")).toMatchObject({
				measuredBy: "none",
				note: expect.stringContaining("your skill is disabled"),
			});
		},
		300_000,
	);

	test.fails("[R-08-group-toggle] switching it on past the user's Spirit is flagged, in the report and the MCP summary", async () => {
		const r = await report(FULL, GROUP_OFF, "none");
		const free =
			(await totals(await load(FULL), ["SpiritUnreserved"])).SpiritUnreserved ??
			Number.NaN;
		expect(free).toBeLessThan(0);
		const flag = `switching it on puts you ${-free} Spirit over your limit`;
		expect(buildRankedDifferences(r)).toMatchObject([
			{ verdict: "adopt", flags: [flag] },
		]);
		expect(render(r).md).toContain(`Flags: ${flag}`);
		expect(JSON.parse(summarize(r, "report.json")).units[0]).toMatchObject({
			id: "skill-group:Archmage",
			gem: { guide: "Archmage", user: "Archmage (disabled)" },
			flags: [flag],
		});
		// Under pinnacle-boss PoB's quest rewards give enough Spirit.
		expect(
			toggleOf(await report(FULL, GROUP_OFF, "pinnacle-boss")).flags,
		).toBeUndefined();
	}, 300_000);

	test.fails("[R-08-group-toggle] the Spirit table says who has it disabled, not that PoB measures 0 %", async () => {
		const note = async (guide: string, user: string) =>
			/^\| Archmage \|.*$/m.exec(
				render(await report(guide, user, "none")).md,
			)?.[0];
		expect(await note(FULL, GROUP_OFF)).toBe(
			"| Archmage | 80 | — | yours is disabled |",
		);
		expect(await note(FULL, GEM_OFF)).toBe(
			"| Archmage | 80 | — | yours is disabled |",
		);
		expect(await note(GROUP_OFF, FULL)).toBe(
			"| Archmage | — | 80 | the guide has it disabled |",
		);
	}, 300_000);
});
