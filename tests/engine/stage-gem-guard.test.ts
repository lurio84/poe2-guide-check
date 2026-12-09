import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import type { MainSkill } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09k review (2026-12-09, same guard as R-09l's skillStatSet in 7694ff1): the skillStage mutate
// names the skill it expects; the bridge reports it as `stageGem.skillId` (the main skill's granted
// effect id), and a gem at group/index that does not grant it makes the mutate throw "gem mismatch"
// with nothing changed. User of tests/fixtures/unit/stage-pair/ (Supercharged Slam, no saved stage).
const user = decodeShareCode(
	readFileSync("tests/fixtures/unit/stage-pair/user.txt", "utf8"),
);

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
});

describe("R-09k skillStage gem guard", () => {
	test("[R-09k] skillStage refuses a gem that does not grant the expected skill id and accepts the right one", async () => {
		engine = new EngineHost();
		const { buildId } = await engine.call<{ buildId: number }>("load", {
			xml: user,
			name: "user-stage-guard",
		});
		const main = await engine.call<MainSkill>("mainSkill", { buildId });
		expect(main.gem).toBe("Supercharged Slam");
		const gem = main.stageGem as
			| { index: number; inFullDPS: boolean; skillId?: string }
			| undefined;
		expect(gem?.skillId).toBe("SuperchargedSlamPlayer");
		const index = gem?.index ?? 1;

		await expect(
			engine.call("mutate", {
				buildId,
				kind: "skillStage",
				group: main.group,
				index,
				stage: 3,
				skillId: "FallingThunderPlayer",
			}),
		).rejects.toThrow(/gem mismatch/);
		const again = await engine.call<MainSkill>("mainSkill", { buildId });
		expect(again.stage).toEqual(main.stage);
		expect(again.TotalDPS).toBe(main.TotalDPS);

		const ok = await engine.call<{ token: number }>("mutate", {
			buildId,
			kind: "skillStage",
			group: main.group,
			index,
			stage: 3,
			skillId: "SuperchargedSlamPlayer",
		});
		const staged = await engine.call<MainSkill>("mainSkill", { buildId });
		await engine.call("restore", { buildId, token: ok.token });
		const back = await engine.call<MainSkill>("mainSkill", { buildId });
		expect(staged.stage?.effective).toBe(3);
		expect(back.stage).toEqual(main.stage);
		expect(back.TotalDPS).toBe(main.TotalDPS);
	}, 600_000);

	test("[R-09k] skillStage accepts a skill id the gem grants through its granted effect list", async () => {
		// Charged Staff (gem skillId ChargedStaffPlayer) also grants ChargedStaffShockwavePlayer
		// (Data/Gems.lua additionalGrantedEffectId1, PoB2 601768b); the stage-pair user sockets it.
		engine ??= new EngineHost();
		const { buildId } = await engine.call<{ buildId: number }>("load", {
			xml: user,
			name: "user-stage-guard-granted",
		});
		const facts = await engine.call<BuildFacts>("facts", { buildId });
		let group = 0;
		let index = 0;
		facts.skills.groups.forEach((g, gi) => {
			const gj = g.gems.findIndex((x) => x.skillId === "ChargedStaffPlayer");
			if (gj >= 0 && group === 0) {
				group = gi + 1;
				index = gj + 1;
			}
		});
		expect(group).toBeGreaterThan(0);
		const main = await engine.call<MainSkill>("mainSkill", { buildId });

		await expect(
			engine.call("mutate", {
				buildId,
				kind: "skillStage",
				group,
				index,
				stage: 2,
				skillId: "SuperchargedSlamPlayer",
			}),
		).rejects.toThrow(/gem mismatch/);
		const ok = await engine.call<{ token: number }>("mutate", {
			buildId,
			kind: "skillStage",
			group,
			index,
			stage: 2,
			skillId: "ChargedStaffShockwavePlayer",
		});
		await engine.call("restore", { buildId, token: ok.token });
		const back = await engine.call<MainSkill>("mainSkill", { buildId });
		expect(back.TotalDPS).toBe(main.TotalDPS);
		expect(back.stage).toEqual(main.stage);
	}, 600_000);
});
