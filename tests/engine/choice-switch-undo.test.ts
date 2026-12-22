import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";

// R-08-choice item 3, the cases choice-nodes.test.ts leaves out: a switch that de-allocates the
// nodes tied to the old option, and one that takes back a granted skill PoB remembered.
// Both builds are F5's user (Master at Arms) with its saved tree or skills edited.

const LESSONS = 635;
const BRINEROT = 20051;
const REDBLADE = 19007;
/** Attack Speed (the way to 635) and two passives that need Brinerot. */
const WAY = 42459;
const BRINEROT_CHILDREN = [5252, 62321];
const FORMATIVE_YEARS = 30726;
const SLUMBORN_CUNNING = 52303;

const F5 = decodeShareCode(readFileSync("tests/fixtures/F5/user.txt", "utf8"));

function edit(s: string, re: RegExp, to: (m: string) => string): string {
	if (!re.test(s)) throw new Error(`fixture edit: no match for ${re}`);
	return s.replace(re, to);
}

function withLessons(effectId: number, children: number[]): string {
	return edit(
		edit(
			F5,
			/<Spec [^>]*\bnodes="/,
			(m) => `${m}${[WAY, LESSONS, ...children].join(",")},`,
		),
		/<Overrides>/,
		(m) => `${m}<VariantOverride effectId="${effectId}" nodeId="${LESSONS}"/>`,
	);
}

type Output = Record<string, number>;

describe("R-08-choice: the switch is undone completely", () => {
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
		output: (await host.call<{ output: Output }>("calc", { buildId })).output,
	});
	const switchTo = (buildId: number, nodeId: number, effectId: number) =>
		host.call<{ token: number }>("mutate", {
			buildId,
			kind: "choice",
			nodeId,
			effectId,
		});
	const allocated = (f: BuildFacts) => f.tree.nodes.map((n) => n.id);

	test("[R-08-choice] nodes that need the old option are lost with the switch and come back", async () => {
		const buildId = await load(withLessons(BRINEROT, BRINEROT_CHILDREN));
		const before = await state(buildId);
		expect(allocated(before.facts)).toEqual(
			expect.arrayContaining([LESSONS, ...BRINEROT_CHILDREN]),
		);
		const { token } = await switchTo(buildId, LESSONS, REDBLADE);
		const during = await state(buildId);
		expect(allocated(during.facts)).toEqual(
			allocated(before.facts).filter((id) => !BRINEROT_CHILDREN.includes(id)),
		);
		await host.call("restore", { buildId, token });
		expect(await state(buildId)).toEqual(before);

		// The number of the switch is PoB's calc of the build saved with that option.
		const saved = await state(await load(withLessons(REDBLADE, [])));
		for (const stat of ["CombinedDPS", "TotalEHP"])
			expect(during.output[stat]).toBeCloseTo(saved.output[stat] ?? 0, 3);
	}, 120_000);

	test("[R-08-choice] the report measures the switch and keeps the lost nodes as their own units", async () => {
		const r = await compareReport(
			host,
			withLessons(REDBLADE, []),
			withLessons(BRINEROT, BRINEROT_CHILDREN),
		);
		expect(r.units.map((u) => u.kind)).toEqual([
			"ascendancy",
			"ascendancy",
			"passive-choice",
		]);
		expect(r.units[2]).toMatchObject({
			name: "Lessons in War",
			guide: { effectId: REDBLADE, name: "Redblade" },
			user: { effectId: BRINEROT, name: "Brinerot" },
			measuredBy: "loop",
		});
		expect(summarize(r, "report.json")).toContain(
			'"choice":{"guide":"Redblade","user":"Brinerot"}',
		);
	}, 120_000);

	test("[R-08-choice] a remembered granted skill taken back by the switch is remembered again after it", async () => {
		const plain = await load(F5);
		await switchTo(plain, FORMATIVE_YEARS, SLUMBORN_CUNNING);
		const granted = (await state(plain)).facts.skills.groups.find((g) =>
			g.gems.some((x) => x.name === "Sand of the Dunes"),
		);
		const skillId = granted?.gems[0]?.skillId;
		expect(skillId).toBeTruthy();

		const remembered =
			`<Skill enabled="true" label="kept" mainActiveSkill="1" mainActiveSkillCalcs="1" set1="true" set2="true" set3="true" removed="true" removedSource="Tree:${FORMATIVE_YEARS}" removedSkillId="${skillId}">` +
			'<Gem count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SupportGemMartialTempoTwo" level="1" nameSpec="Rapid Attacks II" quality="0" skillId="SupportRapidAttacksPlayerTwo" variantId="RapidAttacksSupportTwo"/></Skill>';
		const buildId = await load(edit(F5, /<\/SkillSet>/, (m) => remembered + m));
		const before = await state(buildId);
		const round = async () => {
			const { token } = await switchTo(
				buildId,
				FORMATIVE_YEARS,
				SLUMBORN_CUNNING,
			);
			const during = await state(buildId);
			await host.call("restore", { buildId, token });
			expect(await state(buildId)).toEqual(before);
			return during;
		};
		const first = await round();
		const back = first.facts.skills.groups.find((g) => g.label === "kept");
		expect(back?.gems.map((g) => g.name)).toEqual([
			"Sand of the Dunes",
			"Rapid Attacks II",
		]);
		expect(await round()).toEqual(first);
	}, 120_000);
});
