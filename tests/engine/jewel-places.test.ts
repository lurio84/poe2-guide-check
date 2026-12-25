import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	allocate,
	impact,
	itemIn,
	jewelIn,
	promote,
	socketed,
} from "./_guide-edits.ts";
import { itemBench, pct, TOL, xmlOf } from "./_item-edits.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-jewel-place on F7 (the user's only socket, 32671, holds Heart of the Well; the nearest free one is
// 4 points away) and F4 (no socket; the nearest is 1 point away). Expected values: the user's XML with the
// jewel put there by hand and the path allocated, loaded fresh in the engine.

type Place = { nodeId: number; points: number; replaces?: string };
const placeOf = (v: unknown) => (v as { place?: Place } | undefined)?.place;

const OWN = 32671;
/** Nearest free socket of F7's user and the passives on the way to it. */
const NEW = 23788;
const PATH = [49231, 5049, 11153, 23788];
const VOICES = 38296;
const IN_VOICES = [23960, 26178, 62152];

const has = ["F4", "F7"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);

describe.skipIf(!has)(
	"a jewel where the player can put it (R-08-jewel-place)",
	() => {
		let host: EngineHost;
		let boss: CompareReport;
		let mapping: CompareReport;
		let f4: CompareReport;
		const bench = itemBench(() => host);
		const guide = xmlOf("F7/guide.txt");
		const user = xmlOf("F7/user.txt");

		const row = (r: CompareReport, nodeId: number) => {
			const found = r.rows.find((x) => x.key === `jewel:${nodeId}`);
			expect(found, `jewel ${nodeId}`).toBeDefined();
			return found as NonNullable<typeof found>;
		};
		/** The row's numbers against a fresh load of `after`. */
		async function same(
			r: CompareReport,
			nodeId: number,
			before: string,
			after: string,
		) {
			const real = await impact(bench, r, before, after);
			const got = row(r, nodeId);
			expect(Math.abs(got.dpsPercent - real.dps), `${nodeId} DPS`).toBeLessThan(
				TOL,
			);
			expect(Math.abs(got.ehpPercent - real.ehp), `${nodeId} EHP`).toBeLessThan(
				TOL,
			);
		}

		beforeAll(async () => {
			boss = await fixtureReport("F7", "pinnacle-boss");
			mapping = await fixtureReport("F7", "mapping");
			f4 = await fixtureReport("F4", "pinnacle-boss");
			await shutdownReportHost();
			host = new EngineHost();
		}, 900_000);
		afterAll(async () => {
			await host?.shutdown();
		});

		test("[R-08-jewel-place] in the user's own socket, in place of the jewel there", async () => {
			// Prism of Belief, Brood Glisten, Megalomaniac.
			for (const nodeId of [15438, 33989, 50864]) {
				const got = row(boss, nodeId);
				expect(placeOf(got)).toEqual({
					nodeId: OWN,
					points: 0,
					replaces: "Heart of the Well",
				});
				expect(got.name).toContain("(replaces Heart of the Well)");
				expect(got.name).not.toContain("best socket");
				await same(
					boss,
					nodeId,
					user,
					socketed(user, OWN, jewelIn(guide, nodeId)),
				);
			}
		}, 300_000);

		test("[R-08-jewel-place] a jewel that grants sockets is measured with the guide's jewels in them", async () => {
			const voices = IN_VOICES.reduce(
				(xml, nodeId) => socketed(xml, nodeId, jewelIn(guide, nodeId)),
				socketed(user, OWN, jewelIn(guide, VOICES)),
			);
			await same(boss, VOICES, user, voices);
			expect(row(boss, VOICES).zero).toBe(false);
		}, 300_000);

		test("[R-08-jewel-place] in the nearest new socket, with its points, when the user's own is no gain", async () => {
			// Megalomaniac, Vivid Splinter.
			for (const nodeId of [50864, 23960]) {
				const got = row(mapping, nodeId);
				expect(placeOf(got)).toEqual({ nodeId: NEW, points: PATH.length });
				expect(got.name).toContain(`(${PATH.length} points to a new socket)`);
				const item = jewelIn(guide, nodeId);
				await same(
					mapping,
					nodeId,
					user,
					socketed(allocate(user, PATH), NEW, item),
				);
				const own = await impact(
					bench,
					mapping,
					user,
					socketed(user, OWN, item),
				);
				expect(
					Math.abs(own.dps) > Math.abs(own.ehp) ? own.dps : own.ehp,
				).toBeLessThan(0);
			}
		}, 300_000);

		test("[R-08-jewel-place] trying a jewel leaves the build as it was, so the next measurement starts clean", async () => {
			const buildId = await bench.load(user);
			for (const nodeId of [50864, 15438, 38296, 33989, 31683])
				for (const reach of [false, true]) {
					await host.call("jewelPlaces", {
						buildId,
						stat: "none",
						jewels: [{ id: "a", text: jewelIn(guide, nodeId), reach }],
					});
					// It checks the levels of every gem before and after itself, and throws when they differ.
					const { units } = await host.call<{ units: unknown[] }>(
						"loopMeasure",
						{
							buildId,
							xml: guide,
							stat: "none",
							units: [
								{
									id: "belt",
									kind: "item",
									slot: "Belt",
									guideText: itemIn(guide, "Belt"),
								},
							],
						},
					);
					expect(units, `${nodeId} ${reach}`).toHaveLength(1);
				}
		}, 300_000);

		test("[R-08-jewel-place] a user without a socket: one point away on F4", async () => {
			const g = xmlOf("F4/guide.txt");
			const u = xmlOf("F4/user.txt");
			const got = placeOf(row(f4, 29123));
			expect(got?.points).toBe(1);
			const nodeId = got?.nodeId ?? 0;
			await same(
				f4,
				29123,
				u,
				socketed(allocate(u, [nodeId]), nodeId, jewelIn(g, 29123)),
			);
		}, 180_000);

		test("[R-08-jewel-place] a socket behind a weapon-set branch costs the branch too, with normal points", async () => {
			// F5's user holds the four passives before socket 39047 in weapon set 3 only.
			const u = xmlOf("F5/user.txt");
			const text = jewelIn(xmlOf("F4/guide.txt"), 60028);
			const branch = [1169, 63813, 42026, 17999];
			expect(u).toMatch(/<WeaponSet3 nodes="[^"]*\b1169\b/);
			const keys = ["CombinedDPS", "TotalEHP"];
			const load = async (xml: string) =>
				bench.totals(await bench.load(xml), keys);
			const before = await load(u);
			const buildId = await bench.load(u);
			const { jewels } = await host.call<{
				jewels: {
					places: {
						nodeId: number;
						points: number;
						path: number[];
						dpsPct: number;
						ehpPct: number;
					}[];
				}[];
			}>("jewelPlaces", {
				buildId,
				stat: "CombinedDPS",
				jewels: [{ id: "a", text, reach: true }],
			});
			// The build is as it was: a second reading and the totals do not move.
			expect(await bench.totals(buildId, keys)).toEqual(before);
			const got = jewels[0]?.places.find((p) => p.nodeId === 39047);
			expect(got?.points).toBe(5);
			expect(got?.path.toSorted()).toEqual([...branch, 39047].toSorted());
			const inSocket = (xml: string) =>
				socketed(allocate(xml, [39047]), 39047, text);
			const real = await load(inSocket(promote(u, branch)));
			expect(got?.dpsPct).toBeCloseTo(
				pct(before.CombinedDPS ?? 0, real.CombinedDPS ?? 0),
				2,
			);
			expect(got?.ehpPct).toBeCloseTo(
				pct(before.TotalEHP ?? 0, real.TotalEHP ?? 0),
				2,
			);
			// With the socket's own point alone PoB drops it on load.
			expect(await load(inSocket(u))).toEqual(before);
			expect(real).not.toEqual(before);
		}, 180_000);

		test("[R-08-jewel-place] the Checklist unit says the same place and points at the same row", () => {
			const units = boss.units.filter(
				(u) => u.kind === "jewel" && u.guide !== null && u.user === null,
			);
			expect(units.length).toBeGreaterThan(5);
			for (const u of units) {
				if (u.kind !== "jewel") continue;
				const own = row(boss, u.nodeId);
				if (own.zero) continue;
				expect(u).toMatchObject({ measuredBy: "compare", rowKeys: [own.key] });
				expect(placeOf(u)).toEqual(placeOf(own));
			}
		});
	},
);
