import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";

// R-32a rule 3 (spec/R-32.md): a unique's variant, variant group and version (PoB2 #2726, v0.27.0)
// are matched independently from the `.build` hint, and the named choice's mods really apply.
// PoB writes every variant's and version's lines into the item text, so the XML alone cannot show
// which apply: each case loads the rebuild and reads a stat only the chosen lines move.

type Rebuilt = { xml: string; assumed: string[] };
type Calc = { output: Record<string, number> };

const file = (inventory_id: string, unique_name: string) =>
	parseBuildFile(
		JSON.stringify({
			name: "t",
			ascendancy: "Mercenary3",
			passives: [],
			skills: [],
			inventory_slots: [{ inventory_id, slot_x: 0, slot_y: 0, unique_name }],
		}),
	);
/** A calc output key that must be present. */
const num = (r: { out: Record<string, number> }, key: string): number => {
	const v = r.out[key];
	expect(v).toBeTypeOf("number");
	return v ?? Number.NaN;
};
const noteOn = (r: Rebuilt, title: string) =>
	r.assumed.filter((a) => a.includes(title));

describe("R-32a unique variants and versions", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	async function rebuild(slot: string, name: string, keys: string[]) {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file(slot, name),
		});
		await host.call("load", { xml: r.xml });
		const c = await host.call<Calc>("calc", { keys });
		return { ...r, out: c.output };
	}

	// Darkness Enthroned has both "Variant:" and "Version:" lines (independent choices):
	// "Flasks gain 0.17 charges per Second" is version 1 only, "(0.25-0.33)" version 2.
	test("[R-32] a variant+version unique applies the version and the variant it names", async () => {
		const keys = ["FlaskChargeGen"];
		const both = await rebuild(
			"Belt1",
			"Darkness Enthroned (Pre 1.0.0) (Helmet)",
			keys,
		);
		expect(both.xml).toMatch(/Darkness Enthroned[^<]*Selected Version: 1\b/);
		expect(both.xml).toMatch(/Darkness Enthroned[^<]*Selected Variant: 1\b/);
		expect(both.out.FlaskChargeGen).toBeCloseTo(0.17, 6);
		expect(noteOn(both, "Darkness Enthroned")).toEqual([]);

		// Only the version named: version 1 mods apply and the variant default is named.
		const version = await rebuild(
			"Belt1",
			"Darkness Enthroned (Pre 1.0.0)",
			keys,
		);
		expect(version.out.FlaskChargeGen).toBeCloseTo(0.17, 6);
		const vNotes = noteOn(version, "Darkness Enthroned");
		expect(vNotes).toHaveLength(1);
		expect(vNotes[0]).toMatch(/default variant \(Shield\)/);
		expect(vNotes[0]).not.toMatch(/default version/);

		// Only the variant named: the version stays PoB's default, "Current", and is named so.
		const variant = await rebuild("Belt1", "Darkness Enthroned (Helmet)", keys);
		expect(variant.xml).toMatch(/Darkness Enthroned[^<]*Selected Variant: 1\b/);
		expect(variant.out.FlaskChargeGen).toBeCloseTo(0.28, 6);
		const varNotes = noteOn(variant, "Darkness Enthroned");
		expect(varNotes).toHaveLength(1);
		expect(varNotes[0]).toMatch(/default version \(Current\)/);
		expect(varNotes[0]).not.toMatch(/default variant/);
	}, 120_000);

	// All-or-nothing: one part of "(A) (B)" that matches nothing drops the whole hint.
	test("[R-32] a two-part hint with an unknown part keeps every default", async () => {
		const r = await rebuild("Belt1", "Darkness Enthroned (Pre 1.0.0) (Nope)", [
			"FlaskChargeGen",
		]);
		expect(r.out.FlaskChargeGen).toBeCloseTo(0.28, 6);
		const notes = noteOn(r, "Darkness Enthroned");
		expect(notes).toHaveLength(1);
		expect(notes[0]).toMatch(/matches 'Nope'/);
		expect(notes[0]).toMatch(/default version \(Current\)/);
	}, 60_000);

	test("[R-32] a hint-less unique names the default version as (Current)", async () => {
		const r = await rebuild("Ring1", "Blackflame", []);
		const notes = noteOn(r, "Blackflame");
		expect(notes).toHaveLength(1);
		expect(notes[0]).toMatch(/default version \(Current\)/);
		expect(notes[0]).not.toMatch(/variant/);
	}, 60_000);

	// Sunsplinter groups its variants ("{group:N}", Selected Variant Group): group 1 picks the
	// maximum resistances. Default 1=1 is +1 Fire / +2 Cold / +3 Lightning; variant 5 is 3/1/2.
	test("[R-32] a grouped-variant unique applies the named variant in its group", async () => {
		const keys = [
			"MissingFireResist",
			"MissingColdResist",
			"MissingLightningResist",
		];
		const base = await rebuild("Offhand1", "Sunsplinter", keys);
		const named = await rebuild(
			"Offhand1",
			"Sunsplinter (Max Res: 3 Fire, 1 Cold, 2 Lightning)",
			keys,
		);
		expect(named.xml).toMatch(/Sunsplinter[^<]*Selected Variant Group: 1=5\b/);
		expect(
			num(named, "MissingFireResist") - num(base, "MissingFireResist"),
		).toBe(2);
		expect(
			num(named, "MissingColdResist") - num(base, "MissingColdResist"),
		).toBe(-1);
		expect(
			num(named, "MissingLightningResist") -
				num(base, "MissingLightningResist"),
		).toBe(-1);
		// Group 2 and the version were not named: both defaults are in the note, group 1 is not.
		const notes = noteOn(named, "Sunsplinter");
		expect(notes).toHaveLength(1);
		expect(notes[0]).toMatch(/group 2: /);
		expect(notes[0]).not.toMatch(/group 1: /);
		expect(notes[0]).toMatch(/default version \(Current\)/);
	}, 120_000);

	// "Level: 2 Cold, 1 Fire, 3 Lightning" is a group-2 variant of version 1 only.
	test("[R-32] a grouped variant PoB does not offer with the version is not claimed", async () => {
		const r = await rebuild(
			"Offhand1",
			"Sunsplinter (Level: 2 Cold, 1 Fire, 3 Lightning)",
			[],
		);
		expect(r.xml).toMatch(/Sunsplinter[^<]*Selected Variant Group: 2=13\b/);
		const notes = noteOn(r, "Sunsplinter");
		expect(notes).toHaveLength(1);
		expect(notes[0]).toMatch(/is not used/);
		expect(notes[0]).toMatch(/version Current/);

		// Named together with its version, it applies.
		const ok = await rebuild(
			"Offhand1",
			"Sunsplinter (Pre 1.0.0) (Level: 2 Cold, 1 Fire, 3 Lightning)",
			[],
		);
		expect(ok.xml).toMatch(/Sunsplinter[^<]*Selected Version: 1\b/);
		expect(ok.xml).toMatch(/Sunsplinter[^<]*Selected Variant Group: 2=7\b/);
		expect(noteOn(ok, "Sunsplinter").join()).not.toMatch(
			/group 2: |is not used/,
		);
	}, 120_000);
});
