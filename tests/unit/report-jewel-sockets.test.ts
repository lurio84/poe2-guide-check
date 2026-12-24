import { expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import {
	buildFullReport,
	buildTreeReport,
	renderMarkdown,
} from "../../src/report/render.ts";
import { socketNodeNames } from "../../src/report/tree-label.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11f (spec/R-11.md): a socket row of the Tree section says which jewel it is for.

const jewel = (over: Record<string, unknown>) =>
	({
		kind: "jewel",
		guide: null,
		user: null,
		measuredBy: "none",
		reason: "other",
		...over,
	}) as unknown as ClassifiedUnit;

const path = (op: "add" | "remove", nodes: number[]) =>
	({
		kind: "tree",
		op,
		nodes,
		target: null,
		name: "",
		measuredBy: "none",
		reason: "other",
		note: "not evaluated",
	}) as unknown as ClassifiedUnit;

const points = {
	level: 90,
	passivePoints: 100,
	ascendancyPoints: 8,
	weaponSet1Points: 0,
	weaponSet2Points: 0,
};

const nodeNames = {
	"1": "Jewel Socket",
	"2": "Jewel Socket",
	"3": "Jewel Socket",
	"4": "Attack Speed (near Deep Trance)",
};

const report = {
	basis: {
		config: "each build's own active set",
		preset: "none",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: {
		guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
		user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
	},
	dpsComparable: true,
	config: [],
	units: [
		jewel({ nodeId: 1, guide: { name: "Voices", rarity: "UNIQUE", text: "" } }),
		jewel({
			nodeId: 2,
			user: { name: "Blight Curio", rarity: "RARE", text: "" },
		}),
		path("add", [1, 4]),
		path("remove", [2]),
		path("add", [3]),
	],
	rows: [],
	unmappedRows: [],
	tree: { guide: points, user: points, nodeNames },
} as unknown as CompareReport;

test("[R-11] the Tree section and the Checklist name the jewel of each socket", () => {
	const version: VersionCheck = {
		tree: { guide: "1", user: "1", same: true },
		target: { guide: "1", user: "1", same: true },
		ok: true,
		warnings: [],
	};
	expect(
		buildTreeReport(report)
			?.paths.map((p) => p.path)
			.sort(),
	).toEqual([
		"Jewel Socket",
		"Jewel Socket (holds Blight Curio)",
		"Jewel Socket (holds Voices), Attack Speed (near Deep Trance)",
	]);
	const md = renderMarkdown(buildFullReport(report, version));
	expect(md).toContain(
		"- tree (remove): Jewel Socket (holds Blight Curio) (1 node)",
	);
	// the report's own data keeps PoB2's names
	expect(report.tree?.nodeNames).toEqual(nodeNames);
});

test("[R-11] a jewel the guide keeps in another socket names that socket, not the user's", () => {
	const names = socketNodeNames({
		units: [
			jewel({
				nodeId: 1,
				guideNodeId: 2,
				guide: { name: "Voices" },
				user: { name: "Blight Curio" },
			}),
		],
		tree: { nodeNames },
	});
	expect(names?.["1"]).toBe("Jewel Socket (holds Blight Curio)");
	expect(names?.["2"]).toBe("Jewel Socket (holds Voices)");
	expect(names?.["3"]).toBe("Jewel Socket");
	expect(socketNodeNames({ units: [] })).toBeUndefined();
});
