import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const read = (path: string) =>
	readFileSync(path, "utf8").replace(/\r\n/g, "\n");

describe("[R-15] game art notice", () => {
	test("[R-15] the notices shipped in the archives name the game art's owner", () => {
		const section = read("packaging/game-art-notice.md");
		expect(section).toContain("© Grinding Gear Games");
		expect(section).toContain("`assets/art/`");
		expect(section).toContain("not covered by this project's MIT license");
		expect(read("THIRD_PARTY_NOTICES.md")).toContain(section);
	});
});
