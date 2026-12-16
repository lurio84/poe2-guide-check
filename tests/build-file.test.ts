import { describe, expect, test } from "vitest";
import { ascendancyClass, parseBuildFile } from "../src/input/build-file.ts";

const fixture = `{
  "name": "Test Build",
  "author": "Tester",
  "link": "https://example.invalid/guide",
  "ascendancy": "Mercenary3",
  "extra_unknown": true,
  "passives": [
    { "id": "projectiles18" },
    { "id": "fire64_" },
    { "id": "life12" },
    { "id": "damage7", "weapon_set": 1 },
    { "id": "damage8", "weapon_set": 2 },
    { "id": "mana3_", "weapon_set": 1 }
  ],
  "skills": [
    {
      "id": "Metadata/Items/Gem/SkillGemExample",
      "level_interval": [1, 40],
      "support_skills": [
        { "id": "Metadata/Items/Gem/SupportGemOne", "level_interval": [10, 40] },
        "Metadata/Items/Gem/SupportGemTwo"
      ]
    },
    {
      "id": "Metadata/Items/Gem/SkillGemOther",
      "support_skills": []
    }
  ],
  "inventory_slots": [
    {
      "inventory_id": "Weapon1",
      "slot_x": 0,
      "slot_y": 0,
      "additional_text": "Example Bow\\n1. +10 to Dexterity\\n2. 20% increased Damage"
    },
    {
      "inventory_id": "Helm1",
      "slot_x": 0,
      "slot_y": 0,
      "level_interval": [20, 60],
      "additional_text": "Example Helmet\\n1. +50 to maximum Life"
    },
    {
      "inventory_id": "Amulet1",
      "slot_x": 0,
      "slot_y": 0,
      "unique_name": "Example Unique (life)"
    }
  ]
}`;
interface Raw {
	[k: string]: unknown;
	passives: { weapon_set?: unknown }[];
	skills: {
		level_interval?: unknown;
		support_skills: { id?: unknown; level_interval?: unknown }[];
	}[];
	inventory_slots: { slot_x?: unknown; level_interval?: unknown }[];
}
function at<T>(a: T[], i: number): T {
	const v = a[i];
	if (v === undefined) throw new Error(`no element ${i}`);
	return v;
}
const base = () => JSON.parse(fixture) as Raw;
const parse = (o: unknown) => parseBuildFile(JSON.stringify(o));

