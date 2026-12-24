import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { addGem, groupOf, inFullDps, supportTag } from "./_group-edits.ts";
import { edit, itemBench, pct, TOL, xmlOf } from "./_item-edits.ts";

// R-06 (spec/R-06.md, groups "socketed in" an item slot). The user's Whirling Slash group is saved with
// slot="Weapon 1" and no supports; the F7 user's Weapon 1 grants Shard of Winter. The guide adds a support, so
// PoB copies it to Shard of Winter and clears the slot. Shard of Winter counts in Full DPS: there it shows.

const F7 = xmlOf("F7/user.txt");
const counted = inFullDps(F7, "Shard of Winter");
const group = groupOf(counted, "Whirling Slash");
const USER = edit(
	counted,
	group,
	edit(group, "<Skill ", '<Skill slot="Weapon 1" '),
);
const SUPPORT = supportTag("Elemental Focus", "SupportElementalFocusPlayer");
const GUIDE = addGem(USER, "Whirling Slash", SUPPORT);

describe("[R-06-group-slot] a group socketed in an item slot", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const { report, load, oracle } = itemBench(() => host);

	test.fails("[R-06-group-slot] the guide's support in it is measured as PoB loads it", async () => {
		const r = await report(GUIDE, USER, "none");
		const unit = r.units.find(
			(u) => u.kind === "support" && u.name === "Elemental Focus",
		);
		if (unit?.measuredBy !== "loop") throw new Error("not a loop unit");
		const want = pct(
			await oracle(r, USER, "dps"),
			await oracle(r, GUIDE, "dps"),
		);
		expect(Math.abs(unit.dpsPct - want)).toBeLessThan(TOL);
	}, 300_000);

	test.fails("[R-06-group-slot] undo leaves the build as it was: measured twice, it reads the same", async () => {
		const buildId = await load(USER);
		const facts = () => host.call("facts", { buildId });
		const before = await facts();
		const unit = (id: string) => ({
			id,
			kind: "gem",
			ops: [
				{
					kind: "gemAdd",
					group: 6,
					guideGroup: 6,
					guideGem: 2,
					guideSkillId: "SupportElementalFocusPlayer",
					guideNameSpec: "Elemental Focus",
				},
			],
		});
		const { units } = await host.call<{ units: { dpsPct: number }[] }>(
			"loopMeasure",
			{
				buildId,
				xml: GUIDE,
				stat: "FullDPS",
				units: [unit("first"), unit("second")],
			},
		);
		expect(units[0]?.dpsPct).toBeGreaterThan(1);
		expect(units[1]?.dpsPct).toBe(units[0]?.dpsPct);
		expect(await facts()).toEqual(before);
	}, 300_000);
});
