import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, afterEach, describe, expect, test } from "vitest";
import { presetName } from "../src/report/preset-name.ts";
import { GGG_NOTICE } from "../src/report/render.ts";
import { loadToolInfo } from "../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./engine/_reports.ts";

const CLI_ENTRY = resolve("src/cli.ts");
const F4_GUIDE = resolve("tests/fixtures/F4/guide.txt");
const F4_USER = resolve("tests/fixtures/F4/user.txt");
const F4_DEALS_NO_WARNING =
	'Your main skill deals no Elemental damage because of your Weapon 1, Screamcatcher ("Deal no Elemental Damage"): item mods and runes that add Elemental damage measure 0 % until you change it.';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	tempDirs.push(dir);
	return dir;
}

function runCliProc(args: string[]) {
	return spawnSync(process.execPath, [CLI_ENTRY, ...args], {
		encoding: "utf8",
		env: process.env,
		timeout: 300_000,
	});
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir) rmSync(dir, { recursive: true, force: true });
	}
});

afterAll(async () => {
	await shutdownReportHost();
});

describe("CLI (poe2gc)", () => {
	test("CLI --help prints usage to stdout and exits 0", () => {
		const res = runCliProc(["--help"]);
		expect(res.status).toBe(0);
		expect(res.stdout).toContain(
			"Usage: poe2gc <guide> <mine> [--preset <name>] [--out <dir>]",
		);
		expect(res.stderr).toBe("");
	});

	test("CLI wrong argument count prints usage to stderr and exits 2", () => {
		const zero = runCliProc([]);
		expect(zero.status).toBe(2);
		expect(zero.stdout).toBe("");
		expect(zero.stderr).toContain("Usage: poe2gc");

		const one = runCliProc([F4_GUIDE]);
		expect(one.status).toBe(2);
		expect(one.stdout).toBe("");
		expect(one.stderr).toContain("Usage: poe2gc");

		const three = runCliProc([F4_GUIDE, F4_USER, "extra.txt"]);
		expect(three.status).toBe(2);
		expect(three.stdout).toBe("");
		expect(three.stderr).toContain("Usage: poe2gc");
	});

	test("CLI unknown preset exits non-zero with a one-line error listing valid names", () => {
		const res = runCliProc([F4_GUIDE, F4_USER, "--preset", "boss"]);
		expect([1, 2]).toContain(res.status);
		expect(res.stdout).toBe("");
		const errLines = res.stderr
			.split(/\r?\n/)
			.filter((line) => line.trim().length > 0);
		expect(errLines).toHaveLength(1);
		expect(res.stderr).toContain("none");
		expect(res.stderr).toContain("pinnacle-boss");
		expect(res.stderr).toContain("mapping");
	});

	test("CLI missing input file prints error to stderr and exits 1", () => {
		const missing = join(makeTempDir("poe2gc-cli-missing-"), "nope.txt");
		const res = runCliProc([missing, F4_USER]);
		expect(res.status).toBe(1);
		expect(res.stdout).toBe("");
		expect(res.stderr).toContain("guide");
	});

	describe.skipIf(!existsSync(F4_GUIDE) || !existsSync(F4_USER))(
		"F4 end-to-end",
		() => {
			test("CLI F4 writes report.md and report.json matching the compare pipeline", async () => {
				const outDir = join(makeTempDir("poe2gc-cli-out-"), "nested");
				// Explicit "none": this test checks the pipeline against fixtureReport (library default "none"), not the CLI default (R-10c).
				const res = runCliProc([
					F4_GUIDE,
					F4_USER,
					"--preset",
					"none",
					"--out",
					outDir,
				]);
				expect(res.status, res.stderr).toBe(0);
				expect(res.stderr).toBe("");

				const printedPaths = res.stdout
					.split(/\r?\n/)
					.filter((line) => line.trim().length > 0);
				const expectedMdPath = join(outDir, "report.md");
				const expectedJsonPath = join(outDir, "report.json");
				const expectedHtmlPath = join(outDir, "report.html");
				expect(printedPaths).toEqual([
					expectedMdPath,
					expectedJsonPath,
					expectedHtmlPath,
				]);
				expect(existsSync(expectedHtmlPath)).toBe(true);
				expect(existsSync(expectedMdPath)).toBe(true);
				expect(existsSync(expectedJsonPath)).toBe(true);

				const expected = await fixtureReport("F4");
				const actualJson = JSON.parse(
					readFileSync(expectedJsonPath, "utf8"),
				) as unknown;
				// report.json = the compare report plus the `tool` footer field (version + PoB2 pin), and F4's
				// deals-no warning (probe 2026-12-21, `--preset none`; was F1's R-09q quest-tree warning).
				expect(actualJson).toEqual({
					...expected,
					tool: loadToolInfo(),
					warnings: [F4_DEALS_NO_WARNING],
				});

				const md = readFileSync(expectedMdPath, "utf8");
				const head = md.slice(0, md.indexOf("\n## Summary"));
				// R-11-first-screen: the config the rows don't use is below the cards
				expect(md.slice(md.indexOf("\n## How this was measured"))).toContain(
					`Config: ${expected.basis.config}`,
				);
				expect(head).toContain(`Preset: ${presetName(expected.basis.preset)}`);
				expect(head).toContain(
					"Rows measured under: each build's loaded config",
				);

				const nonEmptyLines = md
					.split(/\r?\n/)
					.filter((line) => line.trim().length > 0);
				expect(nonEmptyLines.at(-1)).toBe(GGG_NOTICE);
			}, 300_000);
		},
	);
});
