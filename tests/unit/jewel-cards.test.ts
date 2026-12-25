import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { remarks, render } from "../engine/_cards.ts";

// R-11-path (spec/R-11.md): what a guide jewel in a new socket costs, and two jewels measured in the same socket.

type Place = { nodeId: number; points: number; replaces?: string };

const jewel = (nodeId: number, name: string, dps: number, place?: Place) => ({
	unit: {
		kind: "jewel",
		nodeId,
		user: null,
		guide: { name, rarity: "UNIQUE", text: `Rarity: UNIQUE\n${name}\nDiamond` },
		sameName: false,
		measuredBy: "compare",
		rowKeys: [`jewel:${nodeId}`],
		...(place ? { place } : {}),
	} as unknown as ClassifiedUnit,
	row: {
		key: `jewel:${nodeId}`,
		category: "Item",
		name: `${name}, Diamond, Socket`,
		dps,
		dpsPercent: dps,
		ehp: 0,
		ehpPercent: 0,
		perPoint: null,
		ehpPerPoint: null,
		zero: false,
		...(place ? { place } : {}),
	},
});

const cards = (jewels: readonly ReturnType<typeof jewel>[]) => {
	const out = render({
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
			user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		},
		dpsComparable: true,
		config: [],
		units: jewels.map((j) => j.unit),
		rows: jewels.map((j) => j.row),
		unmappedRows: [],
	} as unknown as CompareReport);
	return jewels.map((j) =>
		remarks(out.card(j.row.key)).filter((l) => /^(Cost|Same socket):/.test(l)),
	);
};
const cost = (points: string) =>
	`Cost: ${points}. If you have none free, you have to give up others, and what you lose with those is not counted here.`;
const same = (other: string) =>
	`Same socket: the card of ${other} uses it too, so only one of the two fits there.`;

describe("cards of jewels (R-11-path)", () => {
	test("[R-11-path] a jewel in a new socket says what the socket costs; one in a socket the player has does not", () => {
		expect(
			cards([
				jewel(1, "Heart of the Well", 9, { nodeId: 50, points: 5 }),
				jewel(2, "Megalomaniac", 7, { nodeId: 51, points: 1 }),
				jewel(3, "Prism of Belief", 5, {
					nodeId: 52,
					points: 0,
					replaces: "Foe Spark",
				}),
			]),
		).toEqual([[cost("5 passive points")], [cost("1 passive point")], []]);
	});

	test("[R-11-path] of two jewels measured in the same socket, the lower card says that only one fits", () => {
		expect(
			cards([
				jewel(1, "Heart of the Well", 9, { nodeId: 50, points: 5 }),
				jewel(2, "Pale Sovereign's Demand", 7, { nodeId: 50, points: 5 }),
			]),
		).toEqual([
			[cost("5 passive points")],
			[cost("5 passive points"), same("Heart of the Well")],
		]);
	});

	test("[R-11-path] the socket of the guide's own jewel counts too, and a loss says nothing", () => {
		const place = { nodeId: 1, points: 0, replaces: "Foe Spark" };
		expect(
			cards([
				jewel(1, "Gale Wisdom", 9),
				jewel(2, "Entropy Breath", 7, place),
				jewel(3, "Soul Wound", -5, place),
			]),
		).toEqual([[], [same("Gale Wisdom")], []]);
	});
});
