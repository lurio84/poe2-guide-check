import { expect } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import {
	addItems,
	edit,
	type itemBench,
	pct,
	slot,
	socket,
} from "./_item-edits.ts";

// R-08-usable, R-08-jewel-place: the player's build XML with one of the guide's changes made by hand.

/** `<Item>` block in a slot of the active item set. */
export function itemIn(xml: string, slotName: string): string {
	const set = /<Items [^>]*activeItemSet="(\d+)"/.exec(xml)?.[1] ?? "1";
	const worn = new RegExp(
		`<ItemSet [^>]*id="${set}"[\\s\\S]*?<Slot [^>]*itemId="(\\d+)"[^>]*name="${slotName}"/>`,
	).exec(xml)?.[1];
	return itemById(xml, worn, slotName);
}

/** `<Item>` block of the jewel in a tree socket. */
export const jewelIn = (xml: string, nodeId: number): string =>
	itemById(
		xml,
		new RegExp(`<Socket itemId="(\\d+)" nodeId="${nodeId}"/>`).exec(xml)?.[1],
		`socket ${nodeId}`,
	);

function itemById(xml: string, id: string | undefined, where: string): string {
	const item = new RegExp(`<Item id="${id}"[\\s\\S]*?</Item>`).exec(xml)?.[0];
	if (!item) throw new Error(`no item in ${where}`);
	return item;
}

function store(xml: string, item: string): { xml: string; id: number } {
	const ids = [...xml.matchAll(/<Item id="(\d+)"/g)].map((m) => Number(m[1]));
	const id = Math.max(...ids) + 1;
	return {
		xml: addItems(
			xml,
			`${item.replace(/<Item id="\d+"/, `<Item id="${id}"`)}\n`,
		),
		id,
	};
}

export function wear(xml: string, slotName: string, item: string): string {
	const s = store(xml, item);
	return slot(s.xml, slotName, s.id);
}

export function socketed(xml: string, nodeId: number, item: string): string {
	const s = store(xml, item);
	// A tree without jewels is saved as an empty element.
	const xmlOpen = s.xml.replace("<Sockets/>", "<Sockets></Sockets>");
	return socket(xmlOpen, nodeId, s.id);
}

/** Allocates passives in the first (only) tree. */
export const allocate = (xml: string, nodeIds: readonly number[]): string =>
	edit(
		xml,
		/(?<=<Spec [^>]* nodes=")[^"]*/,
		`${/<Spec [^>]* nodes="([^"]*)/.exec(xml)?.[1]},${nodeIds.join(",")}`,
	);

/** Turns weapon-set passives into normal ones: they leave the lists of their set. */
export const promote = (xml: string, nodeIds: readonly number[]): string =>
	edit(
		xml,
		/<Spec [\s\S]*?<\/Spec>/,
		(/<Spec [\s\S]*?<\/Spec>/.exec(xml)?.[0] ?? "").replace(
			/(<WeaponSet\d nodes=")([^"]*)"/g,
			(_, open: string, list: string) =>
				`${open}${list
					.split(",")
					.filter((id) => !nodeIds.includes(Number(id)))
					.join(",")}"`,
		),
	);

/** Sets the level, and the corruption's extra level, of every copy of a gem. */
export function gemLevel(
	xml: string,
	name: string,
	level: number,
	corruptLevel = 0,
): string {
	const out = xml.replace(
		new RegExp(`<Gem [^>]*nameSpec="${name}"[^>]*>`, "g"),
		(gem) =>
			gem
				.replace(/ level="\d+"/, ` level="${level}"`)
				.replace(/ corruptLevel="\d+"/, ` corruptLevel="${corruptLevel}"`)
				.replace(
					/ corrupted="\w+"/,
					` corrupted="${corruptLevel > 0 ? "true" : "nil"}"`,
				),
	);
	expect(out).not.toBe(xml);
	return out;
}

/** Percent change PoB gives when `after` is loaded fresh in place of `before`, under the report's config. */
export async function impact(
	bench: Pick<ReturnType<typeof itemBench>, "oracle">,
	r: CompareReport,
	before: string,
	after: string,
): Promise<{ dps: number; ehp: number }> {
	const change = async (key: "dps" | "ehp") =>
		pct(await bench.oracle(r, before, key), await bench.oracle(r, after, key));
	return { dps: await change("dps"), ehp: await change("ehp") };
}
