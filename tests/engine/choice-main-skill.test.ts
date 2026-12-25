import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { MainSkill } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-08-choice item 5: the user's main skill is the one the old option grants. Builds are F7's user
// moved to another ascendancy, with the granted skill first in the skill list (so not the last group)
// and main. Expected numbers are PoB's own `calc` of the user's build and of the same build saved with
// the other option, its skill as main and the same supports.

type TreeFile = {
	nodes: Record<
		string,
		{
			ascendancyName?: string;
			isAscendancyStart?: boolean;
			connections?: { id: number }[];
			options?: { effectId: number; stats: string[] }[];
		}
	>;
	classes: {
		name: string;
		integerId: number;
		ascendancies?: { name: string; internalId?: string; id: string }[];
	}[];
};
const TREE = JSON.parse(
	readFileSync(
		join(runtimePaths().pob2, "src", "TreeData", "1_0", "tree.json"),
		"utf8",
	),
) as TreeFile;

const BREW = 57141;
const EXPLOSIVE = 38004;
const FULMINATING = 56618;
const HEIST = 42151;
const IZARO = 42117;
/** Grants no skill. */
const MALIGARO = 15108;

const SUPPORT =
	'<Gem count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SupportGemMartialTempoTwo" level="1" nameSpec="Rapid Attacks II" quality="0" skillId="SupportRapidAttacksPlayerTwo" variantId="RapidAttacksSupportTwo"/>';
const F7 = decodeShareCode(readFileSync("tests/fixtures/F7/user.txt", "utf8"));
const VERSION: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

function edit(s: string, re: RegExp, to: (m: string) => string): string {
	if (!re.test(s)) throw new Error(`fixture edit: no match for ${re}`);
	return s.replace(re, to);
}

/** The ascendancy nodes from its start (left out) to `target`, both ways of each link followed. */
function pathTo(target: number, ascendancy: string): number[] {
	const own = Object.entries(TREE.nodes).filter(
		([, n]) => n.ascendancyName === ascendancy,
	);
	const start = Number(own.find(([, n]) => n.isAscendancyStart)?.[0]);
	const linked = (a: number) =>
		own.flatMap(([k, n]) => {
			const id = Number(k);
			const ids = (n.connections ?? []).map((c) => c.id);
			if (id === a) return ids;
			return ids.includes(a) ? [id] : [];
		});
	const from = new Map<number, number>([[start, start]]);
	for (const id of from.keys())
		for (const next of linked(id)) if (!from.has(next)) from.set(next, id);
	const path: number[] = [];
	for (let id = target; id !== start; id = from.get(id) as number) {
		if (!from.has(id)) throw new Error(`no way to ${target}`);
		path.push(id);
	}
	return path;
}

/** The skill an option grants, from its tree line. */
const grantedBy = (nodeId: number, effectId: number): string =>
	TREE.nodes[nodeId]?.options
		?.find((o) => o.effectId === effectId)
		?.stats.map((l) => /^Grants Skill: (.*)$/.exec(l)?.[1])
		.find((n) => n !== undefined) ?? "";

