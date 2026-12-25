import { describe, expect, test } from "vitest";
import type { CompareReport, CompareSpirit } from "../../src/compare/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

function compareWith(spirit: CompareSpirit): CompareReport {
	const main = {
		group: 1,
		gem: "Ice Shot",
		CombinedDPS: 1000,
		FullDPS: 0,
		TotalDPS: 1000,
	};
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: main, user: main },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		spirit,
	};
}

const groups = [{ group: 2, name: "Herald of Ice", reserved: 30 }];
const guide = { total: 160, reserved: 30, unreserved: 130, groups };
const user = { total: 161, reserved: 151, unreserved: 10, groups };
const boon = { names: ["Uhtred's Boon"], total: 151, unreserved: 0 };
// "among them": the amount is every added reward's, and one that names no Spirit can give some (Medved's Boon,
// "5% increased maximum Life", in a build that turns Life into Spirit). The names are those that say Spirit.
const FROM = "| **From quest rewards not in the build** |";
const NOTE = "the tool counts every quest reward on both builds";

const markdown = (spirit: CompareSpirit) =>
	renderMarkdown(buildFullReport(compareWith(spirit), okVersion));

describe("Spirit table: quest rewards the build does not have (R-11h)", () => {
	test("[R-11h] says how much Spirit comes from them and which they are", () => {
		const md = markdown({ guide, user: { ...user, withoutAddedQuests: boon } });
		expect(md).toContain(
			`| **Unreserved** | 130 | 10 | |\n${FROM} — | 10 (Uhtred's Boon among them) | ${NOTE} |\n`,
		);
	});

	test("[R-11h] both sides, names in the order given; what the player would lack without them, never the guide's", () => {
		const names = ["Gembloom Skull", "Gemcrust Skull", "Gemrot Skull"];
		const md = markdown({
			guide: {
				...guide,
				withoutAddedQuests: { names, total: 20, unreserved: -10 },
			},
			user: {
				...user,
				withoutAddedQuests: { ...boon, total: 64, unreserved: -87 },
			},
		});
		expect(md).toContain(
			`${FROM} 140 (${names.join(", ")} among them) | 97 (Uhtred's Boon among them). Without those quest rewards you would be 87 Spirit short | ${NOTE} |\n`,
		);
		expect(md).not.toContain("10 Spirit short");
	});

	test("[R-11h] no rows when both builds have every reward", () => {
		const md = markdown({ guide, user });
		expect(md).toContain("| **Unreserved** | 130 | 10 | |");
		expect(md).not.toContain("quest rewards not in the build");
	});

	test("[R-11h] the page shows the rows in its Spirit table, not in the attention box", () => {
		const full = buildFullReport(
			compareWith({ guide, user: { ...user, withoutAddedQuests: boon } }),
			okVersion,
		);
		const html = renderHtml(full);
		const table = html.slice(
			html.lastIndexOf("From quest rewards not in the build") - 200,
		);
		expect(html.split("From quest rewards not in the build")).toHaveLength(2);
		expect(table).toMatch(/<t[dh]/);
	});
});
