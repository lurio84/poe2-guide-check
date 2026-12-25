import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { savedInSet } from "./_item-edits.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-35b (spec/R-35.md): F7's guide was saved by an older Path of Building with all quest rewards on. Oracle: the
// Spirit its code saved, and a fresh load of its XML with the three Spirit nodes written into the tree.
const okVersion: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};
const LINE =
	"Guide build: an older Path of Building saved this code, and the current one drops its quest rewards: +100 Spirit;";
const xml = decodeShareCode(
	readFileSync("tests/fixtures/F7/guide.txt", "utf8"),
);

describe("quest rewards lost on load (R-35b)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});
	const spirit = async (x: string) => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: x,
		});
		const { output } = await host.call<{ output: { Spirit: number } }>("calc", {
			buildId,
			keys: ["Spirit"],
		});
		return output.Spirit;
	};

	test("[R-35b] F7's guide loads with 100 Spirit less than it saved, and has it back with the three nodes", async () => {
		const saved = Number(
			/<PlayerStat[^>]*stat="Spirit"[^>]*>/
				.exec(xml)?.[0]
				.match(/value="([^"]+)"/)?.[1],
		);
		expect((await spirit(xml)) + 100).toBe(saved);
		const active = Number(/activeSpec="(\d+)"/.exec(xml)?.[1] ?? 1);
		let n = 0;
		const edited = xml.replace(/<Spec\b[^>]*>/g, (tag) => {
			n++;
			return n === active
				? tag.replace(/\bnodes="/, "$&46213,14354,55625,")
				: tag;
		});
		expect(edited).not.toBe(xml);
		expect(await spirit(edited)).toBe(saved);
	}, 300_000);

	test("[R-35b] without a preset the report says so at the top, for the guide only", async () => {
		const compare = await fixtureReport("F7");
		expect(compare.lostQuestRewards?.user).toBeUndefined();
		const full = buildFullReport(compare, okVersion);
		const lines = renderMarkdown(full).split("\n");
		const head = lines.slice(0, lines.indexOf("## Summary"));
		expect(head.filter((l) => l.startsWith(`> ⚠ ${LINE}`))).toHaveLength(1);
		expect(renderHtml(full, NO_ART)).toContain(LINE);
		const summary = JSON.parse(summarize(compare, "r.json")) as {
			lostQuestWarnings?: string[];
		};
		expect(summary.lostQuestWarnings).toHaveLength(1);
		expect(summary.lostQuestWarnings?.[0]).toContain(LINE);
		// 180 reserved, 80 loaded, 180 in game: it is not over its Spirit
		expect(compare.spirit?.guide?.unreserved).toBe(-100);
		expect(head.join("\n")).not.toMatch(/Spirit but|over budget/);
		expect(renderMarkdown(full)).not.toContain("Guide reserves");
	}, 300_000);

	test("[R-35b] the same when the guide's DPS is measured in the weapon set it was not saved on (R-17u)", async () => {
		const compare = await compareReport(
			host,
			savedInSet(xml, 2),
			decodeShareCode(readFileSync("tests/fixtures/F7/user.txt", "utf8")),
		);
		expect(compare.basis.dpsWeaponSet?.guide).toEqual({
			saved: 2,
			measured: 1,
		});
		expect(compare.lostQuestRewards?.guide?.fixed[0]).toBe("+100 Spirit");
		expect(compare.lostQuestRewards?.user).toBeUndefined();
	}, 300_000);

	test("[R-35b] nothing under a preset, nor on builds that lost nothing", async () => {
		for (const [f, preset] of [
			["F7", "pinnacle-boss"],
			["F4", undefined],
		] as const) {
			const compare = await fixtureReport(f, preset);
			expect(compare.lostQuestRewards, f).toBeUndefined();
			expect(renderMarkdown(buildFullReport(compare, okVersion))).not.toContain(
				"drops its quest rewards",
			);
		}
	}, 300_000);
});
