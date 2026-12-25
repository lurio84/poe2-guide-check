import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import { HTML_CSS } from "../../src/report/html-style.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { parseConfigRowName } from "../../src/report/top-detail.ts";
import type { VersionCheck } from "../../src/version.ts";

// Config verdict card (maintainer decision 2026-12-12, text and colour only): the card says which side has
// the setting, titles carry no doubled parentheses, "->" never splits across lines, the verdict text is readable.
// PoB's Compare row name is "<option>  (<your value> -> <guide's value>)": your build with the guide's value applied.

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const row = (key: string, name: string, dps: number): Row => ({
	key,
	category: "Config",
	name,
	dps: 0,
	dpsPercent: dps,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const gem = {
	group: 1,
	gem: "Ice Shot",
	CombinedDPS: 1,
	FullDPS: 0,
	TotalDPS: 1,
};
const compare = {
	basis: {
		config: "each build's own active set",
		preset: "mapping",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: { guide: gem, user: gem },
	dpsComparable: true,
	config: [],
	units: [],
	rows: [
		row(
			"config:buffOnslaught",
			"Do you have Onslaught?  ((not set) -> Yes)",
			12,
		),
		row(
			"config:conditionEnemyIgnited",
			"Is the enemy Ignited?  (Yes -> (not set))",
			-7.5,
		),
	],
	unmappedRows: [],
} as unknown as CompareReport;

const full = buildFullReport(compare, okVersion);
const page = renderHtml(full);
const cards = page.slice(page.indexOf('data-list="config"'));
const card = (key: string): string => {
	const i = cards.indexOf(`data-key="${key}"`);
	return cards.slice(i, cards.indexOf("</article>", i));
};
const text = (h: string) => h.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");

describe("config verdict card wording", () => {
	test("[R-11] row name: before is your value, after is the guide's, parentheses of the value dropped", () => {
		expect(
			parseConfigRowName("Do you have Onslaught?  ((not set) -> Yes)"),
		).toEqual({
			label: "Do you have Onslaught?",
			user: "not set",
			guide: "Yes",
		});
		expect(
			parseConfigRowName("Is the enemy Ignited?  (Yes -> (not set))"),
		).toEqual({
			label: "Is the enemy Ignited?",
			user: "Yes",
			guide: "not set",
		});
		expect(parseConfigRowName("Plain name")).toBeUndefined();
	});

	test("[R-11] card title has no doubled parentheses and the card names each side", () => {
		const c = card("config:buffOnslaught");
		expect(c).toContain('<h4 class="vc-label">');
		const title = text(c.slice(c.indexOf("<h4"), c.indexOf("</h4>")));
		expect(title).toContain("Do you have Onslaught?");
		expect(title).not.toMatch(/\(\(|\)\)/);
		expect(text(c)).toContain("Guide: Yes");
		expect(text(c)).toContain("You: not set");
		expect(c).toContain("cfg-sides");
		const d = card("config:conditionEnemyIgnited");
		expect(text(d)).toContain("Guide: not set");
		expect(text(d)).toContain("You: Yes");
	});

	test("[R-11] Markdown config check entry gives the same sides", () => {
		const md = renderMarkdown(full);
		const i = md.indexOf("### Conditions and PoB settings");
		const block = md.slice(i, md.indexOf("\n## ", i));
		expect(block).toContain("1. Do you have Onslaught?");
		expect(block).toContain("   - Guide: Yes");
		expect(block).toContain("   - You: not set");
	});

	test("[R-11] the arrow of a row name is glued to its neighbours by non-breaking spaces only", () => {
		expect(page).toContain('Yes <span class="nw">-&gt;</span>\u00a0not');
		expect(page).not.toContain('class="nb"');
		expect(HTML_CSS).not.toContain(".nb{white-space:nowrap}");
	});

	test("[R-11] config verdict text colour reaches 7:1 on the card background", () => {
		const t = /\.vg-config\{[^}]*--vc-t:(#[0-9A-Fa-f]{6})/.exec(
			HTML_CSS,
		)?.[1] as string;
		expect(t).toBeDefined();
		// worst case: darkest-to-lightest card gradient stop under the 6 % tint of #8F8FF5
		const tint = (bg: number[]) =>
			[0x8f, 0x8f, 0xf5].map((c, i) =>
				Math.round(0.06 * c + 0.94 * (bg[i] as number)),
			);
		for (const bg of [
			[0x1b, 0x18, 0x14],
			[0x16, 0x14, 0x11],
		]) {
			expect(contrast(hex(t), tint(bg))).toBeGreaterThanOrEqual(7);
		}
	});
});

function hex(h: string): number[] {
	return [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
}
function lum(rgb: number[]): number {
	const [r, g, b] = rgb.map((v) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	}) as [number, number, number];
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: number[], b: number[]): number {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
	return (x + 0.05) / (y + 0.05);
}

describe("R-31 rule 8 fallback without a review", () => {
	test("[R-31] withheld summary rendered without statSetReview names no labels", async () => {
		const { renderPlainSummary } = await import("../../src/report/render.ts");
		const text = renderPlainSummary({
			dpsRatio: null,
			dpsWithheld: "stat-set",
			ehpRatio: 0.69,
			profile: "realistic",
			preset: "mapping",
		});
		expect(text).toBe(
			"In short: DPS is not compared because the guide and your build use different stat sets of the main skill; your build has 69 % of the guide's EHP (effective HP), realistic profile, preset Mapping.",
		);
		expect(text).not.toContain("undefined");
	});
});

describe("one wording for config options", () => {
	test("[R-11] row names lose PoB's double parentheses; an option saved differently is titled and valued like the others", () => {
		const md = renderMarkdown(full);
		expect(md).toContain("Do you have Onslaught? (not set -> Yes)");
		expect(md).toContain("Is the enemy Ignited? (Yes -> not set)");
		expect(md).not.toMatch(/\(\(not set\)|\(not set\)\)/);
		const saved = buildFullReport(
			{
				...compare,
				units: [
					{
						kind: "config",
						key: "conditionEnemyIgnited",
						guide: null,
						user: true,
						measuredBy: "compare",
						rowKeys: ["config:conditionEnemyIgnited"],
					},
				],
				config: [
					{
						key: "conditionEnemyIgnited",
						label: "Is the enemy Ignited?",
						guide: null,
						user: true,
						setBy: "user",
						same: false,
					},
				],
			} as unknown as CompareReport,
			okVersion,
		);
		const detail = saved.configChecks?.find((e) =>
			e.key.endsWith("Ignited"),
		)?.detail;
		expect(detail).toMatchObject({
			label: "Is the enemy Ignited?",
			guide: ["not set"],
			user: ["Yes"],
		});
		const out = renderMarkdown(saved);
		expect(out).toContain(
			"| Is the enemy Ignited? | `conditionEnemyIgnited` | not set | Yes |",
		);
		expect(out).toContain("- config: Is the enemy Ignited? (Yes -> not set)");
	});
});
