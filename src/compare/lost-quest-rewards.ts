/**
 * R-35b (spec/R-35.md): the quest rewards a build loses when the pinned Path of Building loads it. Versions before
 * v0.27.0 kept them as config inputs, the fixed ones on by default; since then they are nodes of the tree, and an
 * older save has none allocated.
 */
import { maskXmlNoise } from "../parse.ts";
import type { LostQuestRewards } from "./types.ts";

/** What the loaded build holds (lua/facts.lua `questLoad`). */
export type QuestLoad = {
	/** the quest inputs of the active config set, by their old key */
	inputs: Record<string, string | boolean>;
	spirit: number;
	/** quest nodes allocated in the tree */
	nodes: number;
};

type Fixed = { spirit?: number; life?: number; more?: string; res?: string };

/** `Data/QuestRewards.lua` before PoB2 commit a8875656 (#2951): the rewards that were a checkbox, on by default. */
const FIXED: Record<string, Fixed> = {
	"questAct 1ClearfellBeira": { res: "Cold" },
	"questAct 1FreythornKing In The Mists": { spirit: 30 },
	"questAct 1Ogham ManorCandlemass": { life: 20 },
	"questAct 2Spires of DesharSisters of Garukhan Shrine": { res: "Lightning" },
	"questAct 3Azak BogIgnagduk": { spirit: 30 },
	"questAct 3Jiquani's MachinariumBlackjaw": { res: "Fire" },
	"questAct 4Eye of HinekoraSilent Hall": { more: "Mana" },
	"questInterlude 2Khari CrossingMolten Shrine": { more: "Life" },
	"questInterlude 3Kriar VillageLythara": { spirit: 40 },
};

/** The same file's rewards the player chose from a list, nothing by default. */
const CHOSEN = [
	"questAct 2Valley of the TitansMedallion",
	"questAct 3Venom CryptsVenom Draught",
	"questAct 4Eye of HinekoraTribal Medicine",
	"questAct 4Halls Of The DeadTawhoa's Test",
	"questAct 4Halls Of The DeadTasalio's Test",
	"questAct 4Halls Of The DeadNgamahu's Test",
	"questAct 4Abandoned PrisonGoddess of Justice",
	"questInterlude 2QimahSeven Pillars",
];

function savedSpirit(xml: string): number | undefined {
	const tag = /<PlayerStat\b[^>]*\bstat="Spirit"[^>]*>/.exec(
		maskXmlNoise(xml),
	)?.[0];
	const value = Number(/\bvalue="([^"]+)"/.exec(tag ?? "")?.[1]);
	return Number.isFinite(value) ? value : undefined;
}

/** The Spirit of the lost rewards, from the first text of `fixedTexts`: the JSON holds no figure. */
export const lostSpirit = (lost: LostQuestRewards | undefined): number =>
	Number(/^\+(\d+) Spirit$/.exec(lost?.fixed[0] ?? "")?.[1] ?? 0);

const and = (names: readonly string[]) =>
	names.length < 2
		? names.join("")
		: `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

function fixedTexts(rewards: readonly Fixed[], spirit: number): string[] {
	const order = ["Fire", "Cold", "Lightning", "Life", "Mana"];
	const listed = (pick: (r: Fixed) => string | undefined) =>
		and(order.filter((n) => rewards.some((r) => pick(r) === n)));
	const res = listed((r) => r.res);
	const life = rewards.reduce((sum, r) => sum + (r.life ?? 0), 0);
	const more = listed((r) => r.more);
	return [
		`+${spirit} Spirit`,
		...(res ? [`+10% to ${res} Resistance`] : []),
		...(life > 0 ? [`+${life} to maximum Life`] : []),
		...(more ? [`5% increased maximum ${more}`] : []),
	];
}

/**
 * The rewards the build had when it was saved and does not have loaded. Shown only by the Spirit the save itself
 * holds: at least what the rewards give is missing. Without a Spirit reward there is no such proof, so none is named.
 */
export function lostQuestRewards(
	xml: string,
	loaded: QuestLoad,
): LostQuestRewards | undefined {
	if (loaded.nodes > 0) return undefined;
	const rewards = Object.keys(FIXED).flatMap((key) =>
		loaded.inputs[key] === false ? [] : [FIXED[key] as Fixed],
	);
	const spirit = rewards.reduce((sum, r) => sum + (r.spirit ?? 0), 0);
	const saved = savedSpirit(xml);
	if (spirit === 0 || saved === undefined || saved - loaded.spirit < spirit)
		return undefined;
	const chosen = CHOSEN.flatMap((key) => {
		const option = loaded.inputs[key];
		return typeof option === "string" && option !== "None"
			? [
					option
						.trim()
						.split(/\s*\n\s*/)
						.join(", "),
				]
			: [];
	});
	return { fixed: fixedTexts(rewards, spirit), chosen };
}