describe("parseBuildFile", () => {
	test("parses a valid file", () => {
		const b = parseBuildFile(fixture);
		expect(b.name).toBe("Test Build");
		expect(b.author).toBe("Tester");
		expect(b.link).toBe("https://example.invalid/guide");
		expect(b.ascendancy).toBe("Mercenary3");
		expect(b.passives).toHaveLength(6);
		expect(b.passives[0]).toEqual({ id: "projectiles18" });
		expect(b.passives[3]).toEqual({ id: "damage7", weaponSet: 1 });
		expect(b.passives[4]?.weaponSet).toBe(2);
		expect(b.skills).toHaveLength(2);
		expect(b.skills[0]?.levelInterval).toEqual([1, 40]);
		expect(b.skills[0]?.supports).toEqual([
			{ id: "Metadata/Items/Gem/SupportGemOne", levelInterval: [10, 40] },
			{ id: "Metadata/Items/Gem/SupportGemTwo" },
		]);
		expect(b.skills[1]?.supports).toEqual([]);
	});

	test("splits item text into base name and mods without numbering", () => {
		const b = parseBuildFile(fixture);
		expect(b.items).toHaveLength(3);
		expect(b.items[0]).toMatchObject({
			inventoryId: "Weapon1",
			baseName: "Example Bow",
			mods: ["+10 to Dexterity", "20% increased Damage"],
		});
		expect(b.items[1]?.levelInterval).toEqual([20, 60]);
		expect(b.items[2]).toMatchObject({
			uniqueName: "Example Unique (life)",
			mods: [],
		});
		expect(b.items[2]?.baseName).toBeUndefined();
	});

	test("accepts a leading UTF-8 BOM and optional top-level fields missing", () => {
		const o = base();
		delete o.author;
		delete o.link;
		const b = parseBuildFile(`\uFEFF${JSON.stringify(o)}`);
		expect(b.author).toBeUndefined();
		expect(b.link).toBeUndefined();
	});

	test("rejects non-JSON and non-object input", () => {
		expect(() => parseBuildFile("not json")).toThrow(/not valid JSON/);
		expect(() => parseBuildFile("[]")).toThrow(/must be a JSON object/);
	});

	test("names the path of a missing top-level field", () => {
		const o = base();
		delete o.ascendancy;
		expect(() => parse(o)).toThrow(/ascendancy must be a string/);
		const p = base();
		p.passives = undefined as never;
		expect(() => parse(p)).toThrow(/passives must be an array/);
	});

	test("rejects a bad weapon_set with its path", () => {
		const o = base();
		at(o.passives, 2).weapon_set = 4;
		expect(() => parse(o)).toThrow(
			/passives\[2\]\.weapon_set must be 1, 2 or 3/,
		);
	});

	test("[R-32] reads PoB exporter's weapon_set 0 as a base node", () => {
		const o = base();
		at(o.passives, 0).weapon_set = 0;
		const b = parse(o);
		expect(b.passives[0]).toEqual({ id: "projectiles18" });
		expect(b.passives[3]).toEqual({ id: "damage7", weaponSet: 1 });
	});

	test("[R-32] reads a missing slot_y as 0 and still rejects an ill-typed one", () => {
		const o = base();
		delete (at(o.inventory_slots, 0) as Record<string, unknown>).slot_y;
		expect(parse(o).items[0]?.slotY).toBe(0);
		const p = base();
		(at(p.inventory_slots, 0) as Record<string, unknown>).slot_y = "0";
		expect(() => parse(p)).toThrow(
			/inventory_slots\[0\]\.slot_y must be a number/,
		);
	});

	test("[R-32] strips only a numbered prefix followed by whitespace, keeping a leading decimal", () => {
		const o = base() as Raw & {
			inventory_slots: { additional_text?: string }[];
		};
		at(o.inventory_slots, 0).additional_text =
			"Example Bow\n0.4% of Physical Attack Damage Leeched as Life\n2. 0.5% increased Damage";
		expect(parse(o).items[0]?.mods).toEqual([
			"0.4% of Physical Attack Damage Leeched as Life",
			"0.5% increased Damage",
		]);
	});

	test("[R-32] reads PoB exporter's {} for an empty top-level list", () => {
		const o = base() as unknown as Record<string, unknown>;
		o.passives = {};
		o.skills = {};
		o.inventory_slots = {};
		const b = parse(o);
		expect(b.passives).toEqual([]);
		expect(b.skills).toEqual([]);
		expect(b.items).toEqual([]);
		const p = base() as unknown as Record<string, unknown>;
		p.passives = { a: 1 };
		expect(() => parse(p)).toThrow(/passives must be an array/);
	});

	test("rejects bad level intervals", () => {
		const a = base();
		at(a.skills, 0).level_interval = [40, 1];
		expect(() => parse(a)).toThrow(
			/skills\[0\]\.level_interval must have min <= max/,
		);
		const b = base();
		at(b.inventory_slots, 1).level_interval = [1];
		expect(() => parse(b)).toThrow(
			/inventory_slots\[1\]\.level_interval must be two numbers/,
		);
		const c = base();
		at(at(c.skills, 0).support_skills, 0).level_interval = ["a", "b"];
		expect(() => parse(c)).toThrow(
			/skills\[0\]\.support_skills\[0\]\.level_interval must be two numbers/,
		);
	});

	test("rejects ill-typed ids with the nested path", () => {
		const o = base();
		at(o.skills, 1).support_skills = [{ id: 5 }];
		expect(() => parse(o)).toThrow(
			/skills\[1\]\.support_skills\[0\]\.id must be a string/,
		);
		const p = base();
		at(p.inventory_slots, 0).slot_x = "0";
		expect(() => parse(p)).toThrow(
			/inventory_slots\[0\]\.slot_x must be a number/,
		);
	});
});

describe("ascendancyClass", () => {
	test("drops the trailing digits", () => {
		expect(ascendancyClass("Mercenary3")).toBe("Mercenary");
		expect(ascendancyClass("Witchhunter")).toBe("Witchhunter");
	});
});
