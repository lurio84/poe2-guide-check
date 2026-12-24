import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import type { LoopResult, Row } from "../../src/compare/types.ts";
import { diffSkills } from "../../src/diff/skills.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { ART_JS } from "../../src/report/html-art-script.ts";

// R-08-group-toggle and R-17s: which requests and claims a group one side has off, and a `support:` row, lead to.
// No engine: PoB's numbers are in tests/engine/skill-group-toggle.test.ts and support-rows-group.test.ts.

const gem = (name: string, enabled = true, support = false): GemFact => ({
	skillId: `${name}Id`,
	name,
	support,
	enabled,
	level: 1,
	corruptLevel: 0,
	quality: 0,
});
const sup = (name: string, enabled = true) => gem(name, enabled, true);
const group = (gems: GemFact[], enabled = true): SkillGroupFact => ({
	label: null,
	source: null,
	set1: true,
	set2: true,
	enabled,
	gems,
});
const MAIN = group([gem("Spark")]);
const row = (key: string): Row => ({
	key,
	category: "Support gem",
	name: key.split(":").at(-1) ?? "",
	dps: 10,
	dpsPercent: 10,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

/** Classifies `guide` and `user` as each build's second group; the first one is the main skill of both. */
function plan(
	guide: SkillGroupFact,
	user: SkillGroupFact,
	opts: {
		rows?: Row[];
		result?: Partial<LoopResult> & { spiritOver?: number };
		mainGroup?: number;
	} = {},
) {
	const input = {
		units: diffSkills({ groups: [MAIN, guide] }, { groups: [MAIN, user] }),
		rows: opts.rows ?? [],
		weaponSetMapping: "identity" as const,
		userFlags: userFlagsFor("identity", false),
		guideGroups: [MAIN, guide],
		userGroups: [MAIN, user],
		userMainGroup: opts.mainGroup ?? 1,
	};
	const { loopRequests } = classifyUnits(input);
	const loopResults = loopRequests.map((r) => ({
		id: r.id,
		dpsPct: 5,
		ehpPct: 0,
		...opts.result,
	}));
	return {
		requests: loopRequests,
		...classifyUnits({ ...input, loopResults }),
	};
}
const enables = (...gems: [index: number, name: string][]) => ({
	kind: "gemSupportSetSwap",
	group: 2,
	removes: [],
	adds: [],
	enables: gems.map(([index, name]) => ({
		index,
		userSkillId: `${name}Id`,
		userNameSpec: name,
	})),
});
const SWITCH = { kind: "groupEnable", group: 2 };

describe("[R-08-group-toggle] planning a group one side has off", () => {
	const on = group([gem("Buff"), sup("A")]);

	test.fails.each([
		["its switch", group([gem("Buff"), sup("A")], false), [SWITCH]],
		["its gem", group([gem("Buff", false), sup("A")]), [enables([1, "Buff"])]],
		[
			"both",
			group([gem("Buff", false), sup("A")], false),
			[SWITCH, enables([1, "Buff"])],
		],
	])(
		"[R-08-group-toggle] the user has %s off: one unit, one request on the user's own group",
		(_what, user, ops) => {
			const { units, requests } = plan(on, user);
			expect(requests).toEqual([
				{ id: "group-enable:2", kind: "gem", ops, spirit: true },
			]);
			expect(units).toMatchObject([
				{
					kind: "skill-group",
					op: "toggle",
					name: "Buff",
					measuredBy: "loop",
					dpsPct: 5,
				},
			]);
		},
	);

	test.fails.each([
		["its switch", group([gem("Buff"), sup("A")], false)],
		["its gem", group([gem("Buff", false), sup("A")])],
	])(
		"[R-08-group-toggle] the guide has %s off: the user's group is switched off",
		(_what, guide) => {
			const { units, requests } = plan(guide, on);
			expect(requests).toEqual([
				{ id: "group-disable:2", kind: "group-disable", group: 2 },
			]);
			expect(units).toMatchObject([
				{ kind: "skill-group", op: "toggle", measuredBy: "loop" },
			]);
		},
	);

	test.fails("[R-08-group-toggle] both sides off, by the switch or by the gem, is no difference to measure", () => {
		const { units, requests } = plan(
			group([gem("Buff"), sup("A")], false),
			group([gem("Buff", false), sup("A")]),
		);
		expect(requests).toEqual([]);
		expect(units.filter((u) => u.kind === "skill-group")).toEqual([]);
	});

	test.fails("[R-08-group-toggle] only as many copies of an active gem are switched on as the guide has on", () => {
		const { requests } = plan(
			group([gem("Aura"), gem("Curse"), gem("Curse", false)]),
			group([gem("Aura", false), gem("Curse", false), gem("Curse", false)]),
		);
		expect(requests).toMatchObject([
			{ ops: [enables([1, "Aura"], [2, "Curse"])] },
		]);
	});

	test.fails("[R-08-group-toggle] an active gem that differs the other way keeps its own unit", () => {
		const { units, requests } = plan(
			group([gem("Aura"), gem("Curse", false)]),
			group([gem("Aura"), gem("Curse")], false),
		);
		expect(requests).toMatchObject([{ ops: [SWITCH] }]);
		expect(units.map((u) => [u.kind, "name" in u ? u.name : ""])).toEqual([
			["skill-group", "Aura"],
			["support", "Curse"],
		]);
	});

	test.fails("[R-08-group-toggle] while the user's group is off its supports and levels ask for nothing", () => {
		const guide = group([{ ...gem("Buff"), level: 20 }, sup("A"), sup("B")]);
		for (const user of [
			group([gem("Buff"), sup("C")], false),
			group([gem("Buff", false), sup("C")]),
		]) {
			const { units, requests } = plan(guide, user);
			expect(requests.map((r) => r.id)).toEqual(["group-enable:2"]);
			for (const u of units.filter((x) => x.kind !== "skill-group"))
				expect(u).toMatchObject({
					measuredBy: "none",
					note: "your skill is disabled, so this changes nothing until you switch it on",
				});
		}
	});

	test.fails("[R-08-group-toggle] the main skill's group has no number; with its gem off the unit says why", () => {
		const off = plan(on, group([gem("Buff"), sup("A")], false), {
			mainGroup: 2,
		});
		expect(off.requests).toEqual([]);
		expect(off.units).toMatchObject([
			{ measuredBy: "none", reason: "main-group" },
		]);
		const gemOff = plan(on, group([gem("Buff", false), sup("A")]), {
			mainGroup: 2,
		});
		expect(gemOff.requests).toEqual([]);
		expect(gemOff.units).toMatchObject([
			{
				measuredBy: "none",
				note: expect.stringContaining("your main skill is disabled"),
			},
		]);
	});

	test.fails("[R-08-group-toggle] the Spirit warning says how far over, and only when the loop reports it", () => {
		const user = group([gem("Buff"), sup("A")], false);
		expect(plan(on, user).units[0]).not.toHaveProperty("flags");
		expect(
			plan(on, user, { result: { spiritOver: 25 } }).units[0],
		).toMatchObject({
			flags: ["switching it on puts you 25 Spirit over your limit"],
		});
	});

	test.fails("[R-08-group-toggle] the unit claims the pair's group row", () => {
		const user = group([gem("Buff"), sup("A"), sup("B", false)], false);
		const { units, unmappedRows } = plan(on, user, { rows: [row("group:2")] });
		expect(units[0]).toMatchObject({ rowKeys: ["group:2"] });
		expect(unmappedRows).toEqual([]);
	});
});

describe("[R-08-group-toggle] the HTML card", () => {
	type El = { text: string; append: (...xs: (El | string)[]) => void };
	const el = (): El => ({
		text: "",
		append(...xs) {
			for (const x of xs) this.text += typeof x === "string" ? x : x.text;
		},
	});
	/** The text the page's own script puts on the Guide side of a paired group's card. */
	const guideSide = (group: string, names: string[]): string => {
		const start = ART_JS.indexOf("function guideGroup(");
		const end = ART_JS.indexOf("// ---------- header");
		expect(start).toBeGreaterThan(0);
		const guideGroup = new Function(
			"el",
			"own",
			"D",
			"gemIcon",
			"firstGem",
			`${ART_JS.slice(start, end)}\nreturn guideGroup;`,
		)(
			el,
			() => false,
			{ gems: {} },
			() => "",
			() => null,
		);
		const parts: El[] = [];
		guideGroup({ append: (...xs: El[]) => parts.push(...xs) }, group, names);
		return parts.map((p) => p.text).join(" | ");
	};

	test.fails("[R-08-group-toggle] the guide's side does not say a skill is with itself", () => {
		expect(guideSide("Archmage", ["Archmage", "Heft", "Rage"])).toBe(
			"Archmage | with Heft, Rage",
		);
		expect(guideSide("Archmage", ["Archmage"])).toBe("Archmage | ");
	});

	test("[R-08-group-toggle] control: a group card that names only other gems reads as before", () => {
		expect(guideSide("Pounce", ["Heft", "Rage"])).toBe(
			"Pounce | with Heft, Rage",
		);
	});
});

describe("[R-17s] who claims a support row", () => {
	const guide = group([gem("Buff"), sup("A")]);
	const user = group([gem("Buff")]);
	const rows = [row("support:2:A")];

	test("[R-17s] the unit of the user's main group claims it", () => {
		const { units, unmappedRows } = plan(guide, user, { rows, mainGroup: 2 });
		expect(units).toMatchObject([{ rowKeys: ["support:2:A"] }]);
		expect(unmappedRows).toEqual([]);
	});

	test.fails("[R-17s] a unit of another group does not: PoB tried the gem on the main skill", () => {
		const { units, unmappedRows } = plan(guide, user, { rows });
		expect(units[0]).toMatchObject({ measuredBy: "loop" });
		expect(units[0]).not.toHaveProperty("rowKeys");
		expect(unmappedRows).toEqual(["support:2:A"]);
	});
});
