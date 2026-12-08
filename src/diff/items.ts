/** R-07 units (4) item slot, (5) jewel socket. Contracts: contracts/R-07-items.md, contracts/R-07-weaponsets.md. */
import type { ItemFact, ItemsFacts } from "./types.ts";
import { WEAPON_SWAP, type WeaponSetMapping } from "./weaponsets.ts";

export type ItemUnit = {
	kind: "item";
	/** Slot name in the guide's weapon-set numbering. */
	slot: string;
	/** The user's own slot, only when it differs from `slot` (swapped weapon sets). */
	userSlot?: string;
	user: ItemFact | null;
	guide: ItemFact | null;
	/** Both sides hold an item with the same name (e.g. the same unique with other rolls). */
	sameName: boolean;
};

export type JewelUnit = {
	kind: "jewel";
	nodeId: number;
	user: ItemFact | null;
	guide: ItemFact | null;
	sameName: boolean;
};

export type ItemDiffUnit = ItemUnit | JewelUnit;

const DROP_PREFIXES = ["Unique ID:", "League:", "Item Level:"];

export function normalizeItemText(text: string): string {
	const lines = text
		.split("\n")
		.map((line) => line.trim())
		.filter(
			(line) =>
				line.length > 0 &&
				!DROP_PREFIXES.some((prefix) => line.startsWith(prefix)),
		);
	const rarityIdx = lines.indexOf("Rarity: RARE");
	if (rarityIdx !== -1 && rarityIdx + 1 < lines.length) {
		lines.splice(rarityIdx + 1, 1);
	}
	return lines.join("\n");
}

function itemsEqual(a: ItemFact | null, b: ItemFact | null): boolean {
	if (a === null || b === null) {
		return a === b;
	}
	return normalizeItemText(a.text) === normalizeItemText(b.text);
}

function sameItemName(a: ItemFact | null, b: ItemFact | null): boolean {
	return a !== null && b !== null && a.name === b.name;
}

/** User slot holding the item compared with guide slot `slot` under `mapping`. */
function userSlotFor(slot: string, mapping: WeaponSetMapping): string {
	return mapping === "swapped" ? (WEAPON_SWAP[slot] ?? slot) : slot;
}

function diffSlots(
	guide: ItemsFacts,
	user: ItemsFacts,
	mapping: WeaponSetMapping,
): ItemUnit[] {
	const userSlots = new Map<string, ItemFact | null>();
	const slotOrder: string[] = [];
	const seenSlots = new Set<string>();
	for (const entry of user.slots) {
		userSlots.set(entry.slot, entry.item);
		// Guide-numbered name of the slot this user slot is compared with.
		const slot = userSlotFor(entry.slot, mapping);
		if (!seenSlots.has(slot)) {
			seenSlots.add(slot);
			slotOrder.push(slot);
		}
	}

	const guideSlots = new Map<string, ItemFact | null>();
	for (const entry of guide.slots) {
		guideSlots.set(entry.slot, entry.item);
		if (!seenSlots.has(entry.slot)) {
			seenSlots.add(entry.slot);
			slotOrder.push(entry.slot);
		}
	}

	const units: ItemUnit[] = [];
	for (const slot of slotOrder) {
		const userSlot = userSlotFor(slot, mapping);
		const userItem = userSlots.get(userSlot) ?? null;
		const guideItem = guideSlots.get(slot) ?? null;
		if (!itemsEqual(userItem, guideItem)) {
			units.push({
				kind: "item",
				slot,
				...(userSlot !== slot ? { userSlot } : {}),
				user: userItem,
				guide: guideItem,
				sameName: sameItemName(userItem, guideItem),
			});
		}
	}
	return units;
}

function diffJewels(guide: ItemsFacts, user: ItemsFacts): JewelUnit[] {
	const userJewels = new Map<number, ItemFact>(
		user.jewels.map((entry) => [entry.nodeId, entry.item]),
	);
	const guideJewels = new Map<number, ItemFact>(
		guide.jewels.map((entry) => [entry.nodeId, entry.item]),
	);
	const nodeIds = [
		...new Set([...userJewels.keys(), ...guideJewels.keys()]),
	].sort((a, b) => a - b);

	const units: JewelUnit[] = [];
	for (const nodeId of nodeIds) {
		const userItem = userJewels.get(nodeId) ?? null;
		const guideItem = guideJewels.get(nodeId) ?? null;
		if (!itemsEqual(userItem, guideItem)) {
			units.push({
				kind: "jewel",
				nodeId,
				user: userItem,
				guide: guideItem,
				sameName: sameItemName(userItem, guideItem),
			});
		}
	}
	return units;
}

export function diffItems(
	guide: ItemsFacts,
	user: ItemsFacts,
	mapping: WeaponSetMapping = "identity",
): ItemDiffUnit[] {
	return [...diffSlots(guide, user, mapping), ...diffJewels(guide, user)];
}
