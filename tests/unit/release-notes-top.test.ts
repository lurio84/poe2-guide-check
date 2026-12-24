import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// The lines above the changelog on each release page; the release workflow fills in the version.
describe("packaging/release-notes-top.md", () => {
	test("[R-26-ship] names the browser app first and the zip by the name package-release.mjs gives it", () => {
		const text = readFileSync("packaging/release-notes-top.md", "utf8");
		const script = readFileSync("scripts/package-release.mjs", "utf8");
		const { name } = JSON.parse(readFileSync("package.json", "utf8")) as {
			name: string;
		};
		// The script builds "<name>-<version>-win32" plus the extension.
		expect(script).toMatch(/pkg\.name\}-\$\{pkg\.version\}-win32`/);
		const zip = text.indexOf(`${name}-__VERSION__-win32.zip`);
		const app = text.indexOf("https://lurio84.github.io/poe2-guide-check/app/");
		expect(app).toBeGreaterThan(-1);
		expect(zip).toBeGreaterThan(app);
		expect(text.replaceAll("__VERSION__", "1.2.3")).not.toMatch(/__/);
		expect(text).toMatch(/^[\n\x20-\x7e]*$/);
	});
});
