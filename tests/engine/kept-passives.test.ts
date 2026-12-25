import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";
import { edit, itemBench, pct, TOL, xmlOf } from "./_item-edits.ts";

// R-08-kept-passives (spec/R-08-kept-passives.md). The F7 guide holds From Nothing (item 6) in socket 22613, and seven
// of its passives have no other path. Here it is the player, against itself with a plain jewel there.
const SOCKET = 22613;
const PLAYER = xmlOf("F7/guide.txt");
const PLAIN =
	"Rarity: RARE\nTest Jewel\nEmerald\nImplicits: 0\n1% increased Movement Speed";
const GUIDE = edit(
	PLAYER,
	/(?<=<Item id="6">)[\s\S]*?(?=<\/Item>)/,
	`\n${PLAIN}\n`,
);

describe("a jewel that keeps passives (R-08-kept-passives)", () => {
	let host: EngineHost;
	const bench = itemBench(() => host);
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-08-kept-passives] the swap is measured without them, and the row says how many", async () => {
		const r = await bench.report(GUIDE, PLAYER);
		const change = async (key: "dps" | "ehp") =>
			pct(
				await bench.oracle(r, PLAYER, key),
				await bench.oracle(r, GUIDE, key),
			);
		const dps = await change("dps");
		expect(dps).toBeLessThan(-20);
		const unit = r.units.find((u) => u.kind === "jewel");
		if (unit?.measuredBy !== "loop") throw new Error(`${unit?.measuredBy}`);
		expect(unit).toMatchObject({
			nodeId: SOCKET,
			note: "7 passives depend on this jewel",
		});
		expect(Math.abs(unit.dpsPct - dps)).toBeLessThan(TOL);
		expect(Math.abs(unit.ehpPct - (await change("ehp")))).toBeLessThan(TOL);
		expect(r.rows.some((x) => x.key === `jewel:${SOCKET}`)).toBe(false);
		const [first, ...others] = buildRankedDifferences(r).filter((e) =>
			/jewel/i.test(`${e.key} ${e.name}`),
		);
		expect(others).toEqual([]);
		expect(first?.verdict).toBe("keep-yours");
		expect(first?.flags).toContain("7 passives depend on this jewel");
	}, 240_000);

	test("[R-08-kept-passives] [R-08-jewel-place] a jewel tried in its socket is measured without them too", async () => {
		const buildId = await bench.load(PLAYER);
		const keys = ["TotalEHP", "CombinedDPS", "Life"];
		const before = await bench.totals(buildId, keys);
		const { jewels } = await host.call<{
			jewels: { places: Record<string, unknown>[] }[];
		}>("jewelPlaces", {
			buildId,
			stat: "CombinedDPS",
			keepers: [SOCKET],
			jewels: [{ id: "a", text: PLAIN }],
		});
		const real = await bench.totals(await bench.load(GUIDE), keys);
		const place = jewels[0]?.places.find((p) => p.nodeId === SOCKET);
		expect(place).toMatchObject({ points: 0, lostPassives: 7 });
		expect(place?.dpsPct).toBeCloseTo(
			pct(before.CombinedDPS ?? 0, real.CombinedDPS ?? 0),
			2,
		);
		expect(place?.ehpPct).toBeCloseTo(
			pct(before.TotalEHP ?? 0, real.TotalEHP ?? 0),
			2,
		);
		// The build is as it was.
		expect(await bench.totals(buildId, keys)).toEqual(before);
	}, 120_000);

	test("[R-08-kept-passives] undoing the swap gives the passives back", async () => {
		const buildId = await bench.load(PLAYER);
		const read = async () => ({
			facts: await host.call("facts", { buildId }),
			calc: await bench.totals(buildId, ["TotalEHP", "CombinedDPS", "Life"]),
		});
		const before = await read();
		const { token } = await host.call<{ token: number }>("mutate", {
			buildId,
			kind: "jewelWithGrantedSockets",
			entries: [{ nodeId: SOCKET, text: PLAIN }],
		});
		expect((await read()).calc).not.toEqual(before.calc);
		await host.call("restore", { buildId, token });
		expect(await read()).toEqual(before);
	}, 120_000);
});
