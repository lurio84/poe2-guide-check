import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import {
	type CodeSkills,
	type GemSkills,
	readMainSkill,
	readPlayerSkills,
	skillsInCode,
} from "../../browser/worker/player-skills.ts";
import { errorCode } from "../../browser/worker/run-errors.ts";
import {
	MainSkillNameError,
	resolveMainSkill,
} from "../../src/compare/main-skill-choice.ts";
import { mainSkillNoticeText } from "../../src/report/main-skill-choice.ts";

// R-17w rule 7, the app's "Main skill" list: the page's pure functions are read from its own script, the
// worker's are called directly. Against Path of Building: tests/engine/browser-player-skills.test.ts;
// clicks: browser/scripts/app-flow.mjs.

const page = readFileSync(
	new URL("../../browser/page/index.html", import.meta.url),
	"utf8",
);
type Shown = { shown: string; parts?: boolean };
const model = (() => {
	const m = /MAIN-SKILL:start[^\n]*\n([\s\S]*?)\/\/ MAIN-SKILL:end/.exec(page);
	const short = /const NAME_MAX[\s\S]*?const short = [^\n]*/.exec(page)?.[0];
	if (!m || !short) throw new Error("page main skill functions not found");
	return new Function(
		`${short}\n${m[1]}\nreturn { skillChoices, skillNote, skillNameFor, skillsOfReport, worthPicking, pendingChoice };`,
	)() as {
		skillChoices: (list: CodeSkills) => { value: string; label: string }[];
		skillNote: (list: CodeSkills) => string;
		skillNameFor: (list: CodeSkills, choice: string) => string;
		skillsOfReport: (
			json: unknown,
		) => { list: CodeSkills; choice: string } | null;
		worthPicking: (list: CodeSkills | null) => CodeSkills | null;
		pendingChoice: (
			stage: Shown | null,
			skill: Shown | null,
		) => { button: string; note: string };
	};
})();

const TITAN: CodeSkills = {
	names: ["Sunder", "Earthshatter"],
	saved: "Sunder",
};

describe("R-17w page: the main skill list", () => {
	test("[R-17w] the saved skill is first, marked, and the default", () => {
		expect(
			model.skillChoices(TITAN).map(({ value, label }) => [value, label]),
		).toEqual([
			["", "Sunder (saved)"],
			["Earthshatter", "Earthshatter"],
		]);
		expect(model.skillChoices({ names: ["Comet"] })[0]?.label).toBe(
			"As your code was saved",
		);
		expect(page).toContain("...(mainSkill ? { mainSkill } : {})");
	});

	test("[R-17w] there is a list only when it holds another skill than the saved one", () => {
		expect(model.worthPicking(null)).toBeNull();
		expect(
			model.worthPicking({ names: ["Sunder"], saved: "Sunder" }),
		).toBeNull();
		expect(model.worthPicking(TITAN)).toBe(TITAN);
	});

	test("[R-17w] a report brings Path of Building's list and what it compared", () => {
		const playerSkills = [
			{ name: "Earthshatter" },
			{ name: "Sunder", main: true },
			{ name: "Sunder" },
		];
		expect(model.skillsOfReport({ playerSkills })).toEqual({
			list: { names: ["Earthshatter", "Sunder"], saved: "Sunder" },
			choice: "",
		});
		const picked = (name: string) =>
			model.skillsOfReport({
				playerSkills,
				mainSkillChoice: { name, saved: { name: "Sunder" } },
			});
		expect(picked("Earthshatter")?.choice).toBe("Earthshatter");
		expect(picked("Earthshatter")?.list.saved).toBe("Sunder");
		expect(picked("Sunder")?.choice).toBe("");
		expect(model.skillsOfReport(null)).toBeNull();
		// the same name picked from another group than the saved one is still a choice, not "(saved)"
		const other = model.skillsOfReport({
			playerSkills,
			mainSkillChoice: {
				group: 1,
				name: "Sunder",
				saved: { group: 3, name: "Sunder" },
			},
		});
		expect(other?.choice).toBe("Sunder");
		expect(
			model
				.skillChoices(other?.list as CodeSkills)
				.map(({ value, label }) => [value, label]),
		).toEqual([
			["", "As your code was saved"],
			["Earthshatter", "Earthshatter"],
			["Sunder", "Sunder"],
		]);
	});

	test("[R-17w] the button and the line name what changed", () => {
		const stage = { shown: '"Early maps"', parts: false };
		const skill = { shown: "Sunder" };
		expect(model.pendingChoice(null, null)).toEqual({ button: "", note: "" });
		expect(model.pendingChoice(stage, null)).toEqual({
			button: "Compare this stage",
			note: 'The report below is still for "Early maps". A new one takes about a minute.',
		});
		expect(model.pendingChoice(null, skill)).toEqual({
			button: "Compare this skill",
			note: "The report below is still for Sunder. A new one takes about a minute.",
		});
		expect(model.pendingChoice(stage, skill)).toEqual({
			button: "Compare these choices",
			note: 'The report below is still for "Early maps" and Sunder. A new one takes about a minute.',
		});
		expect(model.skillNameFor({ names: ["Comet"] }, "")).toBe(
			"the skill your code was saved with",
		);
	});

	test("[R-17w] a choice belongs to one character's code", () => {
		expect(page).toContain("if (skill.user === user) return;");
		expect(page).toContain("if (skill.user !== user) throw new Error(");
		expect(page).toContain("if (m.id !== skill.id) return;");
	});
});

