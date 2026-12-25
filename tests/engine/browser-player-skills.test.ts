import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { gemSkills } from "../../browser/scripts/gem-skills.ts";
import {
	type GemSkills,
	skillsInCode,
} from "../../browser/worker/player-skills.ts";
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
	let table: GemSkills;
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
		// no stat set to calculate: PoB2 lists no skill for the gem
		expect(table.CommandSquireLeapSlamPlayer).toEqual([]);
	});

	test("[R-17w] skills switched off in Path of Building are not offered", async () => {
		const gem = (id: string, variant: string, name: string) =>
			`<Skill enabled="true" mainActiveSkill="1"><Gem gemId="Metadata/Items/${id}" variantId="${variant}" skillId="${variant}Player" nameSpec="${name}" level="10" quality="0" enabled="true" enableGlobal1="false" enableGlobal2="false"/></Skill>`;
		const added = [
			gem("Gem/SkillGemMagmaBarrier", "MagmaBarrier", "Magma Barrier"),
			gem("Gems/SkillGemHeraldOfAsh", "HeraldOfAsh", "Herald of Ash"),
			gem("Gems/SkillGemInfernalCry", "InfernalCry", "Infernal Cry"),
			gem("Gem/SkillGemParry", "Parry", "Parry"),
			gem(
				"Gem/SkillGemAscendancyCommandSquireLeapSlam",
				"CommandSquireLeapSlam",
				"Rapid Reposition",
			),
		].join("");
		const xml = decodeShareCode(
			readFileSync("tests/fixtures/F4/user.txt", "utf8").trim(),
		).replace("</SkillSet>", `${added}</SkillSet>`);
		const { names } = skillsInCode(xml, table);
		const { buildId } = await engine.call<{ buildId: string }>("load", {
			xml,
			name: "user",
		});
		const listed = new Set(
			selectableSkills(await engine.call("weaponSetDps", { buildId })).map(
				(s) => s.name,
			),
		);
		expect(names.filter((n) => !listed.has(n))).toEqual([]);
		expect(names).toContain("Magma Spray");
		expect(names).not.toContain("Magma Barrier");
	}, 300_000);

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
