import { readFileSync } from "node:fs";
import { expect } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import type { EngineHost } from "../../src/engine/host.ts";

// XML edits and PoB oracles shared by the charm and jewel tests (charm-slots-stored-jewels, same-item-other-slot).

/** assumed: percentage points, as tests/engine/loop-items.test.ts. */
export const TOL = 0.01;

export const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

/** One replacement that must change something. */
export function edit(xml: string, from: string | RegExp, to: string): string {
	const out = xml.replace(from, () => to);
	expect(out, String(from)).not.toBe(xml);
	return out;
}

/** Puts an item (0 = empty) in a slot of the active item set; `ticked` = PoB's "active" box. */
export function slot(xml: string, name: string, itemId: number, ticked = true) {
	const setId = /<Items [^>]*activeItemSet="(\d+)"/.exec(xml)?.[1] ?? "1";
	const itemSet = new RegExp(
		`<ItemSet [^>]*id="${setId}"[\\s\\S]*?</ItemSet>`,
	).exec(xml)?.[0];
	expect(itemSet, `item set ${setId}`).toBeTruthy();
	const cleared = (itemSet ?? "").replace(
		new RegExp(`\\s*<Slot [^>]*name="${name}"/>`),
		"",
	);
	return edit(
		xml,
		itemSet ?? "",
		edit(
			cleared,
			"</ItemSet>",
			`<Slot ${ticked ? 'active="true" ' : ""}itemId="${itemId}" itemPbURL="" name="${name}"/>\n</ItemSet>`,
		),
	);
}

export const slots = (
	xml: string,
	items: Record<string, number>,
	ticked = true,
): string =>
	Object.entries(items).reduce(
		(out, [name, id]) => slot(out, name, id, ticked),
		xml,
	);

/** Adds items (`<Item id="N">` blocks) to the build's item list. */
export const addItems = (xml: string, items: string) =>
	edit(xml, "<ItemSet ", `${items}<ItemSet `);

/** Appends an explicit mod line to `<Item id="N">`. */
export function addMod(xml: string, itemId: number, line: string): string {
	const item = new RegExp(`<Item id="${itemId}">[\\s\\S]*?</Item>`).exec(
		xml,
	)?.[0];
	expect(item, `item ${itemId}`).toBeTruthy();
	return edit(
		xml,
		item ?? "",
		(item ?? "").replace(/(\s*<ModRange|\s*<\/Item>)/, `\n${line}$1`),
	);
}

/** The jewel stored for a tree socket (null = none). */
export function socket(
	xml: string,
	nodeId: number,
	itemId: number | null,
): string {
	const cleared = xml.replace(
		new RegExp(`<Socket itemId="\\d+" nodeId="${nodeId}"/>`),
		"",
	);
	return itemId === null
		? cleared
		: edit(
				cleared,
				"</Sockets>",
				`<Socket itemId="${itemId}" nodeId="${nodeId}"/></Sockets>`,
			);
}

/** The build as saved with another weapon set in use. */
export const savedInSet = (xml: string, set: number) =>
	xml.replace(/\bweaponSet="\d"/g, `weaponSet="${set}"`);

export const pct = (before: number, after: number) =>
	((after - before) / before) * 100;

export type Totals = Record<string, number>;
export type Preset = "pinnacle-boss" | "none";

/** Reports and PoB totals on one engine; `host` is read at call time (it starts in `beforeAll`). */
export function itemBench(host: () => EngineHost) {
	const reports = new Map<string, Promise<CompareReport>>();

	/** One report per pair, shared by the tests that read it. */
	function report(
		guide: string,
		user: string,
		preset: Preset = "pinnacle-boss",
	): Promise<CompareReport> {
		const key = `${preset}\0${guide}\0${user}`;
		const cached = reports.get(key);
		if (cached) return cached;
		const made = compareReport(host(), guide, user, { preset });
		reports.set(key, made);
		return made;
	}
	const load = async (xml: string) =>
		(await host().call<{ buildId: number }>("load", { xml })).buildId;
	const totals = async (buildId: number, keys: string[]) =>
		(await host().call<{ output: Totals }>("calc", { buildId, keys })).output;

	/**
	 * PoB's own number for `xml` as the user, under the config the report measured the user with: its realistic
	 * config, or the saved one with preset "none". EHP is read in the weapon set the report measured.
	 */
	async function oracle(
		r: CompareReport,
		xml: string,
		key: "dps" | "ehp",
	): Promise<number> {
		const measured = r.basis.ehpWeaponSet?.user.measured ?? 0;
		expect(measured).toBeGreaterThan(0);
		const buildId = await load(key === "ehp" ? savedInSet(xml, measured) : xml);
		if (r.realisticConfig)
			await host().call("mutate", {
				buildId,
				kind: "configBatch",
				reset: true,
				values: r.realisticConfig.user.values,
				questNodes: true,
				customMods: [],
			});
		const stat = key === "ehp" ? "TotalEHP" : r.dpsStat;
		return (await totals(buildId, [stat]))[stat] ?? Number.NaN;
	}
	return { report, load, totals, oracle };
}
