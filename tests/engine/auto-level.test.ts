import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { edit, itemBench, pct, TOL, xmlOf } from "./_item-edits.ts";

// R-06 (spec/R-06.md, "Level of an auto-level build"). PoB takes the level of such a build from its passives, and only
// after calculating. The F7 guide holds From Nothing in socket 22613, and seven of its passives have no other path:
// PoB's level box shows 100 with them and 98 without. The fixture itself is saved at a fixed 100.
const SOCKET = 22613;
const PLAIN =
	"Rarity: RARE\nTest Jewel\nEmerald\nImplicits: 0\n1% increased Movement Speed";
const FIXED = xmlOf("F7/guide.txt");
const KEYS = ["TotalEHP", "Life", "CombinedDPS", "Mana"];

/** `xml` saved at `level`, which PoB sets by itself (`auto`) or leaves alone. */
function saved(level: number, auto: boolean, xml = FIXED): string {
	const tag = /<Build [^>]*>/.exec(xml)?.[0] ?? "";
	return edit(
		xml,
		tag,
		tag
			.replace(/ level="\d+"/, ` level="${level}"`)
			.replace(
				/ characterLevelAutoMode="\w+"/,
				` characterLevelAutoMode="${auto}"`,
			),
	);
}

/** The build with a second passive tree, empty: a level 1 character. */
const twoTrees = (xml: string) =>
	edit(
		xml,
		"</Spec>",
		`</Spec>\n${(/<Spec [^>]*>/.exec(xml)?.[0] ?? "").replace(/ nodes="[^"]*"/, ' nodes=""')}</Spec>`,
	);

describe("[R-06-auto-level] a build whose level PoB takes from its passives", () => {
	let host: EngineHost;
	const bench = itemBench(() => host);
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-06-auto-level] saved at another level, it has the numbers of the level PoB shows, also after a weapon swap", async () => {
		const want = await bench.totals(await bench.load(FIXED), KEYS);
		const buildId = await bench.load(saved(40, true));
		expect(await bench.totals(buildId, KEYS)).toEqual(want);
		await host.call("weaponSetDps", { buildId });
		await host.call("weaponSetEhp", { buildId });
		expect(await bench.totals(buildId, KEYS)).toEqual(want);
		expect(await host.call("facts", { buildId })).toMatchObject({ level: 100 });
	}, 120_000);

	test("[R-06-auto-level] another of its trees gives the level of that tree", async () => {
		const sets = { specId: "2" };
		const read = async (xml: string) => {
			const { buildId } = await host.call<{ buildId: number }>("load", {
				xml,
				sets,
			});
			await host.call("weaponSetEhp", { buildId });
			const { level } = await host.call<{ level: number }>("facts", {
				buildId,
			});
			return { level, totals: await bench.totals(buildId, KEYS) };
		};
		const want = await read(twoTrees(saved(1, false)));
		expect(want.level).toBe(1);
		expect(await read(twoTrees(saved(100, true)))).toEqual(want);
	}, 120_000);

	test("[R-06-auto-level] a build with a fixed level keeps it", async () => {
		const buildId = await bench.load(saved(40, false));
		expect(await host.call("facts", { buildId })).toMatchObject({ level: 40 });
	}, 120_000);

	test("[R-06-auto-level] a change that takes passives keeps the level, and undo gives the numbers back", async () => {
		const measure = async (xml: string) => {
			const buildId = await bench.load(xml);
			const before = await bench.totals(buildId, KEYS);
			const mutate = async (m: object) =>
				(await host.call<{ token: number }>("mutate", { buildId, ...m })).token;
			const jewel = await mutate({
				kind: "jewelWithGrantedSockets",
				entries: [{ nodeId: SOCKET, text: PLAIN }],
			});
			// A second change, calculated once the passives of the first one are gone.
			const gloves = await mutate({ kind: "itemEquip", slot: "Gloves" });
			const after = await bench.totals(buildId, KEYS);
			await host.call("restore", { buildId, token: gloves });
			await host.call("restore", { buildId, token: jewel });
			expect(await bench.totals(buildId, KEYS)).toEqual(before);
			return after;
		};
		const want = await measure(FIXED);
		expect(await measure(saved(100, true))).toEqual(want);
	}, 120_000);

	test("[R-06-auto-level] the report measures that change, and shows the level used", async () => {
		const guide = edit(
			FIXED,
			/(?<=<Item id="6">)[\s\S]*?(?=<\/Item>)/,
			`\n${PLAIN}\n`,
		);
		const r = await bench.report(guide, saved(40, true));
		expect(r.failedChanges).toBeUndefined();
		const unit = r.units.find((u) => u.kind === "jewel");
		if (unit?.measuredBy !== "loop") throw new Error(`${unit?.measuredBy}`);
		const want = pct(
			await bench.oracle(r, FIXED, "dps"),
			await bench.oracle(r, guide, "dps"),
		);
		expect(want).toBeLessThan(-20);
		expect(Math.abs(unit.dpsPct - want)).toBeLessThan(TOL);
		expect(r.tree?.user).toMatchObject({ level: 100, savedLevel: 40 });
		expect(r.tree?.guide).not.toHaveProperty("savedLevel");
	}, 240_000);
});
