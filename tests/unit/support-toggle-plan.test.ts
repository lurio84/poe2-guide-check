import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import {
	dropDisabledOnlyGroupRows,
	flagIllegalSupportRows,
} from "../../src/compare/rows.ts";
import type {
	CompareReport,
	LoopResult,
	Row,
} from "../../src/compare/types.ts";
import { diffSkills } from "../../src/diff/skills.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";

// R-08-toggle: which op each enabled/disabled support goes to, and the socket count. No engine: the numbers
// PoB gives are in tests/engine/support-toggle.test.ts.

const FLAGS = userFlagsFor("identity", false);
const gem = (name: string, enabled = true, support = true): GemFact => ({
	skillId: `${name}Id`,
	name,
	support,
	enabled,
	level: 1,
	corruptLevel: 0,
	quality: 0,
});
const off = (name: string) => gem(name, false);
const group = (...gems: GemFact[]): SkillGroupFact => ({
	label: null,
	source: null,
	set1: true,
	set2: true,
	enabled: true,
	gems: [gem("Spark", true, false), ...gems],
});
const row = (key: string, dpsPercent = 10): Row => ({
	key,
	category: key.startsWith("group:") ? "Skill gem" : "Support gem",
	name: key.split(":").at(-1) ?? "",
	dps: dpsPercent,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

/** The plan for a pair of groups; with `measured`, every request has a result. */
function plan(
	guide: SkillGroupFact,
	user: SkillGroupFact,
	opts: {
		rows?: Row[];
		measured?: boolean;
		mainGroup?: number;
		result?: number;
	} = {},
) {
	const input = {
		units: diffSkills({ groups: [guide] }, { groups: [user] }),
		rows: opts.rows ?? [],
		weaponSetMapping: "identity" as const,
		userFlags: FLAGS,
		guideGroups: [guide],
		userGroups: [user],
		userMainGroup: opts.mainGroup ?? 1,
	};
	const { loopRequests } = classifyUnits(input);
	const loopResults: LoopResult[] = loopRequests.map((r) => ({
		id: r.id,
		dpsPct: opts.result ?? 5,
		ehpPct: 0,
	}));
	const { units } = classifyUnits(
		opts.measured ? { ...input, loopResults } : input,
	);
	return { units, requests: loopRequests };
}
const rankedOf = (units: CompareReport["units"], rows: Row[]) => {
	const skill = { group: 1, gem: "Spark", CombinedDPS: 1 };
	return buildRankedDifferences({
		basis: { config: "", preset: "none", configSetId: {} },
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill, user: skill },
		config: [],
		units,
		rows,
		unmappedRows: [],
	} as unknown as CompareReport);
};
const ref = (index: number, name: string) => ({
	index,
	userSkillId: `${name}Id`,
	userNameSpec: name,
});
const guideRef = (guideGem: number, name: string) => ({
	guideGroup: 1,
	guideGem,
	guideSkillId: `${name}Id`,
	guideNameSpec: name,
});

describe("[R-08-toggle] planning supports one side has disabled", () => {
	test("[R-08-toggle] a support only the user has disabled is switched on by its index in the user's group", () => {
		const { requests } = plan(
			group(gem("A"), gem("B")),
			group(gem("B"), off("A")),
		);
		expect(requests).toEqual([
			{
				id: "gem-enable:1:AId#1",
				kind: "gem",
				ops: [
					{
						kind: "gemSupportSetSwap",
						group: 1,
						removes: [],
						adds: [],
						enables: [ref(3, "A")],
					},
				],
			},
		]);
	});

	test("[R-08-toggle] with one removal it is a swap, with a guide-only support too a set swap", () => {
		const swap = plan(group(gem("A")), group(off("A"), gem("B")));
		expect(swap.requests).toEqual([
			{
				id: "gem-swap:1:BId#1->AId#1",
				kind: "gem",
				ops: [
					{
						kind: "gemSupportSetSwap",
						group: 1,
						removes: [ref(3, "B")],
						adds: [],
						enables: [ref(2, "A")],
					},
				],
			},
		]);
		const set = plan(group(gem("A"), gem("C")), group(off("A"), gem("B")));
		expect(set.requests).toEqual([
			{
				id: "gem-set-swap:1:BId#1->AId#1+CId#1",
				kind: "gem",
				ops: [
					{
						kind: "gemSupportSetSwap",
						group: 1,
						removes: [ref(3, "B")],
						adds: [guideRef(3, "C")],
						enables: [ref(2, "A")],
					},
				],
			},
		]);
	});

	test("[R-08-toggle] a support the guide has disabled is a removal: replaced by the guide's gem, alone not measured", () => {
		const swap = plan(group(off("A"), gem("B")), group(gem("A")));
		expect(swap.requests).toMatchObject([
			{
				id: "gem-swap:1:AId#1->BId#1",
				ops: [{ kind: "gemReplace", index: 2, guideGem: 3 }],
			},
		]);
		const alone = plan(group(off("A")), group(gem("A")));
		expect(alone.requests).toEqual([]);
		expect(alone.units).toMatchObject([
			{ op: "toggle", measuredBy: "none", reason: "other" },
		]);
	});

	test("[R-08-toggle] a one-sided disabled support plans nothing and joins no swap", () => {
		const { requests, units } = plan(
			group(gem("A"), off("G")),
			group(off("U"), gem("B")),
		);
		expect(requests.map((r) => r.id)).toEqual(["gem-swap:1:BId#1->AId#1"]);
		const noted = units.flatMap((u) =>
			u.kind === "support" && u.measuredBy === "none" && u.reason === "other"
				? [[u.name, u.note]]
				: [],
		);
		expect(noted).toEqual([
			["U", expect.stringContaining("yours is disabled")],
			["G", expect.stringContaining("the guide has it disabled")],
		]);
	});

	test("[R-08-toggle] two copies of one gem get distinct requests", () => {
		const { requests } = plan(
			group(gem("A"), gem("A")),
			group(off("A"), off("A")),
		);
		expect(requests.map((r) => r.id)).toEqual([
			"gem-enable:1:AId#1",
			"gem-enable:1:AId#2",
		]);
	});

	test("[R-08-toggle] copies of one support pair by what is enabled, so no gem is swapped for itself", () => {
		const on = gem("A");
		const same = [
			[[on], [off("A"), on]],
			[[off("A"), on], [on]],
			[
				[on, off("A")],
				[off("A"), on],
			],
		] as const;
		for (const [guide, user] of same) {
			const { requests, units } = plan(group(...guide), group(...user));
			expect(requests).toEqual([]);
			for (const u of units) expect(u.measuredBy).toBe("none");
		}
		// The user's own disabled copy is switched on, whichever copy the guide has enabled.
		const { requests } = plan(group(off("A"), on), group(off("A")));
		expect(requests.map((r) => r.id)).toEqual(["gem-enable:1:AId#1"]);
	});
});

describe("[R-08-toggle] socket count and Compare rows", () => {
	const five = ["A", "B", "C", "D", "E"].map((n) => gem(n));
	const four = five.slice(0, 4);

	test("[R-08-toggle] a support row is illegal at five enabled supports, not at four and a disabled one", () => {
		const illegal = (user: SkillGroupFact) =>
			flagIllegalSupportRows(
				[row("support:1:Z")],
				[group(...five, gem("Z"))],
				[user],
				FLAGS,
			)[0]?.illegal;
		expect(illegal(group(...five))).toBe(true);
		expect(illegal(group(...four, off("E")))).toBeUndefined();
	});

	test("[R-08-toggle] switching on a sixth support is flagged illegal, a fifth is not", () => {
		const enable = (supports: GemFact[]) =>
			plan(group(...supports, gem("Z")), group(...supports, off("Z")), {
				measured: true,
			}).units[0];
		expect(enable(five)).toMatchObject({
			measuredBy: "loop",
			flags: ["illegal"],
		});
		expect(enable(four)).not.toHaveProperty("flags");
	});

	test("[R-08-toggle] a group row that exists only for a disabled gem is dropped, any other stays", () => {
		const kept = (guide: SkillGroupFact, user: SkillGroupFact) =>
			dropDisabledOnlyGroupRows([row("group:1")], [guide], [user], FLAGS)
				.length;
		expect(kept(group(gem("A"), off("Z")), group(gem("A")))).toBe(0);
		expect(kept(group(gem("A")), group(off("Z"), gem("A")))).toBe(0);
		expect(kept(group(gem("A")), group(gem("A"), gem("B")))).toBe(1);
		expect(kept(group(gem("A"), off("Z")), group(off("A")))).toBe(1);
	});

	test("[R-08-toggle] a group row stays when the groups differ in on/off or weapon sets", () => {
		const same = group(gem("A"));
		const spare = group(gem("A"), off("Z"));
		const count = (user: SkillGroupFact, flags = FLAGS) =>
			dropDisabledOnlyGroupRows([row("group:1")], [same], [user], flags).length;
		expect(count(spare)).toBe(0);
		expect(count({ ...spare, enabled: false })).toBe(1);
		expect(count({ ...spare, set2: false })).toBe(1);
		// The user's set 2 is the guide's set 1.
		const swapped = userFlagsFor("swapped", false);
		const oneSet = { ...same, set2: false };
		const other = { ...spare, set1: false };
		expect(
			dropDisabledOnlyGroupRows([row("group:1")], [oneSet], [other], swapped),
		).toEqual([]);
	});

	// The guard: a row left out is 0 / 0, or a ranked unit carries it, or the pair has no counted difference.
	const spark = (...gems: GemFact[]) => group(...gems);
	test.each<[string, SkillGroupFact, SkillGroupFact, string[]]>([
		["disabled in the user's", spark(gem("A")), spark(off("A")), []],
		["in a swap", spark(gem("A")), spark(off("A"), gem("B")), []],
		["in a set swap", spark(gem("A"), gem("C")), spark(off("A"), gem("B")), []],
		["disabled in the guide's", spark(off("A")), spark(gem("A")), []],
		[
			"the user's spare",
			spark(gem("A")),
			spark(gem("A"), off("Z")),
			["group:1"],
		],
		[
			"the guide's spare",
			spark(gem("A"), off("Z")),
			spark(gem("A")),
			["group:1"],
		],
		[
			"a spare in a group the user has disabled",
			spark(gem("A")),
			{ ...spark(gem("A"), off("Z")), enabled: false },
			[],
		],
		[
			"a spare in a group of another weapon set",
			spark(gem("A")),
			{ ...spark(gem("A"), off("Z")), set1: false },
			[],
		],
	])(
		"[R-08-toggle] no nonzero row is lost: %s",
		(_n, guide, user, noDifference) => {
			for (const mainGroup of [1, 2])
				for (const result of [5, 0]) {
					const raw = [
						row("group:1", 40),
						row("support:1:A", 30),
						row("support:1:C", 20),
					];
					const rows = dropDisabledOnlyGroupRows(raw, [guide], [user], FLAGS);
					const { units } = plan(guide, user, {
						rows,
						measured: true,
						mainGroup,
						result,
					});
					const ranked = rankedOf(units, rows);
					const carried = ranked.some((e) => e.source === "loop")
						? units.flatMap((u) =>
								u.measuredBy === "loop" ? (u.rowKeys ?? []) : [],
							)
						: [];
					const lost = raw
						.map((r) => r.key)
						.filter(
							(k) => !ranked.some((e) => e.key === k) && !carried.includes(k),
						);
					expect(lost).toEqual(noDifference);
					// Another group's change is never the toggle's: its support row is always ranked.
					expect(ranked.map((e) => e.key)).toContain("support:1:A");
				}
		},
	);
});
