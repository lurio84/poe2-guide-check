import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { presetName } from "../../src/report/preset-name.ts";
import { parseConfigRowName } from "../../src/report/top-detail.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11a + R-14 (spec/R-11.md, spec/R-14.md): safety invariants of the rendered report, written by
// Claude (R-11 gets no code review). The renderer does not exist yet, so it is imported at runtime.
// Fixtures moved off the 0.5 pairs (2026-12-21): F4/F6/F7 for the generic checks; the ranked-rows check runs
// on F7 (config-heavy guide, like F2 before) and on a synthetic swapped pair built in-test from F4
// (`synthUserXml`, like F1 before: its `slot:Weapon 1` row is a nonzero swap-slot row listed under "Unranked
// rows", R-17k); no 1.0 pair has a swapped weapon-set mapping. The R-11d fold branch ran on F1
// (`config:flameWallAddedDamage`); no 1.0 pair folds a config row, so it runs on a synthetic F5 pair
// (`foldPair`): the guide's War Banner group removed (a skill-group remove unit) and the user's
// `bannerPlanted` input unset, so `config:bannerPlanted` (ifSkill War Banner; DPS +50.3 %, probe 2026-12-21)
// folds onto the "skill-group (remove): War Banner" line.
type Full = {
	notice: string;
	version: VersionCheck;
	compare: CompareReport;
	llmNotes?: string;
};
type RenderMod = {
	GGG_NOTICE: string;
	buildFullReport: (
		compare: CompareReport,
		version: VersionCheck,
		llmNotes?: string,
	) => Full;
	renderMarkdown: (r: Full) => string;
};
const NOTICE =
	"This product isn't affiliated with or endorsed by Grinding Gear Games in any way.";
const load = async () =>
	(await import("../../src/report/render.ts" as string)) as RenderMod;
const fmtPct = (x: number) => `${x >= 0 ? "+" : ""}${x.toFixed(1)} %`;
const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};
const badVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_3", same: false },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: false,
	warnings: ["Passive tree version differs: guide 0_4, yours 0_3"],
};
const section = (md: string, title: string) => {
	const start = md.indexOf(`\n## ${title}`);
	expect(start, `section ${title}`).toBeGreaterThanOrEqual(0);
	const next = md.indexOf("\n## ", start + 1);
	return md.slice(start, next < 0 ? undefined : next);
};

/** R-17k: the swap-slot rows each fixture lists under "Unranked rows" (pinned, probe 2026-12-21). */
const UNRANKED_KEYS = { SYN: ["slot:Weapon 1"], F7: [], FOLD: [] };
/** R-11d: config rows folded onto a skill-group line (named by their label): key, host line text, DPS delta (pinned, probe 2026-12-21). */
const FOLDED = {
	SYN: [],
	F7: [],
	FOLD: [
		["config:bannerPlanted", "skill-group (remove): War Banner", "+50.3 %"],
	],
} as const;

const f4Xml = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8"));

/** Applies a string/regex replacement and asserts it actually changed the XML. */
function replaceChecked(
	xml: string,
	pattern: string | RegExp,
	replacement: string,
	label: string,
): string {
	const next = xml.replace(pattern, replacement);
	expect(next, `expected XML replace to match: ${label}`).not.toBe(xml);
	return next;
}

/**
 * Synthetic user: the F4 user renumbered (weapon sets 1 and 2 swapped, saved on set 2, item-granted groups
 * moved with their weapon), its set-2 staff replaced by the F4 guide's Ghoul Pile with "87% more Spell
 * Damage" rolled to 77 % (same name, different version) and that staff's granted Consecrate group.
 */
