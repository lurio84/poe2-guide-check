import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { runCli } from "../../src/cli.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { looksLikeBuildFile } from "../../src/input/build-file-guide.ts";
import { handleCompareBuilds, shutdownEngine } from "../../src/mcp/compare.ts";

// R-32c (spec/R-32.md): a guide given as a game `.build` file works in the CLI and the MCP tool,
// gated on tree version 1_0. The file is made by PoB's own exporter from fixture F4's guide (1.0);
// no downloaded guide file is used. The two refusal cases point `POE2GC_RUNTIME` at a fake 0.5-only
// runtime so the real gate is exercised without 1_0.

const FIX = "tests/fixtures/F4";
const TMP = mkdtempSync(join(tmpdir(), "poe2gc-r32c1-"));
const FAKE_RUNTIME_05 = join(TMP, "runtime-05");
mkdirSync(join(FAKE_RUNTIME_05, "pob2", "src", "TreeData", "0_5"), {
	recursive: true,
});
writeFileSync(
	join(FAKE_RUNTIME_05, "pob2", "src", "GameVersions.lua"),
	'treeVersionList = { "0_5" }\n',
	"utf8",
);
const guideCode = readFileSync(`${FIX}/guide.txt`, "utf8");
const userCode = readFileSync(`${FIX}/user.txt`, "utf8");
let buildFile = "";
let buildPath = "";

beforeAll(async () => {
	const host = new EngineHost();
	try {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: decodeShareCode(guideCode),
		});
		buildFile = (
			await host.call<{ json: string }>("exportBuildFile", { buildId })
		).json;
	} finally {
		await host.shutdown();
	}
	buildPath = join(TMP, "guide.build");
	writeFileSync(buildPath, buildFile);
}, 120_000);
afterAll(async () => {
	await shutdownEngine();
});

async function cli(args: string[], out: string) {
	const errs: string[] = [];
	const spy = vi
		.spyOn(process.stderr, "write")
		.mockImplementation((c: string | Uint8Array) => {
			errs.push(String(c));
			return true;
		});
	const outSpy = vi.spyOn(process.stdout, "write").mockReturnValue(true);
	try {
		const code = await runCli([...args, "--out", out]);
		return { code, stderr: errs.join("") };
	} finally {
		spy.mockRestore();
		outSpy.mockRestore();
	}
}

const textOf = (r: unknown) =>
	(r as { content: { text: string }[] }).content[0]?.text ?? "";
const isError = (r: unknown) => (r as { isError?: boolean }).isError === true;

describe("R-32c .build guide input", () => {
	test("[R-32c] only a JSON object is taken for a .build file", () => {
		expect(looksLikeBuildFile(buildFile)).toBe(true);
		expect(looksLikeBuildFile(`\uFEFF  ${buildFile}`)).toBe(true);
		expect(looksLikeBuildFile(guideCode)).toBe(false);
		expect(looksLikeBuildFile(decodeShareCode(guideCode))).toBe(false);
		expect(looksLikeBuildFile("https://pobb.in/abc123")).toBe(false);
		expect(looksLikeBuildFile("[1,2]")).toBe(false);
		expect(looksLikeBuildFile("{not json")).toBe(false);
	});

	test("[R-32c] CLI refuses a .build guide when 1_0 is not supported and writes no report", async () => {
		vi.stubEnv("POE2GC_RUNTIME", FAKE_RUNTIME_05);
		try {
			const out = join(TMP, "refused");
			const r = await cli([buildPath, `${FIX}/user.txt`], out);
			expect(r.code).toBe(1);
			expect(r.stderr).toContain(
				"Guides given as a game .build file need Path of Building 1.0 data; not supported yet.",
			);
			expect(() => readFileSync(join(out, "report.md"))).toThrow();
		} finally {
			vi.unstubAllEnvs();
		}
	});

	test("[R-32c] MCP refuses a .build guide when 1_0 is not supported", async () => {
		vi.stubEnv("POE2GC_RUNTIME", FAKE_RUNTIME_05);
		try {
			const r = await handleCompareBuilds(buildFile, userCode);
			expect(isError(r)).toBe(true);
			expect(textOf(r)).toBe(
				"Guides given as a game .build file need Path of Building 1.0 data; not supported yet.",
			);
		} finally {
			vi.unstubAllEnvs();
		}
	});

	test("[R-32c] CLI with the gate lifted: report marks the guide partial and shows the assumptions", async () => {
		const out = join(TMP, "ok");
		mkdirSync(out, { recursive: true });
		const r = await cli([buildPath, `${FIX}/user.txt`], out);
		expect(r.stderr).toBe("");
		expect(r.code).toBe(0);
		const json = JSON.parse(readFileSync(join(out, "report.json"), "utf8"));
		expect(json.compare?.basis?.guideSource ?? json.basis?.guideSource).toBe(
			"build-file",
		);
		const md = readFileSync(join(out, "report.md"), "utf8");
		expect(md).toContain("partial guide");
		expect(md).toContain("Guide .build file:");
	}, 300_000);

	test("[R-32c] MCP with the gate lifted: the summary carries the partial-guide marker", async () => {
		const r = await handleCompareBuilds(buildFile, userCode);
		expect(isError(r)).toBe(false);
		expect(textOf(r)).toMatch(/partial guide/i);
		expect(textOf(r)).toContain('"guideSource":"build-file"');
	}, 300_000);

	test("[R-32c] a PoB code guide is not taken for a .build file", async () => {
		const out = join(TMP, "code");
		const r = await cli(
			[`${FIX}/guide.txt`, `${FIX}/user.txt`, "--preset", "none"],
			out,
		);
		expect(r.code).toBe(0);
		const json = JSON.parse(readFileSync(join(out, "report.json"), "utf8"));
		expect(JSON.stringify(json)).not.toContain('"guideSource"');
	}, 300_000);

	test("[R-32c] a .build file as mine is refused", async () => {
		const r = await cli([`${FIX}/guide.txt`, buildPath], join(TMP, "mine"));
		expect(r.code).toBe(1);
		expect(r.stderr).toContain(
			"a game .build file is only accepted as the guide",
		);
		const m = await handleCompareBuilds(guideCode, buildFile);
		expect(isError(m)).toBe(true);
		expect(textOf(m)).toContain("only accepted as the guide");
	});

	test("[R-32c] a guide-set option with a .build guide is refused", async () => {
		const r = await cli(
			[buildPath, `${FIX}/user.txt`, "--guide-tree", "1"],
			join(TMP, "sets"),
		);
		expect(r.code).toBe(1);
		expect(r.stderr).toContain("guide set options cannot be used");
		const m = await handleCompareBuilds(buildFile, userCode, undefined, {
			tree: "1",
		});
		expect(isError(m)).toBe(true);
		expect(textOf(m)).toContain("guide set options cannot be used");
	});
});
