import { readFileSync } from "node:fs";
import { expect } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import type { EngineHost } from "../../src/engine/host.ts";
import { replaceChecked } from "./_synthetic-weapons.ts";

// Shared by the R-08-weapon-pair tests (spec/R-08-weapon-pair.md). Every guide is the user's own build plus a
// weapon edit, and no preset is used, so both sides keep the saved config and an expected value is that same
// edit loaded fresh and read with `calc` (never pasted, never through a mutation of ours).

/** Percentage points, as tests/engine/loop-items.test.ts. */
const TOL = 0.01;

export const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${id}/${side}.txt`, "utf8"));

/** An item text, or null for an empty hand. */
export type Hand = string | null;
/** "" = weapon set 1, " Swap" = set 2, " Set 3" = set 3. */
type SetSuffix = "" | " Swap" | " Set 3";

const slotRe = (slot: string) =>
	new RegExp(`(<Slot itemId=")(\\d+)(" itemPbURL="" name="${slot}"/>)`);

/** Text of the item in `slot` (the 1.0 fixtures have one item set, or the first one is active). */
export function textIn(xml: string, slot: string): string {
	const id = slotRe(slot).exec(xml)?.[2];
	const text = new RegExp(`<Item id="${id}">([\\s\\S]*?)</Item>`).exec(
		xml,
	)?.[1];
	if (!text) throw new Error(`fixture changed: nothing in ${slot}`);
	return text.trim();
}

export const rare = (name: string, base: string, ...mods: string[]) =>
	["Rarity: RARE", name, base, "Implicits: 0", ...mods].join("\n");

let nextItemId = 9001;
/** Wears `text` in `slot` (null empties it). */
export function wear(xml: string, slot: string, text: Hand): string {
	const id = text === null ? 0 : nextItemId++;
	const out = xml.replace(slotRe(slot), `$1${id}$3`);
	if (slotRe(slot).exec(out)?.[2] !== String(id))
		throw new Error(`synthetic edit: no slot ${slot}`);
	return text === null
		? out
		: replaceChecked(
				out,
				/<ItemSet /,
				`<Item id="${id}">\n${text}\n</Item>\n\t\t<ItemSet `,
			);
}

/** The build holding exactly these two hands in one weapon set. */
export const hold = (
	xml: string,
	main: Hand,
	off: Hand,
	set: SetSuffix = "",
): string => wear(wear(xml, `Weapon 1${set}`, main), `Weapon 2${set}`, off);

/**
 * The same character with its main skill usable in weapon set 1 only: the report measures DPS in the set where that
 * skill does more (R-17u), and a test weapon in set 1 can be worse than the character's own in set 2.
 */
export function mainInSet1(xml: string): string {
	const main = Number(/mainSocketGroup="(\d+)"/.exec(xml)?.[1]);
	let group = 0;
	return xml.replace(/<Skill [^>]*>/g, (tag) => {
		group++;
		return group === main
			? tag.replace(/ set([23])="\w+"/g, ' set$1="false"')
			: tag;
	});
}

/** The same character with weapon sets 1 and 2 exchanged, as weapon-set-measure.test.ts. */
export function mirrorSets(xml: string): string {
	const other = (n: string) => (n === "1" ? "2" : "1");
	return xml
		.replace(
			/\b(name|slot)="(Weapon [12])( Swap)?"/g,
			(_m, attr: string, slot: string, swap?: string) =>
				`${attr}="${slot}${swap ? "" : " Swap"}"`,
		)
		.replace(/<WeaponSet([12]) /g, (_m, n: string) => `<WeaponSet${other(n)} `)
		.replace(/\bset1="(\w+)" set2="(\w+)"/g, 'set1="$2" set2="$1"')
		.replace(/\bweaponSet="([12])"/g, (_m, n) => `weaponSet="${other(n)}"`);
}

export type Unit = {
	kind: string;
	slot: string;
	measuredBy: string;
	reason?: string;
	note?: string;
	dpsPct?: number;
	ehpPct?: number;
	setKey?: string;
};
export function unitOf(r: CompareReport, slot: string): Unit {
	const found = (r.units as unknown as Unit[]).find(
		(u) => u.kind === "item" && u.slot === slot,
	);
	if (!found) throw new Error(`no item unit for ${slot}`);
	return found;
}
export const rowOf = (r: CompareReport, slot: string) =>
	r.rows.find((x) => x.key === `slot:${slot}`);

/** What the change from `user` to `after` really does, both read from a fresh load as saved. */
export async function realGain(
	host: EngineHost,
	stat: string,
	user: string,
	after: string,
): Promise<{ dps: number; ehp: number }> {
	const read = async (xml: string) => {
		const { buildId } = await host.call<{ buildId: number }>("load", { xml });
		const { output } = await host.call<{ output: Record<string, number> }>(
			"calc",
			{ buildId, keys: [stat, "TotalEHP"] },
		);
		return [output[stat], output.TotalEHP] as [number, number];
	};
	const [a, b] = [await read(user), await read(after)];
	const pct = (x: number, y: number) => ((y - x) / Math.abs(x)) * 100;
	return { dps: pct(a[0], b[0]), ehp: pct(a[1], b[1]) };
}

/** The figures of a unit or a Compare row equal those of the build really saved as `after`. */
export async function expectReal(
	host: EngineHost,
	r: CompareReport,
	got: {
		dpsPct?: number;
		ehpPct?: number;
		dpsPercent?: number;
		ehpPercent?: number;
	},
	user: string,
	after: string,
): Promise<void> {
	const real = await realGain(host, r.dpsStat, user, after);
	for (const [what, actual, expected] of [
		["DPS", got.dpsPct ?? got.dpsPercent, real.dps],
		["EHP", got.ehpPct ?? got.ehpPercent, real.ehp],
	] as const) {
		expect(
			Math.abs((actual ?? Number.NaN) - expected),
			`${what}: got ${actual}, really ${expected}`,
		).toBeLessThan(TOL);
	}
}

export const compare = (host: EngineHost, guide: string, user: string) =>
	compareReport(host, guide, user);
