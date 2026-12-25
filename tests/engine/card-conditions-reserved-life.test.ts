import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import type { PresetConfig } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { addMod } from "./_item-edits.ts";

// R-11i (spec/R-11.md): the enemy's reserved Life. The other cards are in card-conditions.test.ts; together they were
// the longest file of the suite. Oracle: the edited build XML loaded fresh, under the same profile values, before and
// after the change written by hand into the XML.
const read = (f: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));
const okVersion: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

/** Replaces text once; the fixture must hold it. */
const swap = (xml: string, from: string, to: string) => {
	if (!xml.includes(from)) throw new Error(`not in the XML: ${from}`);
	return xml.replace(from, () => to);
};

const itemOf = (xml: string, slot: string) => {
	const id = new RegExp(`<Slot itemId="(\\d+)"[^>]*name="${slot}"`).exec(
		xml,
	)?.[1];
	const item = new RegExp(`<Item id="${id}">[\\s\\S]*?</Item>`).exec(xml)?.[0];
	if (!item) throw new Error(`no ${slot}`);
	return item;
};

describe("a card's number under the conditions its own change names (R-10d)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const stats = async (xml: string, values: PresetConfig) => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml,
			name: "oracle",
		});
		await host.call("mutate", {
			buildId,
			kind: "configBatch",
			reset: true,
			values,
			questNodes: true,
			customMods: [],
			flasksAndCharms: "all",
		});
		const { output } = await host.call<{ output: Record<string, number> }>(
			"calc",
			{ buildId, keys: ["TotalDPS", "CombinedDPS", "CullingDPS", "FullDPS"] },
		);
		return output;
	};
	const userValues = (r: CompareReport): PresetConfig => {
		if (!r.realisticConfig) throw new Error("no realistic profile");
		return r.realisticConfig.user.values as PresetConfig;
	};

	// PoB2 multiplies Combined DPS by 100 / (100 - the Life % the enemy has reserved) (CalcOffence.lua:4397, :6983-6986 at 60e8e7c4).
	// Blood Price's line, on the guide's amulet of F5 and on the player's gloves. Oracle: the same swap without the line.
	test.each([
		["guide", "Amulet", 10, "Partly"],
		["user", "Gloves", 15, "Mostly"],
	] as const)(
		"[R-11i] F5, enemy Life reserved by the %s's %s: the card says what is left without it",
		async (side, slot, reserved, share) => {
			const line = `Enemies in your Presence have at least ${reserved}% of Life Reserved`;
			const [guide, user] = [read("F5", "guide"), read("F5", "user")];
			const idOf = (xml: string) =>
				Number(/<Item id="(\d+)">/.exec(itemOf(xml, slot))?.[1]);
			const withLine = (xml: string) => addMod(xml, idOf(xml), line);
			const guideLine = side === "guide" ? withLine(guide) : guide;
			const userLine = side === "user" ? withLine(user) : user;
			const report = await compareReport(host, guideLine, userLine, {
				preset: "pinnacle-boss",
			});
			expect(report.dpsStat).toBe("CombinedDPS");
			const values = userValues(report);
			const change = async (mine: string, theirs: string) => {
				const item = itemOf(theirs, slot).replace(
					/<Item id="\d+">/,
					`<Item id="${idOf(mine)}">`,
				);
				const before = await stats(mine, values);
				const after = await stats(swap(mine, itemOf(mine, slot), item), values);
				return (
					((after.CombinedDPS as number) / (before.CombinedDPS as number) - 1) *
					100
				);
			};
			const free = await change(user, guide);
			const full = buildFullReport(report, okVersion);
			const card = [...full.topDifferences, ...(full.keepYours ?? [])].find(
				(e) => e.key === `slot:${slot}`,
			);
			expect(card?.dpsPercent).toBeCloseTo(
				await change(userLine, guideLine),
				6,
			);
			const checks = report.cardChecks?.filter(
				(c) => c.dpsWithoutReservation !== undefined,
			);
			expect(checks?.map((c) => c.key)).toEqual([`slot:${slot}`]);
			expect(checks?.[0]?.dpsWithoutReservation).toBeCloseTo(free, 6);
			expect(renderMarkdown(full)).toContain(
				`   - ${share} enemy Life reservation: Path of Building counts the Life enemies have reserved as extra DPS. Without that part: DPS ${free >= 0 ? "+" : ""}${free.toFixed(1)} %\n`,
			);
		},
		300_000,
	);

	// Voices gives sockets of its own, so its loop unit makes PoB2 number the sockets: the row is "Voices, Sapphire, Socket"
	// the first time and "Voices, Sapphire, Socket #1" the second.
	test("[R-11i] F5, a jewel whose socket gets a number in between: the card's second number is its own, not 0", async () => {
		const jewelId = (xml: string) =>
			/itemId="(\d+)"/.exec(
				/<Socket [^>]*nodeId="11753"[^>]*>/.exec(xml)?.[0] ?? "",
			)?.[1] as string;
		const byId = (xml: string, id: string) =>
			new RegExp(`<Item id="${id}">[\\s\\S]*?</Item>`).exec(xml)?.[0] as string;
		const own = /Allocates \d Sinister Jewel sockets/;
		const voices = read("F6", "guide")
			.match(/<Item id="\d+">[\s\S]*?<\/Item>/g)
			?.find((i) => own.test(i)) as string;
		const withVoices = (xml: string, lines: string) => {
			const id = jewelId(xml);
			const item = voices
				.replace(/<Item id="\d+">/, `<Item id="${id}">`)
				.replace(own, (m) => `${m}\n150% increased Damage${lines}`);
			return swap(xml, byId(xml, id), item);
		};
		const line =
			"\nEnemies in your Presence have at least 10% of Life Reserved";
		const [guide, user] = [read("F5", "guide"), read("F5", "user")];
		const report = await compareReport(host, withVoices(guide, line), user, {
			preset: "pinnacle-boss",
		});
		const values = userValues(report);
		const dps = async (xml: string) =>
			(await stats(xml, values)).CombinedDPS as number;
		const before = await dps(user);
		const change = async (lines: string) =>
			((await dps(withVoices(user, lines))) / before - 1) * 100;
		const row = report.rows.find((r) => r.key === "jewel:11753");
		expect(row?.dpsPercent).toBeCloseTo(await change(line), 6);
		const check = report.cardChecks?.find((c) => c.key === "jewel:11753");
		expect(check?.dpsWithoutReservation).toBeCloseTo(await change(""), 6);
	}, 300_000);
});
