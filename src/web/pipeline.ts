/** R-21: in-memory compare pipeline for a web backend. Same sequence as the CLI, no files, no logging. */
import { compareOptionsFor, compareReport } from "../compare/report.ts";
import { DEFAULT_PRESET, type PresetName } from "../config/presets.ts";
import { decodeShareCode } from "../decode.ts";
import { EngineHost } from "../engine/host.ts";
import { type GuideSetSelection, guideVersionCheck } from "../guide-sets.ts";
import { resolveBuildInput } from "../input/resolve.ts";
import { renderHtml } from "../report/html.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../report/render.ts";

export interface RunComparisonInput {
	/** Guide PoB2 share code or pobb.in link. */
	guide: string;
	/** Player character PoB2 share code or pobb.in link. */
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

export interface RunComparisonOptions {
	/** R-22: aborting kills the engine process now (no graceful shutdown) and the call rejects. */
	signal?: AbortSignal;
}

/** Hard-kills the engine process. EngineHost has no public kill; shutdown() would wait on a busy engine. */
function killNow(host: EngineHost): void {
	(host as unknown as { proc?: { kill(): void } }).proc?.kill();
}

/**
 * Compare two share codes in memory. Throws DecodeError (bad/oversize code, or a ResolveError subclass for an unusable link),
 * UnsupportedTreeVersionError, ParseError or EngineError; never writes or logs.
 */
export async function runComparison(
	input: RunComparisonInput,
	options: RunComparisonOptions = {},
): Promise<RunComparisonResult> {
	const { signal } = options;
	signal?.throwIfAborted();
	const [guideCode, mineCode] = await Promise.all([
		resolveBuildInput(input.guide),
		resolveBuildInput(input.mine),
	]);
	signal?.throwIfAborted();
	const guideXml = decodeShareCode(guideCode);
	const userXml = decodeShareCode(mineCode);
	const preset = input.preset ?? DEFAULT_PRESET;
	const engine = new EngineHost();
	const onAbort = () => killNow(engine);
	signal?.addEventListener("abort", onAbort, { once: true });
	if (signal?.aborted) onAbort();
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
		signal?.removeEventListener("abort", onAbort);
		await engine.shutdown().catch(() => {});
	}
}