const gem = (nameSpec: string, over = "") =>
	`<Gem enabled="true" nameSpec="${nameSpec}" skillId="${nameSpec.replace(/\W/g, "")}Player" ${over}/>`;
const support = `<Gem enabled="true" nameSpec="Rage" gemId="Metadata/Items/Gem/SupportGemRage" skillId="SupportRagePlayer"/>`;
const build = (groups: string, main = 1) =>
	`<PathOfBuilding2><Build level="90" mainSocketGroup="${main}"/><Tree activeSpec="1"><Spec treeVersion="1_0"/></Tree><Items/>
	<Skills activeSkillSet="2"><SkillSet id="1"><Skill enabled="true">${gem("Old Skill")}</Skill></SkillSet><SkillSet id="2">${groups}</SkillSet></Skills></PathOfBuilding2>`;
const TABLE = {
	ShadowAssaultPlayer: ["Shadow Assault", "Shade Dash"],
	CompanionAntPlayer: ["Companion"],
};

describe("R-17w worker: the skills a code tells", () => {
	test("[R-17w] the active set's own skills, once per name, without supports and what is off", () => {
		const xml = build(
			`<Skill enabled="true" mainActiveSkill="nil">${gem("Sunder")}${support}</Skill>
			<Skill enabled="true">${gem("Earthshatter")}${gem("Leap Slam", "").replace('enabled="true"', 'enabled="false"')}</Skill>
			<Skill enabled="false">${gem("Seismic Cry")}</Skill>
			<Skill enabled="true" removed="true">${gem("Explosive Shot")}</Skill>
			<Skill enabled="true" source="Default Attack">${gem("Mace Strike")}</Skill>
			<Skill enabled="true">${gem("Sunder")}</Skill>`,
		);
		expect(skillsInCode(xml, {})).toEqual({
			names: ["Sunder", "Earthshatter"],
			saved: "Sunder",
		});
	});

	test("[R-17w] an empty group written as <Skill .../> keeps its place and takes nothing from the next one", () => {
		const xml = build(
			`<Skill enabled="true">${gem("Sunder")}</Skill>
			<Skill enabled="false" source="Default Attack"/>
			<Skill enabled="true">${gem("Flamewalker")}</Skill>
			<Skill enabled="true">${gem("Iron Ward")}</Skill>`,
			4,
		);
		expect(skillsInCode(xml, {})).toEqual({
			names: ["Iron Ward", "Sunder", "Flamewalker"],
			saved: "Iron Ward",
		});
	});

	test("[R-17w] a skill switched off in Path of Building is neither offered nor the saved one", () => {
		const table: GemSkills = {
			MagmaBarrierPlayer: [["Magma Barrier", 1], "Magma Spray"],
			TrapPlayer: ["Trap", ["Blast", 2]],
		};
		const group = (skillId: string, flags: string) =>
			build(
				`<Skill enabled="true"><Gem enabled="true" nameSpec="X" skillId="${skillId}" ${flags}/></Skill>`,
			);
		expect(
			skillsInCode(group("MagmaBarrierPlayer", 'enableGlobal1="false"'), table),
		).toEqual({ names: ["Magma Spray"], saved: "Magma Spray" });
		expect(skillsInCode(group("MagmaBarrierPlayer", ""), table).saved).toBe(
			"Magma Barrier",
		);
		// PoB2 reads a missing enableGlobal2 as off, a missing enableGlobal1 as on
		expect(skillsInCode(group("TrapPlayer", ""), table).names).toEqual([
			"Trap",
		]);
		expect(
			skillsInCode(group("TrapPlayer", 'enableGlobal2="true"'), table).names,
		).toEqual(["Trap", "Blast"]);
	});

	test("[R-17w] a gem that grants no skill PoB2 lists is not offered", () => {
		const xml = build(
			`<Skill enabled="true">${gem("Sunder")}</Skill><Skill enabled="true">${gem("Rapid Reposition")}</Skill>`,
		);
		expect(skillsInCode(xml, { RapidRepositionPlayer: [] }).names).toEqual([
			"Sunder",
		]);
	});

	test("[R-17w] a gem with two skills lists both, and the saved one can be the second", () => {
		const group = (nth: number) =>
			build(
				`<Skill enabled="true" mainActiveSkill="${nth}">${gem("Shadow Assault")}${support}</Skill>`,
			);
		expect(skillsInCode(group(2), TABLE)).toEqual({
			names: ["Shade Dash", "Shadow Assault"],
			saved: "Shade Dash",
		});
	});

	test("[R-17w] a skill after a support may be the support's own: the saved one is left open", () => {
		const xml = build(
			`<Skill enabled="true" mainActiveSkill="2">${gem("Comet")}${support}${gem("Spark")}</Skill>`,
		);
		expect(skillsInCode(xml, {})).toEqual({ names: ["Comet", "Spark"] });
	});

	test("[R-17w] a creature's skill keeps the creature's name", () => {
		const xml = build(
			`<Skill enabled="true"><Gem enabled="true" nameSpec="Companion: Ant" skillId="CompanionAntPlayer"/></Skill>`,
		);
		expect(skillsInCode(xml, TABLE).saved).toBe("Companion: Ant");
	});

	test("[R-17w] nothing to pick, or a code that cannot be read: no list", async () => {
		const code = (xml: string) => deflateSync(xml).toString("base64");
		const one = build(`<Skill enabled="true">${gem("Sunder")}</Skill>`);
		expect(await readPlayerSkills(code(one), {})).toBeNull();
		expect(await readPlayerSkills("not a code", {})).toBeNull();
	});
});

