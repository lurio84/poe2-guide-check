import { beforeEach, describe, expect, test, vi } from "vitest";
import type { FullReport } from "../../src/report/render.ts";

vi.mock("../../src/report/html.ts", () => ({
	renderHtml: vi.fn(() => {
		throw new Error("boom");
	}),
}));

import {
	buildCompareResponse,
	tryRenderHtml,
} from "../../src/mcp/html-fallback.ts";

const MOCK_FULL = {
	tool: "poe2-guide-check",
	topDifferences: [],
	keepYours: [],
	configChecks: [],
} as unknown as FullReport;

describe("MCP compare_builds HTML fallback", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	test("tryRenderHtml returns a one-line note without html when renderHtml throws", () => {
		const res = tryRenderHtml(MOCK_FULL);
		expect(res.html).toBeUndefined();
		expect(res.note).toContain("HTML");
		expect(res.note).toContain("could not be written");
		expect(res.note).not.toContain("\n");
	});

	test("buildCompareResponse appends the fallback note after the summary text", () => {
		const { note } = tryRenderHtml(MOCK_FULL);
		const res = buildCompareResponse('{"path":"/tmp/test.json"}', note);
		expect(res.content).toHaveLength(2);
		expect(res.content[0]?.text).toBe('{"path":"/tmp/test.json"}');
		expect(res.content[1]?.text).toContain("HTML");
		expect(res.content[1]?.text).toContain("could not be written");
		expect(res.content[1]?.text).not.toContain("\n");
	});
});
