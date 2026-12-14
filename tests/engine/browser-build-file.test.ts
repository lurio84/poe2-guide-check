import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
	classifyGuide,
	compareGuide,
} from "../../browser/worker/guide-input.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, reportJson } from "../../src/report/render.ts";

// R-32d (spec/R-32.md): the worker's pipeline functions, run on the Node engine host. The .build
// file is made by PoB's own exporter from fixture F4's guide (1.0); no downloaded file is used.

const FIX = "tests/fixtures/F4";
const guideCode = readFileSync(`${FIX}/guide.txt`, "utf8").trim();
const userCode = readFileSync(`${FIX}/user.txt`, "utf8").trim();
let host: EngineHost;
let buildFile = "";
let userXml = "";

beforeAll(async () => {
	host = new EngineHost();
	const { buildId } = await host.call<{ buildId: number }>("load", {
		xml: decodeShareCode(guideCode),
	});
	buildFile = (
		await host.call<{ json: string }>("exportBuildFile", { buildId })
	).json;
	userXml = decodeShareCode(userCode);
}, 120_000);
afterAll(async () => {
	await host.shutdown();
});

describe("R-32d worker pipeline", () => {
	test("[R-32d] a .build guide text gives the partial-guide report with the 'Guide .build file' warnings", async () => {
		const input = classifyGuide(buildFile, userCode);
		expect(input).toEqual({ kind: "build-file", text: buildFile });
		if (input.kind !== "build-file") return;
		const { report, version } = await compareGuide(
			host,
			{ buildFile: input.text },
			userXml,
			"pinnacle-boss",
		);
		const json = reportJson(report, buildFullReport(report, version)) as {
			basis?: { guideSource?: string };
			partialGuide?: unknown;
		};
		expect(json.basis?.guideSource).toBe("build-file");
		expect(json.partialGuide).toBeDefined();
		const text = JSON.stringify(version.warnings);
		expect(text).toContain("Guide .build file:");
	}, 300_000);

	test("[R-32d] the file text is kept unchanged, spaces and all", () => {
		const padded = `\n  ${buildFile}  \n`;
		expect(classifyGuide(padded, userCode)).toEqual({
			kind: "build-file",
			text: padded,
		});
	});

	test("[R-32d] a share-code guide goes the old way, with no build-file marker", async () => {
		const input = classifyGuide(guideCode, userCode);
		expect(input.kind).toBe("code");
		const { report, version } = await compareGuide(
			host,
			{ xml: decodeShareCode(guideCode) },
			userXml,
			"none",
		);
		const json = reportJson(report, buildFullReport(report, version)) as {
			basis?: { guideSource?: string };
		};
		expect(json.basis?.guideSource).toBeUndefined();
		expect(JSON.stringify(version.warnings)).not.toContain("Guide .build file");
	}, 300_000);
});
