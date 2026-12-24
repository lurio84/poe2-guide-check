import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11h, "Quest rewards the build does not have" (2026-12-24). Oracle: each build's own XML loaded fresh, as
// saved and with the missing Spirit rewards written into its passive list. F7's user saved 9 of the 12 fixed
// rewards (no Uhtred's Boon); F7's guide saved none.
const SPIRIT_REWARDS = [7753, 14354, 46213, 55625];
const read = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F7/${side}.txt`, "utf8"));
const nodesOf = (xml: string) =>
	(/<Spec [^>]*nodes="([^"]*)"/.exec(xml)?.[1] ?? "").split(",").map(Number);
const withNodes = (xml: string, ids: number[]) =>
	xml.replace(/(<Spec [^>]*nodes="[^"]*)"/, `$1,${ids.join(",")}"`);

describe("Spirit from quest rewards the build does not have (R-11h)", () => {
	const host = new EngineHost();
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});
	const spirit = async (xml: string) => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml,
			name: "oracle",
		});
		const { output } = await host.call<{ output: Record<string, number> }>(
			"calc",
			{ buildId, keys: ["Spirit", "SpiritUnreserved"] },
		);
		return { total: output.Spirit, unreserved: output.SpiritUnreserved };
	};

	test("[R-11h] the tree's Spirit quest rewards are the four the oracle writes", () => {
		const tree = JSON.parse(
			readFileSync(
				join(runtimePaths().pob2, "src", "TreeData", "1_0", "tree.json"),
				"utf8",
			),
		) as {
			nodes: Record<string, { isQuestReward?: boolean; stats?: string[] }>;
		};
		const ids = Object.entries(tree.nodes)
			.filter(
				([, n]) => n.isQuestReward && n.stats?.some((s) => /Spirit/.test(s)),
			)
			.map(([id]) => Number(id));
		expect(ids.sort((a, b) => a - b)).toEqual(SPIRIT_REWARDS);
	});

	test.fails("[R-11h] F7: each side says what its Spirit is without the rewards it lacks, as its own XML gives it", async () => {
		const report = await fixtureReport("F7", "pinnacle-boss");
		const expected = {
			guide: [
				"Gembloom Skull",
				"Gemcrust Skull",
				"Gemrot Skull",
				"Uhtred's Boon",
			],
			user: ["Uhtred's Boon"],
		};
		for (const side of ["guide", "user"] as const) {
			const xml = read(side);
			const missing = SPIRIT_REWARDS.filter((id) => !nodesOf(xml).includes(id));
			expect(missing).toHaveLength(expected[side].length);
			const own = await spirit(xml);
			const all = await spirit(withNodes(xml, missing));
			expect(all.total, side).toBeGreaterThan(own.total as number);
			const s = report.spirit?.[side];
			expect({ total: s?.total, unreserved: s?.unreserved }, side).toEqual(all);
			expect(s?.withoutAddedQuests, side).toEqual({
				names: expected[side],
				...own,
			});
		}
	}, 300_000);
});
