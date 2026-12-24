import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { CLEAN_VERSION } from "./_cards.ts";

// R-08-toggle rule 7: a disabled gem never takes a true difference out of the report. Expected numbers are
// PoB's `calc` of the user's build saved with the guide's version.

const xmlOf = (fixture: string, side: "guide" | "user") =>
	decodeShareCode(
		readFileSync(`tests/fixtures/${fixture}/${side}.txt`, "utf8"),
	);
const F4 = xmlOf("F4", "user");
const F7 = xmlOf("F7", "guide");

/** The first skill group whose first gem is `active`. */
function groupOf(xml: string, active: string): string {
	const found = (xml.match(/<Skill [\s\S]*?<\/Skill>/g) ?? []).find((g) =>
		/<Gem [^>]*>/.exec(g)?.[0].includes(`nameSpec="${active}"`),
	);
	if (!found) throw new Error(`no group ${active}`);
	return found;
}
const gemOf = (xml: string, name: string): string => {
	const gem = new RegExp(`<Gem [^>]*nameSpec="${name}"[^>]*>`).exec(xml)?.[0];
	if (!gem) throw new Error(`no gem ${name}`);
	return gem;
};
const disabled = (tag: string): string => {
	const out = tag.replace(/ enabled="true"/, ' enabled="false"');
	if (out === tag) throw new Error("nothing to disable");
	return out;
};

describe("a disabled gem hides no true difference (R-08-toggle)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	const calc = async (xml: string) => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml,
			name: "t",
		});
		return (
			await host.call<{ output: Record<string, number> }>("calc", { buildId })
		).output;
	};
	/** The row `key` is ranked with PoB's numbers for the user's build saved as `changed`. */
	const expectRanked = async (
		guide: string,
		user: string,
		changed: string,
		key: string,
	) => {
		const r = await compareReport(host, guide, user);
		const before = await calc(user);
		const after = await calc(changed);
		const pct = (stat: string) => {
			const from = before[stat] as number;
			return (((after[stat] as number) - from) / Math.abs(from)) * 100;
		};
		expect(pct(r.dpsStat)).toBeGreaterThan(1);
		const full = buildFullReport(r, CLEAN_VERSION);
		const entry = full.rankedDifferences.find((e) => e.key === key);
		expect(entry, key).toBeDefined();
		expect(Math.abs((entry?.dpsPercent ?? 0) - pct(r.dpsStat))).toBeLessThan(
			0.01,
		);
		expect(Math.abs((entry?.ehpPercent ?? 0) - pct("TotalEHP"))).toBeLessThan(
			0.01,
		);
		expect(renderMarkdown(full)).not.toContain("No nonzero differences");
	};

	test.fails("[R-08-toggle] a whole group the user has disabled stays ranked when it also has a disabled spare", async () => {
		const mine = groupOf(F7, "Archmage");
		const head = /<Skill [^>]*>/.exec(mine)?.[0] as string;
		const user = F7.replace(mine, () =>
			mine
				.replace(head, () => disabled(head))
				.replace("</Skill>", () => `${disabled(gemOf(F4, "Heft"))}</Skill>`),
		);
		// R-08-group-toggle: the user's own group switched on, in place of PoB's `group:5` row.
		await expectRanked(
			F7,
			user,
			F7,
			"loop:skill-group (toggle): Archmage (disabled) -> Archmage",
		);
	}, 180_000);

	test("[R-08-toggle] a support the main group lacks stays ranked when another group has it disabled", async () => {
		const full = groupOf(F4, "Thrashing Vines");
		const conc = gemOf(full, "Concentrated Area");
		const lacking = full.replace(conc, "");
		const second = full.replace(conc, () => disabled(conc));
		const user = F4.replace(full, () => lacking + second);
		const changed = F4.replace(full, () => full + second);
		await expectRanked(F4, user, changed, "support:5:Concentrated Area");
	}, 180_000);
});
