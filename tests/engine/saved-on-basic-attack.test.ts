import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { groupOf, savedOn } from "./_group-edits.ts";
import { itemBench, xmlOf } from "./_item-edits.ts";
import {
	BOW_AND_QUIVER,
	bowShotGroup,
	equipSynthetic,
} from "./_synthetic-weapons.ts";

// R-17v (spec/R-17.md). F4's user with a bow, so PoB gives the build a Bow Shot group.

const GUIDE = xmlOf("F4/guide.txt");
const USER = equipSynthetic(
	xmlOf("F4/user.txt"),
	BOW_AND_QUIVER,
	bowShotGroup(5),
);
/** The Bow Shot group's place among the saved groups. */
const BOW_SHOT = USER.slice(
	USER.indexOf("<SkillSet "),
	USER.indexOf(groupOf(USER, "Bow Shot")),
).split("<Skill ").length;
const WARNING = /> ⚠ .*Bow Shot, your weapon's basic attack/;

const header = (r: CompareReport) => {
	const version = { guide: "1_0", user: "1_0", same: true };
	const full = buildFullReport(r, {
		tree: version,
		target: version,
		ok: true,
		warnings: [],
	});
	return renderMarkdown(full).split("\n## ")[0] as string;
};

describe("[R-17v] a code saved on the weapon's basic attack", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const { report } = itemBench(() => host);

	test.fails("[R-17v] warns at the top, and keeps the skill", async () => {
		const r = await report(GUIDE, savedOn(USER, BOW_SHOT));
		expect(r.mainSkill.user).toMatchObject({
			gem: "Bow Shot",
			defaultAttack: true,
		});
		expect(header(r)).toMatch(WARNING);
		expect(JSON.parse(summarize(r, "report.json"))).toHaveProperty(
			"defaultAttackWarning",
		);
	}, 300_000);

	test("[R-17v] says nothing about a build saved on its own skill", async () => {
		const r = await report(GUIDE, USER);
		expect(r.mainSkill.user).not.toHaveProperty("defaultAttack");
		expect(header(r)).not.toMatch(WARNING);
	}, 300_000);
});
