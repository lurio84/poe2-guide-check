/** R-07 units (4) item slot, (5) jewel socket. Contracts: contracts/R-07-items.md, contracts/R-07-weaponsets.md. */
import type { UnplacedReason } from "./placement.ts";
import { type ItemFact, type ItemsFacts, rawItemText } from "./types.ts";
import {
	comparedSlots,
	guideSlotFor,
	isTwoSetMapping,
	userSlotFor,
	type WeaponSetMapping,
} from "./weaponsets.ts";

export type ItemUnit = {
	kind: "item";
	/** Slot name in the guide's weapon-set numbering. */
	slot: string;
	/** The user's own slot, only when it differs from `slot` (renumbered weapon sets). */
	userSlot?: string;
	user: ItemFact | null;
	guide: ItemFact | null;
	/** Both sides hold an item with the same name (e.g. the same unique with other rolls). */
	sameName: boolean;
	/** R-32e: the guide's `.build` item for this slot could not be rebuilt, so `guide` is null without the guide being empty. */
	guideNotRebuilt?: true;
	/** R-07: the slot the guide has its charm in, only when it differs from `slot` (the user's). */
	guideSlot?: string;
	/** R-07: the guide's own build does not count this charm (over its charm limit). */
	overGuideLimit?: true;
	/** R-07: the guide's charm has no place on the user's build; `slot` is the guide's own. */
	unplaced?: UnplacedReason;
	/** R-08-charm-place: the user's slots whose charm it is measured in place of; `classifyUnits` takes it out. */
	tryIn?: string[];
};

export type JewelUnit = {
	kind: "jewel";
	nodeId: number;
	user: ItemFact | null;
	guide: ItemFact | null;
	sameName: boolean;
	/** R-07: the socket the guide has its jewel in, only when it differs from `nodeId`. */
	guideNodeId?: number;
	/** R-07: the guide's jewel has no place on the user's build; `nodeId` is the guide's own. */
	unplaced?: UnplacedReason;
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
	// The raw text: the shown one rounds rolls and leaves out what the player did not pick.
	return (
		normalizeItemText(rawItemText(a)) === normalizeItemText(rawItemText(b))
	);
}

function sameItemName(a: ItemFact | null, b: ItemFact | null): boolean {
	return a !== null && b !== null && a.name === b.name;
}

function diffSlots(
	guide: ItemsFacts,
	user: ItemsFacts,
	mapping: WeaponSetMapping,
	threeSets: boolean,
): ItemUnit[] {
	const userSlots = new Map<string, ItemFact | null>();
	const slotOrder: string[] = [];
	const seenSlots = new Set<string>();
	for (const entry of comparedSlots(user.slots, threeSets)) {
		userSlots.set(entry.slot, entry.item);
		// Guide-numbered name of the slot this user slot is compared with.
		const slot = guideSlotFor(entry.slot, mapping);
		if (!seenSlots.has(slot)) {
			seenSlots.add(slot);
			slotOrder.push(slot);
		}
	}

	const guideSlots = new Map<string, ItemFact | null>();
	for (const entry of comparedSlots(guide.slots, threeSets)) {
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

/** `threeSets`: the comparison is three-set (R-33 rule 1); by default, iff `mapping` is a three-set one. */
export function diffItems(
	guide: ItemsFacts,
	user: ItemsFacts,
	mapping: WeaponSetMapping = "identity",
	threeSets: boolean = !isTwoSetMapping(mapping),
): ItemDiffUnit[] {
	return [
		...diffSlots(guide, user, mapping, threeSets),
		...diffJewels(guide, user),
	];
}
