import { describe, expect, test } from "vitest";
import {
	choosePlace,
	placeJewelRows,
	placeText,
} from "../../src/compare/jewel-places.ts";
import { INFINITE_DPS } from "../../src/compare/rows.ts";
import type { Row } from "../../src/compare/types.ts";

const at = (nodeId: number, dpsPct: number, ehpPct: number, points = 0) => ({
	nodeId,
	points,
	path: [],
	dps: dpsPct,
	dpsPct,
	ehp: ehpPct,
	ehpPct,
});

describe("which socket a guide jewel is measured in (R-08-jewel-place)", () => {
	test("[R-08-jewel-place] the best of the user's own sockets when it is a gain", () => {
		const own = [at(1, 3, 0), at(2, 5, -1), at(3, 4, -3)];
		expect(choosePlace(own, [at(9, 50, 0, 1)])?.nodeId).toBe(2);
	});

	test("[R-08-jewel-place] the nearest new socket when the own one is no gain and the new one is", () => {
		expect(choosePlace([at(1, -5, 1)], [at(9, 2, 0, 4)])?.nodeId).toBe(9);
		expect(choosePlace([], [at(8, 1, 0, 4), at(9, 2, 0, 4)])?.nodeId).toBe(9);
	});

	test("[R-08-jewel-place] no gain anywhere: the user's own socket; no socket at all: nothing", () => {
		expect(choosePlace([at(1, -5, 1)], [at(9, -2, 0, 4)])?.nodeId).toBe(1);
		expect(choosePlace([], [at(9, -2, 0, 4)])?.nodeId).toBe(9);
		expect(choosePlace([], [])).toBeUndefined();
	});

	test("[R-08-jewel-place] the place in words", () => {
		const place = (points: number, replaces?: string) =>
			placeText({ nodeId: 1, points, ...(replaces ? { replaces } : {}) });
		expect(place(0, "Heart of the Well")).toBe("replaces Heart of the Well");
		expect(place(0)).toBe("in your empty socket");
		expect(place(1)).toBe("1 point to a new socket");
		expect(place(4)).toBe("4 points to a new socket");
	});
});

describe("the row of a jewel measured in the player's socket (R-08-jewel-place)", () => {
	type Input = Parameters<typeof placeJewelRows>[0];
	const LEAVES = "your off-hand leaves too: it needs Giant's Blood";
	const compareRow = {
		key: "jewel:9",
		category: "Item",
		name: "New Jewel, Socket (best socket)",
		dps: 5,
		dpsPercent: 5,
		ehp: 0,
		ehpPercent: 0,
		zero: false,
		flags: [LEAVES],
	} as unknown as Row;
	const placedAs = async (place: object) => {
		const { rows } = await placeJewelRows({
			engine: {
				call: async () => ({
					jewels: [{ id: "jewel:9", places: [{ ...at(1, 10, 2), ...place }] }],
				}),
			},
			userId: 1,
			dpsStat: "TotalDPS",
			rows: [compareRow],
			guideItems: { jewels: [{ nodeId: 9, item: { raw: "New Jewel" } }] },
			userItems: { jewels: [], sockets: [{ nodeId: 1 }] },
			run: async (
				asks: never[],
				call: (left: never[]) => Promise<{ units: unknown[] }>,
			) => (await call(asks)).units,
			ehpContext: undefined,
		} as unknown as Input);
		return rows[0];
	};

	test("[R-08-weapon-pair] the flags are the ones of that socket, not of the best one", async () => {
		expect((await placedAs({}))?.flags).toBeUndefined();
		expect((await placedAs({ offHandNeeds: "Giant's Blood" }))?.flags).toEqual([
			LEAVES,
		]);
		const skill = { before: { gem: "Comet" }, after: { gem: "Arc" } };
		expect((await placedAs({ mainSkillChange: skill }))?.flags).toEqual([
			"main skill changed: Comet -> Arc",
		]);
	});

	test("[R-17t] an infinite DPS there is not measured, never a zero row", async () => {
		const row = await placedAs({ dps: null, dpsPct: null, ehp: 0, ehpPct: 0 });
		expect(row?.flags).toEqual([INFINITE_DPS]);
		expect(row?.zero).toBe(false);
	});
});
