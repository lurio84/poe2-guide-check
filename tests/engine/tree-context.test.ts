import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function xmlBuildLevel(fixture: "F1" | "F2", side: "guide" | "user"): number {
	const xml = decodeShareCode(
		readFileSync(`tests/fixtures/${fixture}/${side}.txt`, "utf8"),
	);
	const m = /<Build\b[^>]*\blevel="(\d+)"/.exec(xml);
	expect(m, `${fixture}/${side} <Build level=...>`).not.toBeNull();
	return Number(m?.[1]);
}

function section(md: string, title: string): string {
	const start = md.indexOf(`\n## ${title}`);
	expect(start, `section ${title}`).toBeGreaterThanOrEqual(0);
	const next = md.indexOf("\n## ", start + 1);
	return md.slice(start, next < 0 ? undefined : next);
}

function assertGuidePrecedesUser(
	paths: readonly { build: "guide" | "user" }[],
): void {
	const firstUserIdx = paths.findIndex((p) => p.build === "user");
	if (firstUserIdx < 0) return;
	for (let i = firstUserIdx; i < paths.length; i++) {
		expect(paths[i]?.build).toBe("user");
	}
}

describe("Tree context on fixtures (R-11f)", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});

	for (const fixture of ["F1", "F2"] as const) {
		test(`[R-11] ${fixture} Tree Level row matches XML <Build level=...> and every tree unit appears once in paths table`, async () => {
			const compare = await fixtureReport(fixture);
			const guideXmlLevel = xmlBuildLevel(fixture, "guide");
			const userXmlLevel = xmlBuildLevel(fixture, "user");

			expect(compare.tree).toBeDefined();
			expect(compare.tree?.guide.level).toBe(guideXmlLevel);
			expect(compare.tree?.user.level).toBe(userXmlLevel);

			const full = buildFullReport(compare, okVersion);
			const treeReport = full.tree;
			expect(treeReport).toBeDefined();
			if (!treeReport) return;

			const levelRow = treeReport.summary.find((r) => r.label === "Level");
			expect(levelRow).toEqual({
				label: "Level",
				guide: guideXmlLevel,
				user: userXmlLevel,
				difference: userXmlLevel - guideXmlLevel,
			});

			const treeUnits = compare.units.filter((u) => u.kind === "tree");
			expect(treeUnits.length).toBeGreaterThan(0);
			expect(treeReport.paths).toHaveLength(treeUnits.length);

			// Every tree unit appears exactly once (matched by build + nodeIds sequence).
			const unitKeys = treeUnits
				.map((u) => `${u.op === "add" ? "guide" : "user"}:${u.nodes.join(",")}`)
				.sort();
			const pathKeys = treeReport.paths
				.map((p) => `${p.build}:${p.nodeIds.join(",")}`)
				.sort();
			expect(pathKeys).toEqual(unitKeys);

			// No path name falls back to raw "nodes <id>..." listing.
			for (const p of treeReport.paths) {
				expect(p.path).not.toMatch(/^nodes \d/);
				expect(p.path.length).toBeGreaterThan(0);
			}

			// Guide-only rows precede user-only rows.
			assertGuidePrecedesUser(treeReport.paths);

			// Markdown table parity.
			const md = renderMarkdown(full);
			expect(md.indexOf("\n## Tree")).toBeGreaterThan(
				md.indexOf("\n## Spirit"),
			);
			expect(md.indexOf("\n## Tree")).toBeLessThan(
				md.indexOf("\n## Ranked differences"),
			);
			const treeSec = section(md, "Tree");
			const diffStr =
				userXmlLevel - guideXmlLevel > 0
					? `+${userXmlLevel - guideXmlLevel}`
					: String(userXmlLevel - guideXmlLevel);
			expect(treeSec).toContain(
				`| Level | ${guideXmlLevel} | ${userXmlLevel} | ${diffStr} |`,
			);
			expect(treeSec).toContain("### Paths only in one build");
			expect(treeSec).toContain(
				"| Path | Build | Points | DPS % (sum of nodes) | EHP % (sum of nodes) | Measured |",
			);
			const expectedPathsNote =
				"Guide paths: sum of each node's own row; nodes can interact, so the path's real value may differ. User paths are not measured.";
			expect(treeReport.pathsNote).toBe(expectedPathsNote);
			expect(treeSec).toContain(expectedPathsNote);

			const pathTableLines = treeSec
				.slice(treeSec.indexOf("### Paths only in one build"))
				.split("\n")
				.filter(
					(l) =>
						l.startsWith("| ") &&
						!l.startsWith("| Path |") &&
						!l.startsWith("| --- |"),
				);
			expect(pathTableLines).toHaveLength(treeUnits.length);

			expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
		}, 300_000);
	}
});