/** F7's user in `ascendancy`, holding the choice node with `effectId`. */
function withChoice(
	ascendancy: string,
	nodeId: number,
	effectId: number,
): string {
	const cls = TREE.classes.find((c) =>
		c.ascendancies?.some((a) => a.name === ascendancy),
	);
	const index =
		cls?.ascendancies?.findIndex((a) => a.name === ascendancy) ?? -1;
	const asc = cls?.ascendancies?.[index];
	if (!cls || !asc) throw new Error(`no ascendancy ${ascendancy}`);
	const spec = edit(F7, /<Spec [^>]*>/, (m) =>
		m
			.replace(/ascendClassId="\d+"/, `ascendClassId="${index + 1}"`)
			.replace(
				/ascendancyInternalId="[^"]*"/,
				`ascendancyInternalId="${asc.internalId ?? asc.id}"`,
			)
			.replace(/ classId="\d+"/, ` classId="${cls.integerId}"`)
			.replace(/classInternalId="\d+"/, `classInternalId="${cls.integerId}"`)
			.replace(/\bnodes="([^"]*)"/, (_n, ids: string) => {
				const kept = ids
					.split(",")
					.filter((k) => !TREE.nodes[k]?.ascendancyName);
				return `nodes="${[...kept, ...pathTo(nodeId, ascendancy)].join(",")}"`;
			}),
	);
	return edit(
		spec,
		/<Overrides>/,
		(m) => `${m}<VariantOverride effectId="${effectId}" nodeId="${nodeId}"/>`,
	)
		.replace(/ascendClassName="[^"]*"/, `ascendClassName="${ascendancy}"`)
		.replace(/ className="[^"]*"/, ` className="${cls.name}"`);
}

