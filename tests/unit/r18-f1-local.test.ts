import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";

// R-18 local F1 citation-check test. Rules: spec/R-18.md (contract archived in contracts/archive/R-18-cite.md);
//
// Guide text and explanations quoting it are never committed; they live under
// $POE2GC_GUIDE_DIR/F1/{guide.txt,explanation.md,compare.json,summary.json}.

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
	"[local] R-18: the saved F1 explanation has no citation violations",
	async () => {
		const { checkExplanation } = await loadCitations();
		const f1Dir = join(guideDir as string, "F1");
		const guideText = readFileSync(join(f1Dir, "guide.txt"), "utf8");
		const md = readFileSync(join(f1Dir, "explanation.md"), "utf8");
		const report = JSON.parse(
			readFileSync(join(f1Dir, "compare.json"), "utf8"),
		) as CompareReport;
		const summary: unknown = JSON.parse(
			readFileSync(join(f1Dir, "summary.json"), "utf8"),
		);
		expect(checkExplanation(md, { guideText, report, summary })).toEqual([]);
	},
);
