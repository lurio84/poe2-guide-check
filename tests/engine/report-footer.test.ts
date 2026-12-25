import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../../src/report/render.ts";
import { loadToolInfo, toolFooter } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

afterAll(shutdownReportHost);

const okVersion = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0.4", user: "0.4", same: true },
	ok: true,
	warnings: [],
};

describe("tool version footer", () => {
	test("tool info reads package.json and pins.json", () => {
		const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
			version: string;
		};
		const pins = JSON.parse(readFileSync("pins.json", "utf8")) as {
			pob2: { commit: string };
		};
		const tool = loadToolInfo();
		expect(tool).toEqual({
			version: pkg.version,
			pob2Commit: pins.pob2.commit,
		});
		// the README names the release the tool is built against
		const release = /calculated with Path of Building 2 (v[\d.]+\d)/.exec(
			readFileSync("README.md", "utf8"),
		)?.[1];
		expect(toolFooter(tool)).toBe(
			`poe2-guide-check ${pkg.version} · Path of Building 2 ${release} (${pins.pob2.commit.slice(0, 8)})`,
		);
	});

	test("md, html and json carry it; the notice stays the last md line", async () => {
		const full = buildFullReport(await fixtureReport("F4"), okVersion);
		const footer = toolFooter(loadToolInfo());
		expect(full.tool).toEqual(loadToolInfo());
		const md = renderMarkdown(full).trimEnd().split("\n");
		expect(md.at(-1)).toBe(GGG_NOTICE);
		expect(md.at(-3)).toBe(footer);
		const html = renderHtml(full);
		expect(html).toContain(footer);
		expect(html.split(footer).length).toBe(2);
	}, 300_000);
});
