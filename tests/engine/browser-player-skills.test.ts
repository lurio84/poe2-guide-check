import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { gemSkills } from "../../browser/scripts/gem-skills.ts";
import { skillsInCode } from "../../browser/worker/player-skills.ts";
import {
	resolveMainSkill,
	selectableSkills,
} from "../../src/compare/main-skill-choice.ts";
import type { MainSkill } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

// R-17w rule 7: before the first report the app lists the player's skills from the code alone. Every name
// it offers must be one that Path of Building takes, and the marked one the skill it selects.

describe("R-17w: the app's list before the first report", () => {
	let engine: EngineHost;
	let table: Record<string, string[]>;
	beforeAll(() => {
		engine = new EngineHost();
		table = gemSkills(runtimePaths().pob2);
	});
	afterAll(() => engine.shutdown());

	test("[R-17w] a gem's skills go by Path of Building's names, in its order", () => {
		expect(table.ShadowAssaultPlayer).toEqual(["Shadow Assault", "Shade Dash"]);
		expect(table.GalvanicRoundsAmmoPlayer).toEqual([
			"Galvanic Rounds",
			"Load Galvanic Rounds",
		]);
		expect(table.SummonSpectrePlayer).toEqual(["Spectre"]);
		expect(table.SunderPlayer).toBeUndefined(); // just its own name
	});

	test.each(
		["F4", "F5", "F6", "F7"].flatMap((f) => [`${f}/guide`, `${f}/user`]),
	)(
		"[R-17w] %s: every name is one the engine takes, and the saved one is right",
		async (file) => {
			const xml = decodeShareCode(
				readFileSync(`tests/fixtures/${file}.txt`, "utf8").trim(),
			);
			const { names, saved } = skillsInCode(xml, table);
			const { buildId } = await engine.call<{ buildId: string }>("load", {
				xml,
				name: "user",
			});
			const main = await engine.call<MainSkill>("mainSkill", { buildId });
			const skills = selectableSkills(
				await engine.call("weaponSetDps", { buildId }),
			);
			expect(saved).toBe(main.gem);
			expect(names.length).toBeGreaterThan(3);
			for (const name of names)
				expect(resolveMainSkill(skills, name).name).toBe(name);
		},
	);
});
