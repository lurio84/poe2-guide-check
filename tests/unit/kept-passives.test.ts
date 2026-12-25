import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import { withoutReplacedRows } from "../../src/compare/loop-recovery.ts";
import type { LoopResult, Row } from "../../src/compare/types.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";

// R-08-kept-passives (spec/R-08-kept-passives.md) without the engine: which jewels are really taken out.

const SOCKET = 100;
const jewel = (name: string, ...lines: string[]): ItemFact => ({
	name,
	rarity: "UNIQUE",
	text: ["Rarity: UNIQUE", name, "Diamond", "Implicits: 0", ...lines].join(
		"\n",
	),
});
const PLAIN = jewel("Test Jewel", "1% increased Movement Speed");
const FROM_NOTHING = jewel(
	"From Nothing",
	"Passives in Radius of Eldritch Battery can be Allocated",
	"without being connected to your tree",
);
const SPLIT = jewel(
	"Split Personality",
	"Can Allocate Passive Skills from the Ranger's starting point",
);

const row: Row = {
	key: `jewel:${SOCKET}`,
	category: "Item",
	name: "Test Jewel",
	dps: 0,
	dpsPercent: 0,
	ehp: 0,
	ehpPercent: 0,
	zero: true,
	perPoint: null,
	ehpPerPoint: null,
};
const classify = (
	user: ItemFact,
	opts: {
		moved?: boolean;
		allocated?: boolean;
		loopResults?: LoopResult[];
	} = {},
) => {
	const unit: DiffUnit = {
		kind: "jewel",
		nodeId: SOCKET,
		user,
		guide: opts.moved ? user : PLAIN,
		sameName: opts.moved === true,
		...(opts.moved ? { guideNodeId: 200 } : {}),
	};
	return classifyUnits({
		units: [unit],
		rows: [row],
		weaponSetMapping: "identity",
		userFlags: userFlagsFor("identity", false),
		guideGroups: [],
		userAllocatedNodeIds: opts.allocated === false ? [] : [SOCKET],
		...(opts.loopResults ? { loopResults: opts.loopResults } : {}),
	});
};
const requestOf = (guide: ItemFact) => ({
	id: `jewel:${SOCKET}`,
	kind: "jewelset",
	entries: [{ nodeId: SOCKET, text: guide.text }],
});

describe("jewels that keep passives (R-08-kept-passives)", () => {
	test("[R-08-kept-passives] From Nothing and Split Personality are really taken out, moved copies too", () => {
		expect(classify(FROM_NOTHING).loopRequests).toEqual([requestOf(PLAIN)]);
		expect(classify(SPLIT).loopRequests).toEqual([requestOf(PLAIN)]);
		expect(classify(SPLIT, { moved: true }).loopRequests).toEqual([
			requestOf(SPLIT),
		]);
	});

	test("[R-08-kept-passives] any other jewel, or an unallocated socket, stays with Compare", () => {
		for (const { units, loopRequests } of [
			classify(PLAIN),
			classify(FROM_NOTHING, { allocated: false }),
		]) {
			expect(loopRequests).toEqual([]);
			expect(units[0]?.measuredBy).toBe("compare");
			expect(withoutReplacedRows([row], units)).toEqual([row]);
		}
	});

	test("[R-08-kept-passives] the loop's number replaces the row and names the passives", () => {
		const at = (lostPassives?: number) =>
			classify(FROM_NOTHING, {
				loopResults: [
					{
						id: `jewel:${SOCKET}`,
						dpsPct: -22,
						ehpPct: 0,
						...(lostPassives ? { lostPassives } : {}),
					},
				],
			}).units;
		expect(at(7)[0]).toMatchObject({
			measuredBy: "loop",
			dpsPct: -22,
			note: "7 passives depend on this jewel",
		});
		expect(at(1)[0]).toMatchObject({ note: "1 passive depends on this jewel" });
		expect(at()[0]).not.toHaveProperty("note");
		expect(withoutReplacedRows([row], at(7))).toEqual([]);
	});

	test("[R-08-weapon-pair] an off-hand that leaves with the jewel is named too", () => {
		const { units } = classify(FROM_NOTHING, {
			loopResults: [
				{
					id: `jewel:${SOCKET}`,
					dpsPct: -22,
					ehpPct: 0,
					lostPassives: 7,
					offHandNeeds: "Giant's Blood",
				},
			],
		});
		expect(units[0]).toMatchObject({
			note: "7 passives depend on this jewel",
			offHandNeeds: "Giant's Blood",
		});
	});
});
