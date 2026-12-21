import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-17m (spec/R-17.md, R-17l section, 2026-12-10). Builds are in-test XML edits of the F4 guide
// (tests/fixtures is protected): its group 4 = [Cast on Critical; Bone Cage], selected skill 2, saved main
// group 5 (Thrashing Vines). Premises probed 2026-12-21 at the current pin:
// - F4 guide with mainSocketGroup 4: main skill Bone Cage (group 4, CombinedDPS 12873.42).
// - the same with group 4's selected skill set to 1: main skill Cast on Critical, CombinedDPS 0.
// - F4 guide with group 4's selected skill set to 1: saved main Thrashing Vines (group 5); group 4 is the
//   only guide group listing Bone Cage, as skill 2 with Cast on Critical selected.

const F4_GUIDE = decodeShareCode(
	readFileSync("tests/fixtures/F4/guide.txt", "utf8"),
);

/** Sets the 4th `<Skill>` tag's selected skill from 2 to 1, asserting the replace matched. */
function selectFirstInGroup4(xml: string): string {
	let n = 0;
	let hit = 0;
	const out = xml.replace(/<Skill [^>]*>/g, (tag) => {
		n++;
		if (n !== 4) return tag;
		expect(tag).toContain('mainActiveSkill="2" mainActiveSkillCalcs="2"');
		hit++;
		return tag.replace(
			'mainActiveSkill="2" mainActiveSkillCalcs="2"',
			'mainActiveSkill="1" mainActiveSkillCalcs="1"',
		);
	});
	expect(hit).toBe(1);
	return out;
}

/** The F4 guide with Cast on Critical selected in group 4 (saved main still Thrashing Vines). */
const guideCastOnCrit = () => selectFirstInGroup4(F4_GUIDE);

/** The F4 guide saved on its Cast on Critical + Bone Cage group (group 4). */
function userBoneCage(): string {
	expect(F4_GUIDE).toContain('mainSocketGroup="5"');
	return F4_GUIDE.replace('mainSocketGroup="5"', 'mainSocketGroup="4"');
}

/** The same build with group 4's selected skill set to 1 (Cast on Critical). */
const savedOnCastOnCrit = () => selectFirstInGroup4(userBoneCage());

let engine: EngineHost | undefined;
const host = () => {
	engine ??= new EngineHost();
	return engine;
};
afterAll(async () => {
	await engine?.shutdown();
});

type Main = {
	gem: string;
	group: number;
	CombinedDPS: number;
	switchedFrom?: { gem: string; group: number };
};

describe("R-17l: the guide's main skill is matched by selected skill", () => {
	test("[R-17m] premises: the edited builds load with the probed main skills", async () => {
		const h = host();
		for (const [xml, group, gem] of [
			[userBoneCage(), 4, "Bone Cage"],
			[savedOnCastOnCrit(), 4, "Cast on Critical"],
			[guideCastOnCrit(), 5, "Thrashing Vines"],
		] as const) {
			const { buildId } = await h.call<{ buildId: number }>("load", {
				xml,
				name: "premise",
			});
			const m = await h.call<Main>("mainSkill", { buildId });
			expect(m.gem).toBe(gem);
			expect(m.group).toBe(group);
		}
	});

	test("[R-17m] meta gem: the guide's Cast on Critical + Bone Cage group becomes main on Bone Cage", async () => {
		const c = (await compareReport(host(), guideCastOnCrit(), userBoneCage(), {
			preset: "pinnacle-boss",
		})) as CompareReport;
		const m = c.mainSkill as unknown as { guide: Main; user: Main };
		expect(m.user.gem).toBe("Bone Cage");
		expect(m.guide.gem).toBe("Bone Cage");
		// probe 2026-12-21: the only F4 guide group listing Bone Cage
		expect(m.guide.group).toBe(4);
		expect(m.guide.switchedFrom).toEqual({
			group: 5,
			gem: "Thrashing Vines",
		});
		expect(m.guide.CombinedDPS).toBeGreaterThan(0);
		expect(c.dpsComparable).toBe(true);
	});

	test("[R-17m] same group, other selected skill: the saved group switches its selected skill", async () => {
		const c = (await compareReport(
			host(),
			savedOnCastOnCrit(),
			userBoneCage(),
			{ preset: "pinnacle-boss" },
		)) as CompareReport;
		const m = c.mainSkill as unknown as { guide: Main; user: Main };
		expect(m.guide.gem).toBe("Bone Cage");
		expect(m.guide.group).toBe(4);
		expect(m.guide.switchedFrom).toEqual({ group: 4, gem: "Cast on Critical" });
		// assumed: same build both sides once aligned, so the guide DPS equals the user's
		expect(m.guide.CombinedDPS).toBeCloseTo(m.user.CombinedDPS, 2);
		expect(c.dpsComparable).toBe(true);
	});
});
