import { describe, expect, test } from "vitest";
import {
	allocModeLabel,
	weaponSetNodeLabel,
} from "../../src/report/tree-label.ts";

describe("weapon-set node labels", () => {
	test("alloc modes in words", () => {
		expect(allocModeLabel(0)).toBe("main tree");
		expect(allocModeLabel(1)).toBe("weapon set 1");
		expect(allocModeLabel(2)).toBe("weapon set 2");
	});

	test("label prefers the display name (near ...), then the unit name, then the id", () => {
		const names = { "100": "Evasion (near Beastial Skin)" };
		expect(weaponSetNodeLabel({ nodeId: 100, name: "Evasion" }, names)).toBe(
			"Evasion (near Beastial Skin)",
		);
		expect(weaponSetNodeLabel({ nodeId: 5, name: "Intelligence" }, names)).toBe(
			"Intelligence",
		);
		expect(weaponSetNodeLabel({ nodeId: 7, name: "" }, undefined)).toBe(
			"node 7",
		);
	});
});
