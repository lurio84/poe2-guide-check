import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { type BuildDiff, diffBuilds, readFacts } from "../../src/diff/index.ts";
import { normalizeItemText } from "../../src/diff/items.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { WEAPON_SWAP } from "../../src/diff/weaponsets.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-07 items part through the engine: coverage invariants on F4-F7 and synthetic edits of
// fixture XML (a unique's roll, a unique ID, a weapon-swap slot, a jewel). Contract: contracts/R-07-items.md.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
type Loaded = { buildId: number };

const nonTree = (d: BuildDiff) =>
	d.units.filter((u) => u.kind === "item" || u.kind === "jewel");
const same = (a: ItemFact | null, b: ItemFact | null) =>
	a === null || b === null
		? a === b
		: normalizeItemText(a.text) === normalizeItemText(b.text);

/** Replaces the body of `<Item id="N">` with `edit(body)`. */
function editItem(xml: string, id: number, edit: (body: string) => string) {
	const re = new RegExp(`(<Item id="${id}"[^>]*>)([\\s\\S]*?)(</Item>)`);
	expect(re.test(xml)).toBe(true);
	return xml.replace(
		re,
		(_m, a: string, body: string, c: string) => a + edit(body) + c,
	);
}

/** Item id equipped in a slot of the (single) item set. */
function slotItemId(xml: string, slot: string): number {
	const tag =
		xml.match(new RegExp(`<Slot\\b[^>]*\\bname="${slot}"[^>]*/>`))?.[0] ?? "";
	return Number(tag.match(/itemId="(\d+)"/)?.[1] ?? 0);
}

