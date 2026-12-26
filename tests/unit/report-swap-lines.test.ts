import { expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { render } from "../engine/_cards.ts";

// R-11-swap-lines (spec/R-11.md): a swap of several pieces has one figure, on its first Checklist line.

const support = (op: "add" | "remove", name: string, setKey?: string) => ({
	kind: "support",
	op,
	name,
	key: name,
	group: { name: "Pain Offering", key: "PainOfferingPlayer", occurrence: 1 },
	measuredBy: "loop",
	dpsPct: 8.1,
	ehpPct: 0,
	...(setKey ? { setKey } : {}),
});

const checklist = (units: unknown[]) =>
	render({
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
			user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		},
		dpsComparable: true,
		config: [],
		units: units as ClassifiedUnit[],
		rows: [],
		unmappedRows: [],
	} as unknown as CompareReport)
		.md.split("\n")
		.filter((l) => l.startsWith("- support ("))
		.map((l) => l.split(" — ")[1]);

test("[R-11-swap-lines] only the first line of a swap has its figure", () => {
	const figure = "loop (DPS +8.1 %, EHP +0.0 %)";
	expect(
		checklist([
			support("remove", "Elemental Army", "gem-set-swap:a"),
			support("remove", "Efficiency II", "gem-set-swap:a"),
			support("add", "Prolonged Duration II", "gem-set-swap:a"),
			support("add", "Rage III"),
		]),
	).toEqual([
		`whole swap of 3 pieces: ${figure}`,
		"part of the same swap",
		"part of the same swap",
		figure,
	]);
});

test("[R-11-swap-lines] a line that another change separates from its swap names it", () => {
	expect(
		checklist([
			support("remove", "Magnified Area", "gem-set-swap:a"),
			support("remove", "Heft", "gem-set-swap:b"),
			support("add", "Astral Projection", "gem-set-swap:a"),
			support("add", "Brutality II", "gem-set-swap:b"),
		]).slice(2),
	).toEqual([
		"part of the same swap as Magnified Area",
		"part of the same swap as Heft",
	]);
});