function synthUserXml(): string {
	const guide = f4Xml("guide");
	let xml = f4Xml("user");
	const guideStaff = /<Item id="4">([\s\S]*?)<\/Item>/.exec(guide)?.[1] ?? "";
	expect(guideStaff, "F4 guide item 4 is Ghoul Pile").toContain("Ghoul Pile");
	const staff = replaceChecked(
		guideStaff,
		"87% more Spell Damage",
		"77% more Spell Damage",
		"Ghoul Pile roll",
	);
	xml = replaceChecked(
		xml,
		/<Item id="1">[\s\S]*?<\/Item>/,
		`<Item id="1">${staff}</Item>`,
		"user item 1 -> Ghoul Pile",
	);
	const guideGroup =
		/<Skill [^>]*source="Item:4:Ghoul Pile, Sanctified Staff">[\s\S]*?<\/Skill>/.exec(
			guide,
		)?.[0] ?? "";
	const userGroup = replaceChecked(
		guideGroup,
		'set1="true" set2="false" set3="false" slot="Weapon 1" source="Item:4:',
		'set1="false" set2="true" set3="false" slot="Weapon 1 Swap" source="Item:1:',
		"Consecrate group -> user set 2",
	);
	xml = replaceChecked(
		xml,
		/<Skill [^>]*source="Item:1:Screamcatcher, Roaring Staff">[\s\S]*?<\/Skill>/,
		userGroup,
		"user staff group",
	);
	xml = replaceChecked(
		xml,
		'set1="false" set2="true" set3="false" slot="Weapon 1 Swap" source="Item:2:',
		'set1="true" set2="false" set3="false" slot="Weapon 1" source="Item:2:',
		"wand group -> set 1",
	);
	for (const [a, b] of [
		["Weapon 1", "Weapon 1 Swap"],
		["Weapon 2", "Weapon 2 Swap"],
	] as const) {
		xml = replaceChecked(
			xml,
			`name="${a}"/>`,
			'name="__TMP__"/>',
			`${a} -> tmp`,
		);
		xml = replaceChecked(xml, `name="${b}"/>`, `name="${a}"/>`, `${b} -> ${a}`);
		xml = replaceChecked(
			xml,
			'name="__TMP__"/>',
			`name="${b}"/>`,
			`tmp -> ${b}`,
		);
	}
	xml = replaceChecked(
		xml,
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="1">',
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="2">',
		"Items weaponSet 1 -> 2",
	);
	return replaceChecked(
		xml,
		'<ItemSet id="1" title="Default" weaponSet="1">',
		'<ItemSet id="1" title="Default" weaponSet="2">',
		"ItemSet weaponSet 1 -> 2",
	);
}

let host: EngineHost | undefined;
let synthReport: Promise<CompareReport> | undefined;
/** The synthetic swapped pair (F4 guide vs renumbered F4 user), no preset like `fixtureReport`. */
const synthetic = () => {
	synthReport ??= (async () => {
		host ??= new EngineHost();
		const r = await compareReport(host, f4Xml("guide"), synthUserXml());
		expect(r.weaponSetMapping).toBe("swapped");
		return r;
	})();
	return synthReport;
};
const f5Xml = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F5/${side}.txt`, "utf8"));
let foldReport: Promise<CompareReport> | undefined;
/** Synthetic R-11d pair: F5 guide without its War Banner group vs F5 user with `bannerPlanted` unset. */
const foldPair = () => {
	foldReport ??= (async () => {
		host ??= new EngineHost();
		const guide = replaceChecked(
			f5Xml("guide"),
			/<Skill [^>]*>\s*<Gem [^>]*nameSpec="War Banner"[\s\S]*?<\/Skill>\s*/,
			"",
			"guide War Banner group removed",
		);
		const user = replaceChecked(
			f5Xml("user"),
			'<Input boolean="true" name="bannerPlanted"/>',
			"",
			"user bannerPlanted unset",
		);
		return compareReport(host, guide, user);
	})();
	return foldReport;
};
const reportOf = (f: "SYN" | "F7" | "FOLD") =>
	f === "SYN" ? synthetic() : f === "FOLD" ? foldPair() : fixtureReport(f);

type RenderRow = {
	key: string;
	zero?: boolean;
	dpsPercent: number;
	ehpPercent: number;
	ehpNotMeasured?: true;
};

/**
 * The "Unranked rows" table lists exactly `keys`, each nonzero with its deltas and reason
 * swap-slot, and none is ranked; returns the nonzero rows other than `keys`.
 */
function nonzeroAfterUnranked<T extends RenderRow>(
	f: string,
	md: string,
	rankedLines: readonly string[],
	rows: readonly T[],
	keys: readonly string[],
): T[] {
	const tableLines = md.includes("\n## Unranked rows")
		? section(md, "Unranked rows")
				.split("\n")
				.filter((l) => l.startsWith("| `"))
		: [];
	expect(tableLines.length, `${f} unranked row count`).toBe(keys.length);
	for (const key of keys) {
		const r = rows.find((x) => x.key === key);
		expect(r?.zero, `${f} ${key} nonzero`).toBe(false);
		const line = tableLines.find((l) => l.startsWith(`| \`${key}\` |`));
		expect(line, `${f} ${key} unranked line`).toBeDefined();
		expect(line).toContain(fmtPct(r?.dpsPercent ?? Number.NaN));
		// R-31: a row flagged ehpNotMeasured shows the not-measured text instead of the number.
		if (r?.ehpNotMeasured) expect(line).toContain("EHP not measured");
		else expect(line).toContain(fmtPct(r?.ehpPercent ?? Number.NaN));
		expect(line?.trimEnd().endsWith("| swap-slot |"), `${f} ${key}`).toBe(true);
		const ranked = rankedLines.some((l) => l.startsWith(`| \`${key}\` |`));
		expect(ranked, `${f} ${key} ranked`).toBe(false);
	}
	return rows.filter((r) => !(r.zero || keys.includes(r.key)));
}

