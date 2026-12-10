/** R-21: in-memory compare pipeline for a web backend. Same sequence as the CLI, no files, no logging. */
import { compareOptionsFor, compareReport } from "../compare/report.ts";
import { DEFAULT_PRESET, type PresetName } from "../config/presets.ts";
import { decodeShareCode } from "../decode.ts";
import { EngineHost } from "../engine/host.ts";
import { type GuideSetSelection, guideVersionCheck } from "../guide-sets.ts";
import { renderHtml } from "../report/html.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../report/render.ts";

export interface RunComparisonInput {
	/** Guide PoB2 share code. */
	guide: string;
	/** Player character PoB2 share code. */
	mine: string;
	preset?: "none" | PresetName;
	guideSets?: GuideSetSelection;
}

export interface RunComparisonResult {
	html: string;
	/** The object the CLI writes as report.json. */
	json: Record<string, unknown>;
	markdown: string;
	/** GGG fan-content notice the caller must show with the report. */
	notice: string;
}

/**
 * Compare two share codes in memory. Throws DecodeError (bad/oversize code),
 * UnsupportedTreeVersionError, ParseError or EngineError; never writes or logs.
 */
export async function runComparison(
	input: RunComparisonInput,
): Promise<RunComparisonResult> {
	const guideXml = decodeShareCode(input.guide);
	const userXml = decodeShareCode(input.mine);
	const preset = input.preset ?? DEFAULT_PRESET;
	const engine = new EngineHost();
	try {
		const report = await compareReport(
			engine,
			guideXml,
			userXml,
			compareOptionsFor(preset, input.guideSets),
		);
		const version = guideVersionCheck(guideXml, userXml, input.guideSets);
		const full = buildFullReport(report, version);
		return {
			html: renderHtml(full),
			json: { ...report, tool: full.tool },
			markdown: renderMarkdown(full),
			notice: GGG_NOTICE,
		};
	} finally {
		await engine.shutdown().catch(() => {});
	}
}