describe("R-08-choice: the main skill comes from the choice", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	const load = async (xml: string) =>
		(await host.call<{ buildId: number }>("load", { xml, name: "t" })).buildId;
	const state = async (buildId: number) => ({
		facts: await host.call<BuildFacts>("facts", { buildId }),
		calc: await host.call<{ output: Record<string, number> }>("calc", {
			buildId,
		}),
		main: await host.call<MainSkill>("mainSkill", { buildId }),
	});

	/** The build with the skill its option grants as the first group, main, with `supports`. */
	const asMain = async (
		ascendancy: string,
		nodeId: number,
		effectId: number,
		supports = "",
	) => {
		const xml = withChoice(ascendancy, nodeId, effectId);
		const { groups } = (
			await host.call<BuildFacts>("facts", { buildId: await load(xml) })
		).skills;
		const gem = groups
			.flatMap((g) => g.gems.slice(0, 1))
			.find((g) => g.name === grantedBy(nodeId, effectId));
		if (!gem) throw new Error(`option ${effectId} granted no skill`);
		const group = `<Skill enabled="true" label="" mainActiveSkill="1" mainActiveSkillCalcs="1" set1="true" set2="true" set3="true" source="Tree:${nodeId}"><Gem count="1" enabled="true" enableGlobal1="true" enableGlobal2="true" level="${gem.level}" quality="0" nameSpec="${gem.name}" skillId="${gem.skillId}"/>${supports}</Skill>`;
		return edit(
			edit(xml, /<SkillSet [^>]*>/, (m) => m + group),
			/mainSocketGroup="\d+"/,
			() => 'mainSocketGroup="1"',
		);
	};

	const expectUndone = async (
		xml: string,
		nodeId: number,
		effectId: number,
	) => {
		const buildId = await load(xml);
		const before = await state(buildId);
		const { token } = await host.call<{ token: number }>("mutate", {
			buildId,
			kind: "choice",
			nodeId,
			effectId,
		});
		expect((await state(buildId)).main).not.toEqual(before.main);
		await host.call("restore", { buildId, token });
		expect(await state(buildId)).toEqual(before);
	};

	test.each([
		["Fulminating", FULMINATING, "Explosive", EXPLOSIVE, ""],
		["Explosive", EXPLOSIVE, "Fulminating", FULMINATING, ""],
		["supported Fulminating", FULMINATING, "Explosive", EXPLOSIVE, SUPPORT],
		["supported Explosive", EXPLOSIVE, "Fulminating", FULMINATING, SUPPORT],
	])(
		"[R-08-choice] %s Concoction as main: the guide's concoction is measured as main (option %i to %s)",
		async (_u, userEffect, name, guideEffect, supports) => {
			const user = await asMain("Pathfinder", BREW, userEffect, supports);
			const guide = await asMain("Pathfinder", BREW, guideEffect, supports);
			const mine = await state(await load(user));
			const theirs = await state(await load(guide));
			expect(theirs.main).toMatchObject({
				group: 1,
				gem: `${name} Concoction`,
			});
			expect(theirs.facts.skills.groups[0]?.gems).toHaveLength(
				supports ? 2 : 1,
			);

			const r = await compareReport(host, guide, user);
			expect(r.units.map((u) => u.kind)).toEqual(["passive-choice"]);
			const pct = (stat: string) => {
				const from = mine.calc.output[stat] ?? 0;
				return (
					(((theirs.calc.output[stat] ?? 0) - from) / Math.abs(from)) * 100
				);
			};
			const unit = r.units[0] as {
				measuredBy: string;
				dpsPct: number;
				ehpPct: number;
			};
			expect(Math.abs(pct(r.dpsStat))).toBeGreaterThan(5);
			expect(unit.dpsPct).toBeCloseTo(pct(r.dpsStat), 3);
			expect(unit.ehpPct).toBeCloseTo(pct("TotalEHP"), 3);
			const change = { before: mine.main.gem, after: theirs.main.gem };
			expect(unit).toMatchObject({
				measuredBy: "loop",
				mainSkillChange: change,
			});
			expect(
				(JSON.parse(summarize(r, "x")) as { units: unknown[] }).units[0],
			).toMatchObject({ mainSkillChange: change });
			await expectUndone(user, BREW, guideEffect);
		},
		120_000,
	);

	test("[R-08-choice] a main skill the guide's option does not replace: both options listed, no number, not ranked", async () => {
		const user = await asMain("Infiltrator", HEIST, IZARO);
		expect((await state(await load(user))).main.gem).toBe("Izaro's Prototype");
		const r = await compareReport(
			host,
			withChoice("Infiltrator", HEIST, MALIGARO),
			user,
		);
		const unit = r.units.find((u) => u.kind === "passive-choice");
		expect(unit).toMatchObject({
			measuredBy: "none",
			guide: { name: "Maligaro's Perfection" },
			user: { name: "Izaro's Prototype" },
		});
		expect(unit).not.toHaveProperty("dpsPct");
		const full = buildFullReport(r, VERSION);
		expect(
			full.rankedDifferences.filter((d) => d.category === "passive-choice"),
		).toEqual([]);
		const line = renderMarkdown(full)
			.split("\n")
			.find((l) => l.includes("The Grand Heist"));
		expect(line).toContain("Izaro's Prototype -> Maligaro's Perfection");
		expect(line).toContain("this choice changes your main skill");
		await expectUndone(user, HEIST, MALIGARO);
	}, 120_000);

	test("[R-08-usable] [R-08-choice] the skill of the guide's option is advised once: with the choice, not as a gem", async () => {
		const r = await compareReport(
			host,
			withChoice("Pathfinder", BREW, FULMINATING),
			withChoice("Pathfinder", BREW, EXPLOSIVE),
		);
		const rows = r.rows.filter((x) => x.name === "Fulminating Concoction");
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			grantedBy: { passive: BREW },
			locked: { until: ["Fulminating Concoction"] },
		});
		expect(r.units.map((u) => u.kind)).toEqual(["passive-choice"]);
		expect(r.unmappedRows).not.toContain(rows[0]?.key);
		expect(
			buildFullReport(r, VERSION).rankedDifferences.map((d) => d.key),
		).not.toContain(rows[0]?.key);
	}, 120_000);

	test("[R-12] the summary carries a weapon slotset's main skill change", async () => {
		const r = await compareReport(host, F7, F7);
		const change = { before: "Comet", after: "Spark" };
		const text = summarize(
			{
				...r,
				units: [
					{
						kind: "item",
						slot: "Weapon 1",
						measuredBy: "loop",
						dpsPct: 1,
						ehpPct: 0,
						setKey: "slotset:Weapon 1+Weapon 2",
						mainSkillChange: change,
					},
				],
			},
			"x",
		);
		expect((JSON.parse(text) as { units: unknown[] }).units[0]).toMatchObject({
			mainSkillChange: change,
		});
	}, 120_000);
});
