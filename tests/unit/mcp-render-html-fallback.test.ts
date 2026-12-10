import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../../src/input/resolve.ts", () => ({
	ResolveError: class ResolveError extends Error {},
	resolveBuildInput: vi.fn(async (code: string) => code),
}));

vi.mock("../../src/decode.ts", () => ({
	DecodeError: class DecodeError extends Error {},
	decodeShareCode: vi.fn(
		(code: string) => `<PathOfBuilding>${code}</PathOfBuilding>`,
	),
}));

vi.mock("../../src/compare/report.ts", () => ({
	compareOptionsFor: vi.fn(() => ({})),
	compareReport: vi.fn(async () => ({
		basis: {
			preset: "pinnacle-boss",
			guide: { treeVersion: "0_5" },
			user: { treeVersion: "0_5" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Boneshatter",
				CombinedDPS: 1000,
				FullDPS: 1000,
				TotalDPS: 1000,
			},
			user: {
				group: 1,
				gem: "Boneshatter",
				CombinedDPS: 900,
				FullDPS: 900,
				TotalDPS: 900,
			},
		},
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
	})),
}));

vi.mock("../../src/guide-sets.ts", () => ({
	guideVersionCheck: vi.fn(() => ({ warnings: [] })),
	hasGuideSetSelection: vi.fn(() => false),
}));

vi.mock("../../src/report/render.ts", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("../../src/report/render.ts")>();
	return {
		...actual,
		buildFullReport: vi.fn((report) => ({
			...report,
			tool: "poe2-guide-check",
			topDifferences: [],
			keepYours: [],
			configChecks: [],
		})),
		renderMarkdown: vi.fn(() => "# Report\n"),
	};
});

vi.mock("../../src/report/html.ts", () => ({
	renderHtml: vi.fn(() => {
		throw new Error("boom");
	}),
}));

vi.mock("../../src/util/private-dir.ts", () => ({
	ensurePrivateDir: vi.fn(async () => {}),
	writeFileFresh: vi.fn(async () => {}),
}));

import { handleCompareBuilds } from "../../src/mcp/server.ts";
import { writeFileFresh } from "../../src/util/private-dir.ts";

describe("MCP compare_builds HTML fallback", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	test("compare_builds returns summary without htmlPath and adds a one-line note when renderHtml throws", async () => {
		const res = await handleCompareBuilds("guide-code", "user-code");
		expect("isError" in res && res.isError).toBe(false);
		expect(res.content).toHaveLength(2);

		const summary = JSON.parse(res.content[0]?.text ?? "{}") as {
			mdPath?: string;
			htmlPath?: string;
			path?: string;
		};
		expect(summary.path).toBeTruthy();
		expect(summary.mdPath).toBeTruthy();
		expect("htmlPath" in summary).toBe(false);

		const note = res.content[1]?.text ?? "";
		expect(note).toContain("HTML");
		expect(note).toContain("could not be written");
		expect(note).not.toContain("\n");

		expect(writeFileFresh).toHaveBeenCalledTimes(2);
	});
});
