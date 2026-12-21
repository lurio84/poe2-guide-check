import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";

// R-18 local citation-check test on a saved explanation. Rules: spec/R-18.md (contract archived in
// contracts/archive/R-18-cite.md);
//
// Guide text and explanations quoting it are never committed; they live under
// $POE2GC_GUIDE_DIR/F4/{guide.txt,explanation.md,compare.json,summary.json}. The saved output was F1's
// (a 0.5 pair) until the 0.5 fixtures were dropped on 2026-12-21; the file name keeps its old name.

type Violation = {
	check: "a" | "b" | "c" | "d" | "e" | "f";
	line: number;
	text: string;
};

const CITATIONS_TS = "../../src/explain/citations.ts";
const loadCitations = async () =>
	(await import(/* @vite-ignore */ CITATIONS_TS)) as {
		checkExplanation: (
			md: string,
			input: {
				guideText: string;
				report: CompareReport;
				summary: unknown;
			},
		) => Violation[];
	};

const guideDir = process.env.POE2GC_GUIDE_DIR;

// Local verification, not an R-18 gate: guide text never reaches CI. Skipped without POE2GC_GUIDE_DIR.
test.skipIf(!guideDir)(
	"[local] R-18: the saved F4 explanation has no citation violations",
	async () => {
		const { checkExplanation } = await loadCitations();
		const savedDir = join(guideDir as string, "F4");
		const guideText = readFileSync(join(savedDir, "guide.txt"), "utf8");
		const md = readFileSync(join(savedDir, "explanation.md"), "utf8");
		const report = JSON.parse(
			readFileSync(join(savedDir, "compare.json"), "utf8"),
		) as CompareReport;
		const summary: unknown = JSON.parse(
			readFileSync(join(savedDir, "summary.json"), "utf8"),
		);
		expect(checkExplanation(md, { guideText, report, summary })).toEqual([]);
	},
);
