import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-17m (spec/R-17.md, R-17l section, 2026-12-10). Target test written by Claude: the two
// `test.fails` cases stay marked until the integrator removes it. Builds are in-test XML edits of F3
// (tests/fixtures is protected). Premises probed 2026-12-10 in the main checkout:
// - F3 user with mainSocketGroup 4: group 4 = [Cast on Critical; Ball Lightning], selected skill 2,
//   main skill Ball Lightning (group 4, CombinedDPS 2819.94).
// - the same with group 4's selected skill set to 1: main skill Cast on Critical, CombinedDPS 0.
// - F3 guide: saved main Mana Remnants (group 11); group 7 = [Cast on Critical; Ball Lightning], selected 1.

const raw = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F3/${side}.txt`, "utf8"));

/** F3 user saved on its Cast on Critical + Ball Lightning group (group 4). */
function userBallLightning(): string {
	const x = raw("user");
	expect(x).toContain('mainSocketGroup="12"');
	return x.replace('mainSocketGroup="12"', 'mainSocketGroup="4"');
}

/** The same build with group 4's selected skill set to 1 (Cast on Critical). */
function savedOnCastOnCrit(): string {
	let n = 0;
	const out = userBallLightning().replace(/<Skill [^>]*>/g, (tag) => {
		n++;
		if (n !== 4) return tag;
		expect(tag).toContain('mainActiveSkill="2" mainActiveSkillCalcs="2"');
		return tag.replace(
			'mainActiveSkill="2" mainActiveSkillCalcs="2"',
			'mainActiveSkill="1" mainActiveSkillCalcs="1"',
		);
	});
	return out;
}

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
			[userBallLightning(), 4, "Ball Lightning"],
			[savedOnCastOnCrit(), 4, "Cast on Critical"],
			[raw("guide"), 11, "Mana Remnants"],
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

	test.fails("[R-17m] meta gem: the guide's Cast on Critical + Ball Lightning group becomes main on Ball Lightning", async () => {
		const c = (await compareReport(host(), raw("guide"), userBallLightning(), {
			preset: "pinnacle-boss",
		})) as CompareReport;
		const m = c.mainSkill as unknown as { guide: Main; user: Main };
		expect(m.user.gem).toBe("Ball Lightning");
		expect(m.guide.gem).toBe("Ball Lightning");
		// probe 2026-12-10: the only F3 guide group listing Ball Lightning
		expect(m.guide.group).toBe(7);
		expect(m.guide.switchedFrom).toEqual({ group: 11, gem: "Mana Remnants" });
		expect(m.guide.CombinedDPS).toBeGreaterThan(0);
		expect(c.dpsComparable).toBe(true);
	});

	test.fails("[R-17m] same group, other selected skill: the saved group switches its selected skill", async () => {
		const c = (await compareReport(
			host(),
			savedOnCastOnCrit(),
			userBallLightning(),
			{ preset: "pinnacle-boss" },
		)) as CompareReport;
		const m = c.mainSkill as unknown as { guide: Main; user: Main };
		expect(m.guide.gem).toBe("Ball Lightning");
		expect(m.guide.group).toBe(4);
		expect(m.guide.switchedFrom).toEqual({ group: 4, gem: "Cast on Critical" });
		// assumed: same build both sides once aligned, so the guide DPS equals the user's
		expect(m.guide.CombinedDPS).toBeCloseTo(m.user.CombinedDPS, 2);
		expect(c.dpsComparable).toBe(true);
	});
});
