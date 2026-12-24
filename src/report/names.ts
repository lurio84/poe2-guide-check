/**
 * R-11-names (spec/R-11.md "Reader names"): the one place that turns an internal id of the report (a skill
 * group's granted-effect id, a PoB config key) into the name a player knows. Every output uses it; ids stay
 * in the JSON, in the row keys and in the HTML tooltips.
 */
import { questLabel } from "../compare/report.ts";
import type { ClassifiedUnit, CompareReport } from "../compare/types.ts";
import { type NodeNames, socketNodeNames } from "./tree-label.ts";

/** Last resort for an id nothing in the report names: `HollowFocusPlayer` -> "Hollow Focus". */
export function humanizeId(id: string): string {
	return id
		.replace(/Player$/, "")
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.replace(/\s+/g, " ")
		.trim();
}

/** A PoB config option as PoB's Configuration tab words it, else its quest reward, else its own key. */
export function configLabel(entry: { key: string; label: string }): string {
	const label = entry.label.trim();
	if (label.length > 0 && label !== entry.key) return label;
	return questLabel(entry.key) || entry.key;
}

/** A PoB config value in the words of PoB's Compare tab ("Yes", "not set"), the same in every section. */
export function configValueText(
	value: boolean | number | string | null,
): string {
	if (value === null) return "not set";
	if (typeof value === "boolean") return value ? "Yes" : "No";
	return String(value);
}

export type ReaderNames = {
	/** The skill group a support or gem-level unit belongs to; "" when it has no active gem. */
	group(u: { groupKey: string | null; groupName?: string }): string;
	/** A skill id seen anywhere in the units. */
	skill(id: string): string;
	/** A PoB config option as `configLabel` words it; undefined when nothing names the key. */
	config(key: string): string | undefined;
	/** Passive names by node id, jewel sockets told apart (`socketNodeNames`). */
	nodes: NodeNames;
};

/** Gem names by skill id, read from the units themselves (a group's gems, and each support or gem-level unit). */
function gemNamesById(units: readonly ClassifiedUnit[]): Map<string, string> {
	const names = new Map<string, string>();
	const put = (id: string | null | undefined, name: string | undefined) => {
		if (id && name && !names.has(id)) names.set(id, name);
	};
	for (const u of units) {
		if (u.kind === "support" || u.kind === "gem-level") {
			put(u.groupKey, u.groupName);
			put(u.gemKey, u.name);
		} else if (u.kind === "skill-group") {
			put(u.key, u.name);
			for (const side of [u.guide, u.user])
				for (const g of side?.gems ?? []) put(g.skillId, g.name);
		}
	}
	return names;
}

export function readerNames(
	compare: Pick<CompareReport, "units"> & {
		config?: CompareReport["config"];
		tree?: { nodeNames?: NodeNames };
	},
): ReaderNames {
	const gems = gemNamesById(compare.units);
	const skill = (id: string) => gems.get(id) ?? humanizeId(id);
	return {
		skill,
		nodes: socketNodeNames(compare),
		group: (u) => u.groupName || (u.groupKey ? skill(u.groupKey) : ""),
		config: (key) => {
			const entry = compare.config?.find((c) => c.key === key);
			const label = configLabel(entry ?? { key, label: "" });
			return label === key ? undefined : label;
		},
	};
}
