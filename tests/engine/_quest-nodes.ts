// Shared by the quest-nodes*.test.ts files (R-09q). Split by test so vitest can run them in
// different workers and shards: each one computes its own full compare reports (40-100 s each).
// Since PoB2 v0.27.0 the quest rewards are `isQuestReward` + `isFreeAllocate` nodes of tree 1_0.
// Oracle: the same pair with the fixed quest nodes already written into each Spec's `nodes` list.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decodeShareCode } from "../../src/decode.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

const NODES_RE = /(<Spec [^>]*nodes=")([^"]*)"/;
export const PROFILE_PRESET = "pinnacle-boss" as const;
// Karui Lesson, option "Kaom's Lesson" (30% increased Armour, Evasion and Energy Shield): a choice
// node with a stat that moves TotalEHP on F4 (probe 2026-12-20: guide 13232.88 -> 14047.62 with it).
export const CHOICE_NODE = 61963;
const CHOICE_EFFECT = 53541;

export const read = (f: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));

type TreeNode = {
	isQuestReward?: boolean;
	isMultipleChoiceVariant?: boolean;
};
/** Fixed quest node ids read from the loaded 1_0 tree, never a hard-coded list (spec R-09q). */
export function questNodeIds(): { fixed: number[]; choice: number[] } {
	const tree = JSON.parse(
		readFileSync(
			join(runtimePaths().pob2, "src", "TreeData", "1_0", "tree.json"),
			"utf8",
		),
	) as { nodes: Record<string, TreeNode> };
	const fixed: number[] = [];
	const choice: number[] = [];
	for (const [id, node] of Object.entries(tree.nodes)) {
		if (!node.isQuestReward) continue;
		(node.isMultipleChoiceVariant ? choice : fixed).push(Number(id));
	}
	return { fixed, choice };
}

export const withNodes = (xml: string, ids: number[]) =>
	xml.replace(
		NODES_RE,
		(_m, a: string, b: string) => `${a}${b},${ids.join(",")}"`,
	);
export const withChoice = (xml: string) => {
	const node = `<VariantOverride nodeId="${CHOICE_NODE}" effectId="${CHOICE_EFFECT}"/>`;
	const x = withNodes(xml, [CHOICE_NODE]);
	return x.includes("<Overrides>")
		? x.replace("<Overrides>", `<Overrides>${node}`)
		: x.replace("</Spec>", `<Overrides>${node}</Overrides></Spec>`);
};

export type Side = "guide" | "user";
export const SIDES: Side[] = ["guide", "user"];
export const f4 = () => [read("F4", "guide"), read("F4", "user")] as const;
