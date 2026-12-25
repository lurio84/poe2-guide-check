/** R-21: in-memory compare pipeline for a web backend. Same sequence as the CLI, no files, no logging. */
import { compareOptionsFor, compareReport } from "../compare/report.ts";
import { DEFAULT_PRESET, type PresetName } from "../config/presets.ts";
import { decodeShareCode } from "../decode.ts";
import { EngineHost } from "../engine/host.ts";
import { type GuideSetSelection, guideVersionCheck } from "../guide-sets.ts";
import { resolveBuildInput } from "../input/resolve.ts";
import { renderHtml } from "../report/html.ts";
import { writtenMarkdown } from "../report/markdown-text.ts";
import { buildFullReport, GGG_NOTICE, reportJson } from "../report/render.ts";

/** Per-engine RSS cap (1.25 GiB): two concurrent engines plus Node must fit inside the 3 GiB container limit. */
const WEB_ENGINE_MAX_MEMORY_BYTES = 1.25 * 1024 * 1024 * 1024;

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
	/** R-28: the character's passive tree version, for the job log line. */
	treeVersion?: string;
}

export interface RunComparisonOptions {
	/** R-22: aborting kills the engine process now (no graceful shutdown) and the call rejects. */
	signal?: AbortSignal;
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
	const engine = new EngineHost({
		maxMemoryBytes: WEB_ENGINE_MAX_MEMORY_BYTES,
	});
	const onAbort = () => engine.kill();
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
			json: reportJson(report, full),
			markdown: writtenMarkdown(full),
			notice: GGG_NOTICE,
			treeVersion: version.tree.user,
		};
	} finally {
		signal?.removeEventListener("abort", onAbort);
		await engine.shutdown().catch(() => {});
	}
}
