import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport, ResistCheck } from "../../src/compare/types.ts";
import type { PresetConfig } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11l (spec/R-11.md). Oracle: the guide's item written by hand into the user's XML, loaded fresh under the report's
// own profile, in the weapon set its EHP is read in; the points back are typed into PoB2's Custom Modifiers.
const read = (f: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));
const ELEMENTS = ["Fire", "Cold", "Lightning", "Chaos"];

function itemOf(xml: string, slot: string): string {
	const id = new RegExp(`<Slot itemId="(\\d+)"[^>]*name="${slot}"`).exec(
		xml,
	)?.[1];
	const item = new RegExp(`<Item id="${id}">[\\s\\S]*?</Item>`).exec(xml)?.[0];
	if (!item) throw new Error(`no ${slot}`);
	return item;
}
/** `xml` with the item `of` has in `slot`. */
function wearing(xml: string, slot: string, of: string): string {
	const own = itemOf(xml, slot);
	const id = /<Item id="(\d+)">/.exec(own)?.[1];
	return xml.replace(own, () =>
		itemOf(of, slot).replace(/<Item id="\d+">/, `<Item id="${id}">`),
	);
}
const inSet = (xml: string, set: number): string =>
	xml.replace(/(<(?:Items|ItemSet) [^>]*\bweaponSet=")\d"/g, `$1${set}"`);

describe("what of an EHP loss is resistances (R-11l)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});

	type Totals = { ehp: number; resists: number[] };
	async function fresh(
		xml: string,
		values: PresetConfig,
		mods: string[] = [],
	): Promise<Totals> {
		const { buildId } = await host.call<{ buildId: number }>("load", { xml });
		await host.call("mutate", {
			buildId,
			kind: "configBatch",
			reset: true,
			values,
			questNodes: true,
			customMods: mods.map((text) => ({ title: "back", text })),
			flasksAndCharms: "all",
		});
		const { output } = await host.call<{ output: Record<string, number> }>(
			"calc",
			{
				buildId,
				keys: ["TotalEHP", ...ELEMENTS.map((e) => `${e}Resist`)],
			},
		);
		return {
			ehp: output.TotalEHP as number,
			resists: ELEMENTS.map((e) => output[`${e}Resist`] ?? 0),
		};
	}
	/** What the change from `before` to `after` really is, and what it is with the lost points back. */
	async function real(
		before: string,
		after: string,
		report: CompareReport,
	): Promise<ResistCheck & { ehp: number }> {
		const values = report.realisticConfig?.user.values as PresetConfig;
		const set = report.basis.ehpWeaponSet?.user.measured as number;
		const own = await fresh(inSet(before, set), values);
		const swapped = await fresh(inSet(after, set), values);
		const mods = ELEMENTS.flatMap((e, i) => {
			const lost = Math.ceil(
				(own.resists[i] as number) - (swapped.resists[i] as number),
			);
			return lost > 0 ? [`+${lost}% to ${e} Resistance`] : [];
		});
		const back = await fresh(inSet(after, set), values, mods);
		const pct = (t: Totals) => (t.ehp / own.ehp - 1) * 100;
		return {
			before: own.resists,
			after: swapped.resists,
			back: pct(back),
			ehp: pct(swapped),
		};
	}
	const checkOf = (r: CompareReport, key: string) =>
		r.cardChecks?.find((c) => c.key === key)?.resist;
	const loopCheck = (r: CompareReport) =>
		r.cardChecks?.find((c) => c.source === "loop")?.resist;

	test.each([
		["F5", "slot:Gloves"],
		["F5", "slot:Ring 1"],
		["F6", "slot:Boots"],
	] as const)(
		"[R-11l] %s pinnacle-boss, %s: the resistances and the EHP with them back are a fresh load's",
		async (fixture, key) => {
			const report = await fixtureReport(fixture, "pinnacle-boss");
			const user = read(fixture, "user");
			const slot = key.slice("slot:".length);
			const expected = await real(
				user,
				wearing(user, slot, read(fixture, "guide")),
				report,
			);
			const row = report.rows.find((r) => r.key === key);
			expect(row?.ehpPercent).toBeCloseTo(expected.ehp, 6);
			expect(checkOf(report, key)).toEqual({
				before: expected.before,
				after: expected.after,
				back: expect.closeTo(expected.back, 6),
			});
		},
		300_000,
	);

	test("[R-11l] reading it leaves the build as it was", async () => {
		const xml = read("F5", "user");
		const { buildId } = await host.call<{ buildId: number }>("load", { xml });
		const calc = async () =>
			(
				await host.call<{ output: object }>("calc", {
					buildId,
				})
			).output;
		const before = await calc();
		const { results } = await host.call<{ results: { resist?: object }[] }>(
			"comparePower",
			{ buildId, xml: read("F5", "guide"), stat: "TotalEHP" },
		);
		expect(results.filter((r) => r.resist).length).toBeGreaterThan(1);
		expect(await calc()).toEqual(before);
	}, 300_000);

	test("[R-11l] an item of the same name, measured by the loop: with its lost points back nothing is lost", async () => {
		const user = read("F5", "user");
		const gloves = itemOf(user, "Gloves");
		const line = "+32% to Cold Resistance\n";
		expect(gloves).toContain(line);
		const guide = user.replace(gloves, () => gloves.replace(line, ""));
		const report = await compareReport(host, guide, user, {
			preset: "pinnacle-boss",
		});
		const [check, ...more] = (report.cardChecks ?? []).filter((c) => c.resist);
		expect(more).toEqual([]);
		expect(check?.source).toBe("loop");
		const expected = await real(user, guide, report);
		expect(expected.ehp).toBeLessThan(-1);
		expect(expected.back).toBeCloseTo(0, 6);
		expect(check?.resist).toEqual({
			before: expected.before,
			after: expected.after,
			back: expect.closeTo(0, 6),
		});
	}, 300_000);

	// The tool equips an item with a skill for real (R-08-granted), and its lost points have to come back while it is worn.
	// The user's Lightning Resistance is under its maximum, so those points move the build without the item too.
	test.each([
		["another item, a Compare row", "compare"],
		["an item of the same name, measured by the loop", "loop"],
	] as const)(
		"[R-11l] %s: a skill on it changes nothing in the check",
		async (_what, source) => {
			const user = read("F4", "user");
			const own = itemOf(user, "Gloves");
			const poorer = own.replace("+21% to Lightning Resistance\n", "");
			const guide = source === "loop" ? user.replace(own, () => poorer) : null;
			const worn = guide ?? wearing(user, "Gloves", read("F4", "guide"));
			const gloves = itemOf(worn, "Gloves");
			const granting = worn.replace(gloves, () =>
				gloves.replace(
					/(?=\s*<ModRange)/,
					"\nGrants Skill: Level 18 Sigil of Power",
				),
			);
			const report = await compareReport(host, granting, user, {
				preset: "pinnacle-boss",
			});
			const expected = await real(user, granting, report);
			expect(expected.ehp).toBeLessThan(-1);
			expect(checkOf(report, "slot:Gloves") ?? loopCheck(report)).toEqual({
				before: expected.before,
				after: expected.after,
				back: expect.closeTo(expected.back, 6),
			});
		},
		300_000,
	);

	test("[R-11l] an item that loses EHP but no resistance has no check", async () => {
		const user = read("F5", "user");
		const belt = itemOf(user, "Belt");
		const life = belt.replace("+165 to maximum Life\n", "");
		expect(life).not.toBe(belt);
		const guide = user.replace(belt, () => life);
		const report = await compareReport(host, guide, user, {
			preset: "pinnacle-boss",
		});
		const lost = await real(user, guide, report);
		expect(lost.ehp).toBeLessThan(-1);
		expect(lost.after).toEqual(lost.before);
		expect(report.units.map((u) => u.kind)).toEqual(["item"]);
		expect(report.cardChecks).toBeUndefined();
	}, 300_000);
});
