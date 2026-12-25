import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { runCli } from "../../src/cli.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { handleCompareBuilds, shutdownEngine } from "../../src/mcp/compare.ts";
import { reportPathsFor } from "../../src/mcp/report-paths.ts";
import { runComparison } from "../../src/web/pipeline.ts";

// R-11k (spec/R-11.md): the three writers of report.md write the text of a build as text.

const TMP = mkdtempSync(join(tmpdir(), "poe2gc-md-"));
afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});
afterAll(async () => {
	await shutdownEngine();
	rmSync(TMP, { recursive: true, force: true });
});

const NAME = "<img src=x> [a](http://e.vil) `b";
const WRITTEN = "\\<img src=x> \\[a](http:\\/\\/e.vil) \\`b";
const attr = (s: string) => s.replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** In-test XML edit of F5 (fixtures are protected): the rare items, the sets and an unknown gem are named `NAME`. */
function named(side: "guide" | "user"): string {
	const xml = decodeShareCode(
		readFileSync(`tests/fixtures/F5/${side}.txt`, "utf8"),
	);
	const set = /<ItemSet [\s\S]*?<\/ItemSet>/.exec(xml)?.[0] ?? "";
	expect(set).toContain('id="1"');
	const out = xml
		.replace(set, () => set + set.replace('id="1"', 'id="2"'))
		.replaceAll('title="Default"', () => `title="${attr(NAME)}\n# Set"`)
		.replace(/(Rarity: RARE\r?\n)[^\r\n]+/g, (_m, r) => `${r}${attr(NAME)}`)
		.replace(
			/<Gem [^>]*nameSpec="War Banner"[^>]*\/>/,
			(gem) =>
				`${gem}<Gem count="1" enabled="true" gemId="" level="1" nameSpec="${attr(NAME)}\n# Gem" quality="0" skillId=""/>`,
		);
	return deflateSync(out)
		.toString("base64")
		.replaceAll("+", "-")
		.replaceAll("/", "_");
}

describe("[R-11k] the text of a build in report.md", () => {
	test("[R-11k] the CLI, the MCP tool and the web page write it as text, each name on one line", async () => {
		for (const name of ["TEMP", "TMP", "TMPDIR"]) vi.stubEnv(name, TMP);
		vi.spyOn(process.stdout, "write").mockImplementation(() => true);
		const [guide, mine] = [named("guide"), named("user")];
		const files = { guide, mine };
		for (const [name, code] of Object.entries(files))
			writeFileSync(join(TMP, name), code);

		const { markdown } = await runComparison({ guide, mine, preset: "none" });
		expect(markdown).toContain(WRITTEN);
		expect(markdown).toContain(`Guide item sets: 1 "${WRITTEN} # Set"`);
		// PoB takes tags out of a gem's name itself (Common.lua, sanitiseText).
		expect(markdown).toContain(
			`your gem ${WRITTEN.replace("\\<img src=x>", "")} # Gem. Numbers`,
		);
		expect(markdown.replaceAll("\\<", "").replaceAll("\\[", "")).not.toMatch(
			/[<[]|:\/\//,
		);
		expect(markdown.match(/^# .*$/gm)).toEqual(["# PoE2 Guide Check"]);

		const args = [join(TMP, "guide"), join(TMP, "mine"), "--preset", "none"];
		expect(await runCli([...args, "--out", join(TMP, "out")])).toBe(0);
		expect(readFileSync(join(TMP, "out", "report.md"), "utf8")).toBe(markdown);

		await handleCompareBuilds(guide, mine, "none");
		const { mdPath } = reportPathsFor(guide, mine, "none");
		expect(readFileSync(mdPath, "utf8")).toBe(markdown);
	}, 600_000);
});
