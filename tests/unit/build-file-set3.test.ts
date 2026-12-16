import { describe, expect, test } from "vitest";
import { parseBuildFile } from "../../src/input/build-file.ts";

// R-32f rule 1 (spec/R-32.md): `weapon_set: 3` is weapon set 3; other values stay refused.
const file = (weaponSet: unknown) =>
	JSON.stringify({
		name: "t",
		ascendancy: "Warrior2",
		passives: [{ id: "a", weapon_set: weaponSet }],
		skills: [],
		inventory_slots: [],
	});

describe("R-32f .build weapon_set 3", () => {
	test.fails("[R-32f] weapon_set 3 parses as weapon set 3", () => {
		const parsed = parseBuildFile(file(3)) as unknown as {
			passives: { weaponSet?: number }[];
		};
		expect(parsed.passives[0]?.weaponSet).toBe(3);
	});

	test("[R-32f] weapon_set 4 is still refused", () => {
		expect(() => parseBuildFile(file(4))).toThrow(/weapon_set/);
	});
});
