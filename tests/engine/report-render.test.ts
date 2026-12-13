import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11a + R-14 (spec/R-11.md, spec/R-14.md): safety invariants of the rendered report, written by
// Claude (R-11 gets no code review). The renderer does not exist yet, so it is imported at runtime.
// `.fails` is removed only by the gate.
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

/** R-17k: the swap-slot rows each fixture lists under "Unranked rows" (pinned). */
const UNRANKED_KEYS = { F1: ["slot:Weapon 1", "slot:Weapon 2"], F2: [] };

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
		await shutdownReportHost();
	});

	test("[R-11] version warning: each warning verbatim before the Summary; none when versions match", async () => {
		const { buildFullReport, renderMarkdown } = await load();
		const compare = await fixtureReport("F2");
		const md = renderMarkdown(buildFullReport(compare, badVersion));
		const w = badVersion.warnings[0] as string;
		expect(md.indexOf(w)).toBeGreaterThanOrEqual(0);
		expect(md.indexOf(w)).toBeLessThan(md.indexOf("\n## Summary"));
		const ok = renderMarkdown(buildFullReport(compare, okVersion));
		expect(ok).not.toMatch(/version differs/i);
	}, 300_000);

	test("[R-11] header states config basis, preset and the config rows were measured under", async () => {
		const { buildFullReport, renderMarkdown } = await load();
		const compare = await fixtureReport("F1");
		const md = renderMarkdown(buildFullReport(compare, okVersion));
		const head = md.slice(0, md.indexOf("\n## Summary"));
		expect(head).toContain(`Config: ${compare.basis.config}`);
		expect(head).toContain(`Preset: ${compare.basis.preset}`);
		expect(head).toContain("Rows measured under: each build's loaded config");
	}, 300_000);

	test("[R-11] ranked differences: every nonzero row once, with key and signed DPS/EHP %, nothing extra", async () => {
		const { buildFullReport, renderMarkdown } = await load();
		for (const f of ["F1", "F2"] as const) {
			const compare = await fixtureReport(f);
			const md = renderMarkdown(buildFullReport(compare, okVersion));
			const ranked = section(md, "Ranked differences");
			const lines = ranked.split("\n").filter((l) => l.startsWith("| `"));
			const allLines = ranked.split("\n").filter((l) => l.startsWith("| "));
			// R-17k (maintainer 2026-12-08): a swap-slot row (F1's Weapon 1/2 rows, nonzero EHP in the
			// user's measured set 1, swapped mapping) is not ranked; it counts as shown when the
			// "Unranked rows" table lists it with key, deltas and reason swap-slot. Only those rows
			// are exempt, pinned per fixture.
			const nonzero = nonzeroAfterUnranked(
				f,
				md,
				lines,
				compare.rows,
				UNRANKED_KEYS[f],
			);
			// R-11d: a config row whose ifSkill skill is a skill-group difference has no line of its
			// own; it must then appear, with its key and its delta, on that skill-group's line.
			let folded = 0;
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
					(l) => l.includes("skill-group") && l.includes(r.key),
				);
				expect(host, `${f} ${r.key} not on a skill-group line`).toBeDefined();
				expect(host).toContain(
					fmtPct(r.dpsPercent !== 0 ? r.dpsPercent : r.ehpPercent),
				);
				folded++;
			}
			expect(lines.length, `${f} row count`).toBe(nonzero.length - folded);
		}
	}, 600_000);

	test("[R-11] checklist keeps every not-measured unit with its reason", async () => {
		const { buildFullReport, renderMarkdown } = await load();
		const compare = await fixtureReport("F2");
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
		const compare = await fixtureReport("F1");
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
		const compare = await fixtureReport("F1");
		const md = renderMarkdown(buildFullReport(compare, okVersion)).trimEnd();
		expect(md.split("\n").at(-1)).toBe(NOTICE);
		expect(readFileSync("README.md", "utf8")).toContain(NOTICE);
	}, 300_000);
});
