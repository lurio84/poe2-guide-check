import { afterAll, describe, expect, test } from "vitest";
import type { MainSkill } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { stagePairUser } from "./_synthetic-stage.ts";
import { replaceChecked } from "./_synthetic-weapons.ts";

// R-09l review round 1 (2026-12-09): switching the stat set can make PoB clear the gem's saved stage.
// CalcActiveSkill.lua:890-904 (PoB2 601768b): a skill that is not multi-stage under the selected set,
// has no staged parts and no additional granted effects gets `skillStageCount` and
// `skillStageCountCalcs` set to nil. Incinerate is the one multi-set skill at this pin with stages in
// set 1 only (Data/Skills/act_int.lua, "Incinerate" staged, "Ignited Ground" not; scan 2026-12-09).
// The user of the synthetic stage pair (tests/engine/_synthetic-stage.ts, built from F4 since 2026-12-21) is
// turned into an Incinerate user saving stage 3, then
// R-09k's and R-09l's mutates run one after the other (each restored); the saved stage and every
// number must come back.
const user = replaceChecked(
	stagePairUser(),
	/gemId="Metadata\/Items\/Gems\/SkillGemSuperchargedSlam" skillId="SuperchargedSlamPlayer" variantId="SuperchargedSlam" nameSpec="Supercharged Slam"([^>]*?)\/>/,
	'gemId="Metadata/Items/Gems/SkillGemIncinerate" skillId="IncineratePlayer" variantId="Incinerate" nameSpec="Incinerate"$1 skillStageCount="3"/>',
);

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
});

describe("R-09l restore keeps the saved stage", () => {
	test("[R-09l] Incinerate: stage and stat set mutates in turn, each restored, leave the saved stage and numbers as they were", async () => {
		expect(user).toContain('nameSpec="Incinerate"');
		engine = new EngineHost();
		const { buildId } = await engine.call<{ buildId: number }>("load", {
			xml: user,
			name: "user",
		});
		const before = await engine.call<MainSkill>("mainSkill", { buildId });
		expect(before.gem).toBe("Incinerate");
		expect(before.stage?.saved).toBe(3);
		expect(before.statSet?.effective).toBe(1);
		expect(before.statSetGem).toBeDefined();
		const group = before.group;
		const index = before.statSetGem?.index ?? 0;

		// R-09k's mutate, restored.
		const stage = await engine.call<{ token: number }>("mutate", {
			buildId,
			kind: "skillStage",
			group,
			index,
			stage: 1,
		});
		await engine.call("restore", { buildId, token: stage.token });

		// R-09l's mutate: the "Ignited Ground" set is not multi-stage, so PoB clears the saved stage.
		const set = await engine.call<{ token: number }>("mutate", {
			buildId,
			kind: "skillStatSet",
			group,
			index,
			skillId: "IncineratePlayer",
			statSet: 2,
		});
		const switched = await engine.call<MainSkill>("mainSkill", { buildId });
		await engine.call("restore", { buildId, token: set.token });
		const back = await engine.call<MainSkill>("mainSkill", { buildId });

		expect(switched.statSet?.effective).toBe(2);
		expect(switched.stage).toBeUndefined();
		expect(back.stage).toEqual(before.stage);
		expect(back.statSet).toEqual(before.statSet);
		expect(back.CombinedDPS).toBe(before.CombinedDPS);
		expect(back.TotalDPS).toBe(before.TotalDPS);
		expect(back.FullDPS).toBe(before.FullDPS);
	}, 600_000);

	test("[R-09l] skillStatSet refuses a gem that does not grant the skill id", async () => {
		engine ??= new EngineHost();
		const { buildId } = await engine.call<{ buildId: number }>("load", {
			xml: user,
			name: "user-guard",
		});
		const main = await engine.call<MainSkill>("mainSkill", { buildId });
		await expect(
			engine.call("mutate", {
				buildId,
				kind: "skillStatSet",
				group: main.group,
				index: main.statSetGem?.index ?? 1,
				skillId: "FallingThunderPlayer",
				statSet: 2,
			}),
		).rejects.toThrow(/gem mismatch/);
		const again = await engine.call<MainSkill>("mainSkill", { buildId });
		expect(again.TotalDPS).toBe(main.TotalDPS);
	}, 600_000);
});
