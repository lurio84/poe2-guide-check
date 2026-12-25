import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { edit, itemBench, pct, TOL, xmlOf } from "./_item-edits.ts";

// R-06 (spec/R-06.md, "Level of an auto-level build"). PoB takes the level of such a build from its passives, and only
// after calculating. The F7 guide holds From Nothing in socket 22613, and seven of its passives have no other path:
// PoB's level box shows 100 with them and 98 without. The fixture itself is saved at a fixed 100.
const PLAIN =
	"Rarity: RARE\nTest Jewel\nEmerald\nImplicits: 0\n1% increased Movement Speed";
const FIXED = xmlOf("F7/guide.txt");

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

/** The build on a second passive tree, empty: a level 1 character. */
const onSecondTree = (xml: string) =>
	edit(
		edit(xml, / activeSpec="1"/, ' activeSpec="2"'),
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

	test("[R-06-auto-level] loading a build says the level PoB shows for it", async () => {
		const level = async (xml: string) =>
			(await host.call<{ level: number }>("load", { xml })).level;
		expect(await level(saved(40, true))).toBe(100);
		expect(await level(onSecondTree(saved(100, true)))).toBe(1);
		expect(await level(saved(40, false))).toBe(40);
	}, 120_000);

	test("[R-06-auto-level] a guide whose passive grants a skill: every number is the one of the build fixed at its level", async () => {
		// An Infernalist with nothing but Surrender to Beidat, whose skill gives more spell damage: level 1. PoB gives the skill
		// the level of the character, also in its own copy of the guide, where the player's rows take it from.
		const beidat = edit(
			edit(
				FIXED,
				/<Build [^>]*>/,
				'<Build ascendClassName="Infernalist" characterLevelAutoMode="false" className="Witch" level="1" mainSocketGroup="8" targetVersion="0_1" viewMode="TREE">',
			),
			/<Spec [\s\S]*?<\/Spec>/,
			'<Spec ascendClassId="1" ascendancyInternalId="Witch1" classId="1" classInternalId="1" nodes="32699,63484,18158" treeVersion="1_0"><Overrides><VariantOverride effectId="60556" nodeId="18158"/></Overrides></Spec>',
		);
		const player = xmlOf("F7/user.txt");
		const want = await bench.report(beidat, player, "none");
		const covenant = (r: CompareReport) =>
			r.rows.find((w) => w.name === "Covenant of Beidat")?.dpsPercent;
		expect(covenant(want)).toBeGreaterThan(5);
		const call = vi.spyOn(host, "call");
		const got = await bench.report(saved(100, true, beidat), player, "none");
		const sent = call.mock.calls.map(([method, params]) => ({
			method,
			auto: /characterLevelAutoMode="true"/.test(
				JSON.stringify(params ?? {}).replaceAll('\\"', '"'),
			),
		}));
		call.mockRestore();
		expect(covenant(got)).toBe(covenant(want));
		expect(got).toEqual(want);
		// PoB gets the code as saved once, for its level; nothing is measured on that load.
		expect(sent.filter((c) => c.auto)).toEqual([
			{ method: "load", auto: true },
		]);
		expect(sent[sent.findIndex((c) => c.auto) + 1]?.method).toBe("load");
	}, 240_000);

	test("[R-06-auto-level] a jewel swap that takes passives is measured at the level shown, and the report says which one", async () => {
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
