import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import {
	compare,
	expectReal,
	hold,
	mirrorSets,
	rare,
	textIn,
	unitOf,
	xmlOf,
} from "./_weapon-pairs.ts";

// R-08-swap item 9 (spec/R-08-swap.md). F7 user with the F6 user's quarterstaff in weapon set 1: PoB2 rewrites
// which weapon sets a skill group is used in as the active set and the weapons change.

const USER = xmlOf("F7", "user");
const SHIELD = textIn(USER, "Weapon 2");
const MACE = rare("Test Mace", "Slim Mace", "+30 to Strength");
const withQuarterstaff = hold(
	USER,
	textIn(xmlOf("F6", "user"), "Weapon 1"),
	null,
);

let host: EngineHost;
beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

describe("undo keeps each skill group's weapon sets (R-08-swap item 9)", () => {
	test("[R-08-swap] measuring the other weapon set and going back leaves the groups as they were", async () => {
		type Facts = { skills: { groups: unknown[] } };
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: withQuarterstaff,
		});
		const groups = async () =>
			(await host.call<Facts>("facts", { buildId })).skills.groups;
		const before = await groups();
		const { token } = await host.call<{ token: number }>("mutate", {
			buildId,
			kind: "weaponSet",
			set: 2,
		});
		// Guards the case: without a change of flags this test proves nothing.
		expect(await groups()).not.toEqual(before);
		await host.call("restore", { buildId, token });
		expect(await groups()).toEqual(before);
	}, 120_000);

	test("[R-08-swap] with swapped weapon sets such a swap is measured instead of stopping the report", async () => {
		const user = mirrorSets(withQuarterstaff);
		const r = await compare(host, hold(USER, MACE, SHIELD), user);
		expect(r.weaponSetMapping).toBe("swapped");
		const u = unitOf(r, "Weapon 1");
		expect(u.setKey).toBe("slotset:Weapon 1+Weapon 2");
		await expectReal(host, r, u, user, hold(user, MACE, SHIELD, " Swap"));
	}, 120_000);
});
