import { describe, expect, test } from "vitest";
import {
	lostQuestRewards,
	lostSpirit,
} from "../../src/compare/lost-quest-rewards.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import {
	lostQuestWarnings,
	overSpirit,
} from "../../src/report/lost-quest-rewards.ts";

// R-35b (spec/R-35.md): quest rewards an older Path of Building kept in its config, by the config keys of its
// Data/QuestRewards.lua before commit a8875656; the pinned version reads tree nodes instead.
const xml = (spirit?: number) =>
	`<PathOfBuilding2><Build level="90">${spirit === undefined ? "" : `<PlayerStat stat="Spirit" value="${spirit}"/>`}</Build></PathOfBuilding2>`;
const FIXED = [
	"questAct 1ClearfellBeira",
	"questAct 1FreythornKing In The Mists",
	"questAct 1Ogham ManorCandlemass",
	"questAct 2Spires of DesharSisters of Garukhan Shrine",
	"questAct 3Azak BogIgnagduk",
	"questAct 3Jiquani's MachinariumBlackjaw",
	"questAct 4Eye of HinekoraSilent Hall",
	"questInterlude 2Khari CrossingMolten Shrine",
	"questInterlude 3Kriar VillageLythara",
];
const ALL_FIXED = [
	"+100 Spirit",
	"+10% to Fire, Cold and Lightning Resistance",
	"+20 to maximum Life",
	"5% increased maximum Life and Mana",
];
const off = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, false]));

describe("quest rewards lost on load (R-35b)", () => {
	test("[R-35b] an older save that left them at their default lost all nine, and its chosen ones", () => {
		expect(
			lostQuestRewards(xml(180), {
				inputs: {
					"questAct 2Valley of the TitansMedallion":
						"30% increased Charm Charges Gained\n\t+1 Charm Slot",
					"questAct 4Halls Of The DeadTawhoa's Test": "None",
				},
				spirit: 80,
				nodes: 0,
			}),
		).toEqual({
			fixed: ALL_FIXED,
			chosen: ["30% increased Charm Charges Gained, +1 Charm Slot"],
		});
	});

	test("[R-35b] a reward the player had unticked is not named", () => {
		expect(
			lostQuestRewards(xml(30), {
				inputs: off(FIXED.filter((k) => !k.includes("Ignagduk"))),
				spirit: 0,
				nodes: 0,
			}),
		).toEqual({ fixed: ["+30 Spirit"], chosen: [] });
	});

	test("[R-35b] nothing when nothing was lost, or it cannot be shown", () => {
		const cases = {
			"all unticked, 1 to 0 Spirit": [
				xml(1),
				{ inputs: off(FIXED), spirit: 0, nodes: 0 },
			],
			"saved again by the pinned version": [
				xml(80),
				{ inputs: {}, spirit: 80, nodes: 0 },
			],
			"less Spirit lost than the rewards give": [
				xml(110),
				{ inputs: {}, spirit: 80, nodes: 0 },
			],
			"quest nodes allocated in the tree": [
				xml(180),
				{ inputs: {}, spirit: 80, nodes: 3 },
			],
			"no saved Spirit": [xml(), { inputs: {}, spirit: 0, nodes: 0 }],
		} as const;
		for (const [name, [x, loaded]] of Object.entries(cases))
			expect(lostQuestRewards(x, loaded), name).toBeUndefined();
	});

	test("[R-35b] one line per side, with three chosen rewards named at most", () => {
		expect(
			lostQuestWarnings({
				guide: { fixed: ["+30 Spirit"], chosen: [] },
				user: { fixed: ALL_FIXED, chosen: ["A", "B", "C", "D", "E"] },
			}),
		).toEqual([
			"Guide build: an older Path of Building saved this code, and the current one drops its quest rewards: +30 Spirit. Measured without them. A preset adds them back to both builds.",
			"Your build: an older Path of Building saved this code, and the current one drops its quest rewards: +100 Spirit; +10% to Fire, Cold and Lightning Resistance; +20 to maximum Life; 5% increased maximum Life and Mana; and 5 chosen ones (A; B; C; 2 more). Measured without them. A preset adds them back to both builds, except the chosen ones.",
		]);
		expect(lostQuestWarnings(undefined)).toEqual([]);
	});

	test("[R-35b] the chosen rewards named: one, two, three and more", () => {
		const one = (chosen: string[]) =>
			lostQuestWarnings({ user: { fixed: ["+30 Spirit"], chosen } });
		const start =
			"Your build: an older Path of Building saved this code, and the current one drops its quest rewards: +30 Spirit; and ";
		const end =
			". Measured without them. A preset adds them back to both builds, except the chosen ones.";
		expect(one(["A"])).toEqual([`${start}1 chosen one (A)${end}`]);
		expect(one(["A", "B"])).toEqual([`${start}2 chosen ones (A; B)${end}`]);
		expect(one(["A", "B", "C"])).toEqual([
			`${start}3 chosen ones (A; B; C)${end}`,
		]);
	});

	test("[R-35b] a side is over its Spirit only by what the lost rewards do not explain", () => {
		const lost = (fixed: string[]) => ({ fixed, chosen: [] });
		expect(lostSpirit(lost(ALL_FIXED))).toBe(100);
		expect(lostSpirit(undefined)).toBe(0);
		const side = (unreserved: number) => ({ unreserved });
		const over = (
			guide: number,
			user: number,
			lostQuestRewards?: CompareReport["lostQuestRewards"],
		) =>
			overSpirit({
				spirit: { guide: side(guide), user: side(user) },
				lostQuestRewards,
			} as CompareReport);
		expect(over(-100, -1)).toEqual({ guide: true, user: true });
		expect(over(-100, -1, { guide: lost(ALL_FIXED) })).toEqual({
			guide: false,
			user: true,
		});
		expect(over(-101, -100, { user: lost(ALL_FIXED) })).toEqual({
			guide: true,
			user: false,
		});
		// a real guide: 245 reserved, 30 left of its 130
		expect(over(-215, 0, { guide: lost(ALL_FIXED) })).toEqual({
			guide: true,
			user: false,
		});
	});
});