describe("rendered report invariants (R-11a)", () => {
	afterAll(async () => {
		await host?.shutdown();
		await shutdownReportHost();
	});

	test("[R-11] version warning: each warning verbatim before the Summary; none when versions match", async () => {
		const { buildFullReport, renderMarkdown } = await load();
		const compare = await fixtureReport("F6");
		const md = renderMarkdown(buildFullReport(compare, badVersion));
		const w = badVersion.warnings[0] as string;
		expect(md.indexOf(w)).toBeGreaterThanOrEqual(0);
		expect(md.indexOf(w)).toBeLessThan(md.indexOf("\n## Summary"));
		const ok = renderMarkdown(buildFullReport(compare, okVersion));
		expect(ok).not.toMatch(/version differs/i);
	}, 300_000);

	test("[R-11] header states config basis, preset and the config rows were measured under", async () => {
		const { buildFullReport, renderMarkdown } = await load();
		const compare = await fixtureReport("F4");
		const md = renderMarkdown(buildFullReport(compare, okVersion));
		const head = md.slice(0, md.indexOf("\n## Summary"));
		// R-11-first-screen: the config the rows don't use is below the cards
		expect(section(md, "How this was measured")).toContain(
			`Config: ${compare.basis.config}`,
		);
		expect(head).toContain(`Preset: ${presetName(compare.basis.preset)}`);
		expect(head).toContain("Rows measured under: each build's loaded config");
	}, 300_000);

	test("[R-11] ranked differences: every nonzero row once, with key and signed DPS/EHP %, nothing extra", async () => {
		const { buildFullReport, renderMarkdown } = await load();
		for (const f of ["SYN", "F7", "FOLD"] as const) {
			const compare = await reportOf(f);
			const md = renderMarkdown(buildFullReport(compare, okVersion));
			const ranked = section(md, "Ranked differences");
			const lines = ranked.split("\n").filter((l) => l.startsWith("| `"));
			const allLines = ranked.split("\n").filter((l) => l.startsWith("| "));
			// R-17k (maintainer 2026-12-08): a swap-slot row (the synthetic pair's Weapon 1 row, nonzero EHP
			// in the user's measured set 1, swapped mapping) is not ranked; it counts as shown when the
			// "Unranked rows" table lists it with key, deltas and reason swap-slot. Only those rows
			// are exempt, pinned per fixture.
			const all = nonzeroAfterUnranked(
				f,
				md,
				lines,
				compare.rows,
				UNRANKED_KEYS[f],
			);
			// R-11-path: the row of a passive that is only part of a path is not ranked; the path has one line with its
			// own figures. A path of one passive is its row, so only that row is ranked.
			const paths = compare.units.flatMap((u) =>
				u.kind === "tree" && u.op === "add" ? [u] : [],
			);
			const alone = new Set(
				paths.flatMap((u) => (u.measuredBy === "compare" ? u.rowKeys : [])),
			);
			expect(
				paths.every((u) => u.measuredBy !== "compare" || u.nodes.length === 1),
				`${f} longer paths measured whole`,
			).toBe(true);
			const nonzero = all.filter(
				(r) => !r.key.startsWith("node:") || alone.has(r.key),
			);
			for (const r of all)
				if (!nonzero.includes(r))
					expect(
						paths.some((u) => u.nodes.includes(Number(r.key.slice(5)))),
						`${f} ${r.key} belongs to a path`,
					).toBe(true);
			const shown = paths.flatMap((u) =>
				u.measuredBy === "loop" &&
				[u.dpsPct, u.ehpPct].some((v) => Number(v.toFixed(1)) !== 0)
					? [u]
					: [],
			);
			const pathLines = allLines.filter((l) =>
				/^\| loop \| (Path to|Passives) .*: \d+ passive points \|/.test(l),
			);
			expect(pathLines.length, `${f} one line per path`).toBe(shown.length);
			for (const u of shown)
				expect(
					pathLines.some(
						(l) =>
							l.includes(`: ${u.nodes.length} passive points |`) &&
							l.includes(fmtPct(u.dpsPct)) &&
							l.includes(fmtPct(u.ehpPct)),
					),
					`${f} path to ${u.name}`,
				).toBe(true);
			// R-11d: a config row whose ifSkill skill is a skill-group difference has no line of its
			// own; it must then appear, with PoB's own label and its delta, on that skill-group's line.
			const folded: [string, string, string][] = [];
			for (const r of nonzero) {
				const line = lines.find((l) => l.startsWith(`| \`${r.key}\` |`));
				if (line) {
					expect(line).toContain(fmtPct(r.dpsPercent));
					expect(line).toContain(fmtPct(r.ehpPercent));
					continue;
				}
				expect(r.category, `${f} ${r.key} missing, not a config row`).toBe(
					"Config",
				);
				const host = allLines.find(
					(l) =>
						l.includes("skill-group") &&
						l.includes(`"${parseConfigRowName(r.name)?.label}"`),
				);
				expect(host, `${f} ${r.key} not on a skill-group line`).toBeDefined();
				expect(host).toContain(
					fmtPct(r.dpsPercent !== 0 ? r.dpsPercent : r.ehpPercent),
				);
				const pin = FOLDED[f].find(([k]) => k === r.key);
				expect(pin, `${f} ${r.key} folded but not pinned`).toBeDefined();
				expect(host, `${f} ${r.key} host line`).toContain(pin?.[1]);
				folded.push([r.key, pin?.[1] ?? "", fmtPct(r.dpsPercent)]);
			}
			expect(folded, `${f} folded config rows`).toEqual(FOLDED[f]);
			expect(lines.length, `${f} row count`).toBe(
				nonzero.length - folded.length,
			);
		}
	}, 900_000);

	test("[R-11] checklist keeps every not-measured unit with its reason", async () => {
		const { buildFullReport, renderMarkdown } = await load();
		const compare = await fixtureReport("F7");
		const checklist = section(
			renderMarkdown(buildFullReport(compare, okVersion)),
			"Checklist",
		);
		const none = compare.units.filter((u) => u.measuredBy === "none");
		expect(none.length).toBeGreaterThan(0);
		const flagged = checklist
			.split("\n")
			.filter((l) => l.includes("not measured"));
		expect(flagged.length).toBe(none.length);
		for (const u of none) {
			if (u.measuredBy === "none") expect(checklist).toContain(u.reason);
		}
	}, 300_000);

	test("[R-11] JSON output: notice, version, the compare report unchanged, LLM notes", async () => {
		const { GGG_NOTICE, buildFullReport } = await load();
		expect(GGG_NOTICE).toBe(NOTICE);
		const compare = await fixtureReport("F4");
		const full = JSON.parse(
			JSON.stringify(buildFullReport(compare, badVersion, "notes here")),
		) as Full;
		expect(full.notice).toBe(NOTICE);
		expect(full.version).toEqual(badVersion);
		expect(full.compare).toEqual(JSON.parse(JSON.stringify(compare)));
		expect(full.llmNotes).toBe("notes here");
	}, 300_000);

	test("[R-14] the GGG notice is the last line of the Markdown and in the README", async () => {
		const { buildFullReport, renderMarkdown } = await load();
		const compare = await fixtureReport("F4");
		const md = renderMarkdown(buildFullReport(compare, okVersion)).trimEnd();
		expect(md.split("\n").at(-1)).toBe(NOTICE);
		expect(readFileSync("README.md", "utf8")).toContain(NOTICE);
	}, 300_000);
});