describe("item diff through the engine (R-07)", () => {
	let host: EngineHost;
	const diffXml = async (guideXml: string, userXml: string) => {
		const g = await host.call<Loaded>("load", { xml: guideXml });
		const u = await host.call<Loaded>("load", { xml: userXml });
		return diffBuilds(host, g.buildId, u.buildId);
	};
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-07] facts: every equipped slot of F7's guide, weapon swap included, and its 13 socketed jewels", async () => {
		const xml = xmlOf("F7/guide.txt");
		const u = await host.call<Loaded>("load", { xml });
		const f = await readFacts(host, u.buildId);
		const filled = new Map(
			f.items.slots
				.filter((s) => s.item !== null)
				.map((s) => [s.slot, s.item as ItemFact]),
		);
		for (const slot of [
			"Weapon 1",
			"Weapon 1 Swap",
			"Weapon 2",
			"Helmet",
			"Body Armour",
			"Gloves",
			"Boots",
			"Amulet",
			"Ring 1",
			"Ring 2",
			"Ring 3",
			"Belt",
			"Charm 1",
			"Flask 2",
		]) {
			expect(filled.has(slot), slot).toBe(true);
		}
		expect(filled.get("Weapon 2")?.name).toBe("Rathpith Globe");
		expect(filled.get("Weapon 2")?.rarity).toBe("UNIQUE");
		expect(filled.has("Weapon 2 Swap")).toBe(false);
		expect(f.items.slots.some((s) => s.slot.startsWith("Jewel"))).toBe(false);
		expect(f.items.jewels.map((j) => j.nodeId)).toEqual([
			15438, 22613, 23960, 26178, 31683, 32671, 33989, 36130, 38296, 48768,
			50864, 61419, 62152,
		]);
		expect(f.items.jewels.find((j) => j.nodeId === 50864)?.item.name).toBe(
			"Megalomaniac",
		);
		expect(await readFacts(host, u.buildId)).toEqual(f);
	});

	for (const pair of ["F4", "F5", "F6", "F7"]) {
		test(`[R-07] ${pair}: item units cover exactly the slots and sockets whose items differ`, async () => {
			const d = await diffXml(
				xmlOf(`${pair}/guide.txt`),
				xmlOf(`${pair}/user.txt`),
			);
			const side = (
				list: { slot: string; item: ItemFact | null }[],
				slot: string,
			) => list.find((s) => s.slot === slot)?.item ?? null;
			const slots = [
				...new Set(
					[...d.user.items.slots, ...d.guide.items.slots].map((s) => s.slot),
				),
			];
			// Weapon slots compare in the guide's set numbering (contracts/R-07-weaponsets.md, 2026-11-29).
			const swapped =
				(d as { weaponSetMapping?: string }).weaponSetMapping === "swapped";
			const userSlot = (s: string) => (swapped ? (WEAPON_SWAP[s] ?? s) : s);
			const expected = slots.filter(
				(s) =>
					!same(
						side(d.user.items.slots, userSlot(s)),
						side(d.guide.items.slots, s),
					),
			);
			const units = nonTree(d);
			expect(
				units
					.filter((u) => u.kind === "item")
					.map((u) => (u as { slot: string }).slot)
					.sort(),
			).toEqual(expected.sort());
			const jewel = (list: { nodeId: number; item: ItemFact }[], id: number) =>
				list.find((j) => j.nodeId === id)?.item ?? null;
			const sockets = [
				...new Set(
					[...d.user.items.jewels, ...d.guide.items.jewels].map(
						(j) => j.nodeId,
					),
				),
			];
			const expectedJ = sockets
				.filter(
					(id) =>
						!same(
							jewel(d.user.items.jewels, id),
							jewel(d.guide.items.jewels, id),
						),
				)
				.sort((a, b) => a - b);
			expect(
				units
					.filter((u) => u.kind === "jewel")
					.map((u) => (u as { nodeId: number }).nodeId),
			).toEqual(expectedJ);
			expect(units.length).toBeGreaterThan(0);
		});
	}

	test("[R-07] synthetic: the same unique with one worse roll is one unit flagged sameName; a new unique ID is none", async () => {
		const orig = xmlOf("F5/user.txt");
		const id = slotItemId(orig, "Weapon 1 Swap");
		const worse = editItem(orig, id, (b) =>
			b.replace("15% increased Attack Speed", "10% increased Attack Speed"),
		);
		const d = await diffXml(worse, orig);
		expect(nonTree(d)).toHaveLength(1);
		expect(nonTree(d)[0]).toMatchObject({
			kind: "item",
			slot: "Weapon 1 Swap",
			sameName: true,
		});
		expect(d.units).toHaveLength(1);
		const relabelled = editItem(orig, id, (b) =>
			b.replace(/Unique ID: \w+/, "Unique ID: 0123abcd"),
		);
		expect((await diffXml(relabelled, orig)).units).toEqual([]);
	});

	test("[R-07] synthetic: an emptied weapon-swap slot is one unit for that slot", async () => {
		const orig = xmlOf("F4/user.txt");
		const guide = orig.replace(
			/(<Slot\b[^>]*?)itemId="\d+"([^>]*\bname="Weapon 2 Swap")/,
			'$1itemId="0"$2',
		);
		expect(guide).not.toBe(orig);
		const d = await diffXml(guide, orig);
		expect(d.units).toHaveLength(1);
		expect(d.units[0]).toMatchObject({
			kind: "item",
			slot: "Weapon 2 Swap",
			guide: null,
			sameName: false,
		});
	});

	test("[R-07] synthetic: a jewel with a changed mod is one jewel unit for its socket; a renamed rare jewel is none", async () => {
		const orig = xmlOf("F5/user.txt");
		const socket =
			orig.match(/<Socket\b[^>]*>/g)?.find((t) => /nodeId="11753"/.test(t)) ??
			"";
		const id = Number(socket.match(/itemId="(\d+)"/)?.[1]);
		expect(id).toBeGreaterThan(0);
		const changed = editItem(orig, id, (b) =>
			b.replace(
				/^(\s*[+]?)(\d+)/m,
				(_m, pre: string, n: string) => `${pre}${Number(n) + 1}`,
			),
		);
		expect(changed).not.toBe(orig);
		const d = await diffXml(changed, orig);
		expect(d.units).toHaveLength(1);
		expect(d.units[0]).toMatchObject({
			kind: "jewel",
			nodeId: 11753,
			sameName: true,
		});
		const renamed = editItem(orig, id, (b) =>
			b.replace(/(Rarity: RARE\s*\n)[^\n]+/, "$1Renamed Jewel"),
		);
		expect(renamed).not.toBe(orig);
		expect((await diffXml(renamed, orig)).units).toEqual([]);
	});
});
