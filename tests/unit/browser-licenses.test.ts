import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import {
	bundledPackages,
	licensesText,
	packageLicense,
} from "../../browser/scripts/licenses.ts";

// R-38 (spec/R-38.md): the app ships licenses.txt with the licence of everything in it.

const dir = mkdtempSync(join(tmpdir(), "poe2gc-licenses-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
mkdirSync(join(dir, "pob2"));
writeFileSync(
	join(dir, "pob2", "LICENSE.md"),
	"Copyright (c) 2016 David Gowor",
);
const pkg = (name: string, files: Record<string, string>) => {
	const at = join(dir, "node_modules", name);
	mkdirSync(at, { recursive: true });
	writeFileSync(
		join(at, "package.json"),
		JSON.stringify({ name, version: "1.2.3", license: "ISC" }),
	);
	for (const [file, text] of Object.entries(files))
		writeFileSync(join(at, file), text);
	return `${at}/index.js`;
};
const inputs = (...files: string[]) => ({
	inputs: Object.fromEntries(files.map((f) => [f, {}])),
});

describe("R-38 licences", () => {
	test("[R-38] every part of the app has its licence text in the file", () => {
		const text = licensesText({
			repoRoot: ".",
			runtimeDir: dir,
			metafile: inputs(
				"src/parse.ts",
				pkg("small", { "LICENSE.md": "Copyright Small" }),
			),
		});
		for (const part of [
			"Copyright (c) 2026 lurio84",
			"Copyright (c) 2016 David Gowor",
			"Lua.org, PUC-Rio",
			"Copyright (c) 2018 Xavier Wang", // luautf8
			"Jean-loup Gailly and Mark Adler", // zlib
			"Emscripten authors",
			"Rich Felker", // musl
			"Daan Leijen", // mimalloc
			"LLVM Exceptions to the Apache 2.0 License",
			"small 1.2.3 (ISC)",
			"Copyright Small",
			"(c) Grinding Gear Games",
		])
			expect(text).toContain(part);
		expect(text).not.toMatch(/[A-Z]:[\\/]/); // no path of the machine it was built on
	});

	test("[R-38] a bundled package without a licence text stops the build", () => {
		const bare = pkg("@scope/bare", {});
		expect(bundledPackages(inputs(bare, "src/a.ts"))).toHaveLength(1);
		expect(() => packageLicense(join(dir, "node_modules/@scope/bare"))).toThrow(
			"@scope/bare is bundled",
		);
	});

	test("[R-38] the page's footer links it", () => {
		expect(readFileSync("browser/page/index.html", "utf8")).toMatch(
			/<footer>[\s\S]*<a href="licenses\.txt"[^>]*>Licences<\/a>[\s\S]*<\/footer>/,
		);
	});
});
