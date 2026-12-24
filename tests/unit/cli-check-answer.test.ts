import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { checkAnswer, NOT_A_CODE_MESSAGE } from "../../src/cli/check-answer.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { BUILD_FILE_AS_MINE_MESSAGE } from "../../src/input/build-file-guide.ts";

// R-26-ask: what the guided window accepts as an answer, checked before any engine starts.

const fixture = (rel: string) =>
	readFileSync(`tests/fixtures/${rel}`, "utf8").trim();
const GUIDE = fixture("F4/guide.txt");
const USER = fixture("F4/user.txt");
const BUILD_FILE = JSON.stringify(
	{
		name: "Test",
		ascendancy: "Oracle",
		passives: [],
		skills: [],
		inventory_slots: [],
	},
	null,
	2,
);

const dir = mkdtempSync(join(tmpdir(), "poe2gc answer "));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(() => vi.unstubAllGlobals());
const file = (name: string, text: string) => {
	const path = join(dir, name);
	writeFileSync(path, text, "utf8");
	return path;
};

describe("[R-26-ask] checkAnswer", () => {
	test("[R-26-ask] whole codes pass unchanged; a code broken into lines still reads as the same build", async () => {
		expect(await checkAnswer("guide", GUIDE)).toBe(GUIDE);
		expect(await checkAnswer("mine", USER)).toBe(USER);
		const wrapped = USER.replace(/(.{76})/g, "$1\n");
		expect(decodeShareCode(await checkAnswer("mine", wrapped))).toBe(
			decodeShareCode(USER),
		);
	});

	test.each([
		["a cut code", GUIDE.slice(0, 4000)],
		["a sentence", "my druid build, level 90"],
		["one line of a .build file", '  "ascendancy": "Oracle",'],
	])("[R-26-ask] %s is refused in plain words", async (_name, answer) => {
		await expect(checkAnswer("guide", answer)).rejects.toThrow(
			NOT_A_CODE_MESSAGE,
		);
	});

	test("[R-26-ask] other sites and Path of Exile 1 codes keep their own message", async () => {
		await expect(
			checkAnswer("guide", "https://maxroll.gg/poe2/planner/abc"),
		).rejects.toThrow("Only pobb.in links are supported");
		const poe1 = deflateSync("<PathOfBuilding></PathOfBuilding>").toString(
			"base64",
		);
		await expect(checkAnswer("mine", poe1)).rejects.toThrow(
			"This is not a Path of Building 2 (PoE2) code.",
		);
	});

	test("[R-26-ask] a pobb.in link is fetched once and its code returned, so the run does not fetch again", async () => {
		const fetched = vi.fn(async () => new Response(GUIDE));
		vi.stubGlobal("fetch", fetched);
		expect(await checkAnswer("guide", "https://pobb.in/AbC")).toBe(GUIDE);
		expect(fetched).toHaveBeenCalledTimes(1);
	});

	test("[R-26-ask] an Early Access build is refused when pasted, naming the side", async () => {
		const old = fixture("unit/tree04-shaman.txt");
		await expect(checkAnswer("guide", old)).rejects.toThrow(
			"The guide's passive tree was made for Early Access (0.4).",
		);
		await expect(checkAnswer("mine", old)).rejects.toThrow(
			"Your character's code was made for Early Access (passive tree 0.4).",
		);
	});

	test("[R-26-ask] the guide can be a .build file: its path, quoted or not, or its text", async () => {
		const path = file("My guide.build", BUILD_FILE);
		expect(await checkAnswer("guide", path)).toBe(BUILD_FILE);
		expect(await checkAnswer("guide", `"${path}"`)).toBe(BUILD_FILE);
		expect(await checkAnswer("guide", BUILD_FILE)).toBe(BUILD_FILE);
		await expect(checkAnswer("mine", `"${path}"`)).rejects.toThrow(
			BUILD_FILE_AS_MINE_MESSAGE,
		);
		await expect(checkAnswer("mine", BUILD_FILE)).rejects.toThrow(
			BUILD_FILE_AS_MINE_MESSAGE,
		);
	});

	test("[R-26-ask] a missing, foreign, huge or broken .build file says so", async () => {
		await expect(checkAnswer("guide", join(dir, "nope.build"))).rejects.toThrow(
			/^Could not open the file nope\.build$/,
		);
		await expect(
			checkAnswer("guide", file("text.build", "hello")),
		).rejects.toThrow("That file is not a game .build file.");
		await expect(
			checkAnswer("guide", file("big.build", " ".repeat(2 * 1024 * 1024 + 1))),
		).rejects.toThrow("That .build file is too large.");
		await expect(
			checkAnswer("guide", file("broken.build", '{"name": 3}')),
		).rejects.toThrow("Invalid .build file: name must be a string");
	});

	test("[R-26-ask] only a .build path is read as a file", async () => {
		await expect(checkAnswer("guide", file("code.txt", GUIDE))).rejects.toThrow(
			NOT_A_CODE_MESSAGE,
		);
	});
});