describe("R-17w worker: a run on a picked skill", () => {
	test("[R-17w] a choice is never dropped in silence", () => {
		expect(readMainSkill(undefined)).toBeUndefined();
		expect(readMainSkill("Sunder")).toBe("Sunder");
		for (const bad of ["", " ", 3, null, {}])
			expect(() => readMainSkill(bad)).toThrow(MainSkillNameError);
	});

	test("[R-17w] an unknown or ambiguous name has its own card, with the names there are", () => {
		const skills = ["Ice Strike", "Ice Shot"].map((name, i) => ({
			group: i + 1,
			skill: 1,
			name,
			basic: false,
			usable: true,
		}));
		for (const wanted of ["Fireball", "ice s"]) {
			let error: unknown;
			try {
				resolveMainSkill(skills, wanted);
			} catch (e) {
				error = e;
			}
			expect(errorCode(error)).toBe("bad_skill");
			expect((error as MainSkillNameError).names).toEqual([
				"Ice Strike",
				"Ice Shot",
			]);
		}
		expect(page).toMatch(/bad_skill: \["Main skill not recognised"/);
	});

	test("[R-17w] the app's notice points to the list on the page", () => {
		expect(page).toContain('<label for="result-skill-pick">Main skill</label>');
		expect(
			mainSkillNoticeText(
				{ mainSkillNotice: { saved: "Sunder", guide: "Earthshatter" } },
				"app",
			),
		).toBe(
			`This report is about Sunder, the main skill your code was saved with. The guide's main skill is Earthshatter, which you have too. To compare on Earthshatter, pick it under "Main skill" on the Guide Check page.`,
		);
	});
});
