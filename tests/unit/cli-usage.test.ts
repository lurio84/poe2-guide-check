import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { parseCliArgs, runCli, USAGE } from "../../src/cli.ts";
import { loadToolInfo, shortPob2 } from "../../src/version.ts";

// Everything here is answered before the engine starts.

const GUIDE = "tests/fixtures/F4/guide.txt";
const USER = "tests/fixtures/F4/user.txt";
const dir = mkdtempSync(join(tmpdir(), "poe2gc-usage-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(() => vi.restoreAllMocks());

async function run(...argv: string[]) {
	const text = { out: "", err: "" };
	vi.spyOn(process.stdout, "write").mockImplementation((s) => {
		text.out += String(s);
		return true;
	});
	vi.spyOn(process.stderr, "write").mockImplementation((s) => {
		text.err += String(s);
		return true;
	});
	const code = await runCli(argv);
	vi.restoreAllMocks();
	return { code, ...text };
}

describe("CLI usage", () => {
	test("CLI --version prints the tool's and Path of Building's version, exit 0", async () => {
		const { version, pob2Commit } = loadToolInfo();
		expect(await run("--version")).toEqual({
			code: 0,
			out: `poe2-guide-check ${version} (Path of Building 2 ${shortPob2(pob2Commit)})\n`,
			err: "",
		});
		expect(parseCliArgs(["--version"])).toEqual({ kind: "version" });
		expect(USAGE).toContain("--version");
	});

	test("CLI --out pointing at a file is refused before the comparison", async () => {
		const file = join(dir, "report.txt");
		writeFileSync(file, "mine");
		const res = await run(GUIDE, USER, "--out", file);
		expect(res.code).toBe(1);
		expect(res.err).toBe('--out needs a folder, and "report.txt" is a file.\n');
		expect(readFileSync(file, "utf8")).toBe("mine");
	});

	test("CLI input errors name the guide or your character", async () => {
		const bad = join(dir, "bad.txt");
		writeFileSync(bad, "not a code!");
		const out = join(dir, "out");
		expect((await run(GUIDE, bad, "--out", out)).err).toMatch(
			/^Cannot read your character's code: Not a PoB code/,
		);
		expect((await run(bad, USER, "--out", out)).err).toMatch(
			/^Cannot read the guide's code: Not a PoB code/,
		);
		expect((await run(GUIDE, join(dir, "no.txt"), "--out", out)).err).toMatch(
			/^Failed to read your character's file /,
		);
		expect((await run("https://maxroll.gg/x", USER, "--out", out)).err).toMatch(
			/^Cannot use the guide's link: Only pobb\.in links/,
		);
		expect(existsSync(out)).toBe(false);
	});

	test("CLI reads a UTF-16 text file, as Windows PowerShell 5 writes it", async () => {
		// A Path of Exile 1 code: the message shows it was decoded, without starting the engine.
		const poe1 = deflateSync("<PathOfBuilding></PathOfBuilding>").toString(
			"base64",
		);
		const file = join(dir, "utf16.txt");
		writeFileSync(file, `\uFEFF${poe1}\r\n`, "utf16le");
		expect((await run(GUIDE, file, "--out", join(dir, "out"))).err).toBe(
			"Cannot read your character's code: This is not a Path of Building 2 (PoE2) code.\n",
		);
	});
});
