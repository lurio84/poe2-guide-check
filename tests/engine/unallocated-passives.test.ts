import { afterAll, describe, expect, test } from "vitest";
import { summarize } from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-35 (spec/R-35.md): saved passives Path of Building leaves unallocated on load are warned per side.
// Fixture facts at PoB2 868135a (probe 2026-12-13, same check at 601768b finds none on F1-F3): F1 guide
// 20397; F1 user 20397, 51446; F3 user 10 notables; F2 none.
const okVersion: VersionCheck = {
	tree: { guide: "0_5", user: "0_5", same: true },
	target: { guide: "0_5", user: "0_5", same: true },
	ok: true,
	warnings: [],
};
type Node = { id: number; name: string };
type WithUnallocated = {
	unallocatedPassives?: { guide: Node[]; user: Node[] };
};

const F1_GUIDE =
	"Guide build: Path of Building did not allocate 1 of this build's passives: Authority. Its numbers are measured without it.";
const F1_USER =
	"Your build: Path of Building did not allocate 2 of this build's passives: Authority, Leather Bound Gauntlets. Its numbers are measured without them.";

const decode = (s: string) =>
	s
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;|&apos;/g, "'")
		.replace(/&amp;/g, "&");
const visible = (h: string) =>
	decode(
		h
			.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ")
			.replace(/<[^>]+>/g, " "),
	).replace(/\s+/g, " ");

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-35 unallocated passives", () => {
	test("[R-35] F1: both sides flagged by id and name in JSON, Markdown, HTML and the MCP summary", async () => {
		const r = await fixtureReport("F1", "pinnacle-boss");
		expect((r as unknown as WithUnallocated).unallocatedPassives).toEqual({
			guide: [{ id: 20397, name: "Authority" }],
			user: [
				{ id: 20397, name: "Authority" },
				{ id: 51446, name: "Leather Bound Gauntlets" },
			],
		});
		const full = buildFullReport(r, okVersion);
		const md = renderMarkdown(full);
		const head = md.split("\n").slice(0, md.split("\n").indexOf("## Summary"));
		expect(head).toContain(`> ⚠ ${F1_GUIDE}`);
		expect(head).toContain(`> ⚠ ${F1_USER}`);
		const text = visible(renderHtml(full, NO_ART));
		expect(text).toContain(F1_GUIDE);
		expect(text).toContain(F1_USER);
		const s = JSON.parse(summarize(full.compare, "r.json")) as {
			unallocatedWarnings?: string[];
		} & WithUnallocated;
		expect(s.unallocatedWarnings).toEqual([F1_GUIDE, F1_USER]);
		expect(s.unallocatedPassives).toEqual(
			(r as unknown as WithUnallocated).unallocatedPassives,
		);
	}, 600_000);

	test("[R-35] F3: the user's 10 notables and the guide's 8 are listed", async () => {
		const r = (await fixtureReport(
			"F3",
			"pinnacle-boss",
		)) as unknown as WithUnallocated;
		expect(r.unallocatedPassives?.user.map((n) => n.id)).toEqual([
			9896, 17254, 25971, 28267, 31925, 38535, 42760, 45632, 49984, 56453,
		]);
		expect(r.unallocatedPassives?.guide.map((n) => n.id)).toEqual([
			17254, 25971, 28267, 31925, 38535, 42760, 49984, 56453,
		]);
		expect(r.unallocatedPassives?.user.map((n) => n.name)).toContain(
			"Heartstopping Presence",
		);
		const md = renderMarkdown(buildFullReport(r as never, okVersion));
		expect(md).toContain(
			"Your build: Path of Building did not allocate 10 of this build's passives: Heartstopping Presence, Spell Haste,",
		);
	}, 600_000);

	test("[R-35] F2: nothing unallocated, no field, no warning", async () => {
		const r = await fixtureReport("F2", "pinnacle-boss");
		expect(
			(r as unknown as WithUnallocated).unallocatedPassives,
		).toBeUndefined();
		const full = buildFullReport(r, okVersion);
		expect(renderMarkdown(full)).not.toContain("did not allocate");
		const s = JSON.parse(summarize(full.compare, "r.json")) as Record<
			string,
			unknown
		>;
		expect(s.unallocatedWarnings).toBeUndefined();
		expect(s.unallocatedPassives).toBeUndefined();
	}, 600_000);
});
