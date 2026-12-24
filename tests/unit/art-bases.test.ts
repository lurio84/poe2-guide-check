import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";

const { bases } = await import(
	pathToFileURL(resolve("scripts/art/pob.mjs")).href
);

const SWORDS = `return function(itemBases)
itemBases["Metadata/Items/Weapons/TwoHandWeapons/TwoHandSwords/A1Unique"] = {
	name = "Khanda",
	type = "Two Hand Sword",
	hidden = true,
	tags = { twohand = true, two_hand_weapon = true, },
}
itemBases["Metadata/Items/Weapons/TwoHandWeapons/TwoHandSwords/A1"] = {
	name = "Khanda",
	type = "Two Hand Sword",
	tags = { twohand = true, two_hand_weapon = true, },
}
itemBases["Dull Hatchet"] = {
	type = "One Hand Axe",
	tags = { one_hand_weapon = true, },
}
end
`;

test("[R-11-html] the art scripts look base types up by name, whether PoB2 keys them by id or by name", () => {
	const src = mkdtempSync(join(tmpdir(), "poe2gc-bases-"));
	try {
		mkdirSync(join(src, "Data", "Bases"), { recursive: true });
		writeFileSync(join(src, "Data", "Bases", "sword.lua"), SWORDS);
		expect(bases(src)).toEqual([
			{
				name: "Khanda",
				type: "Two Hand Sword",
				h: 2,
				hidden: false,
				file: "sword.lua",
			},
			{
				name: "Dull Hatchet",
				type: "One Hand Axe",
				h: 1,
				hidden: false,
				file: "sword.lua",
			},
		]);
	} finally {
		rmSync(src, { recursive: true, force: true });
	}
});
