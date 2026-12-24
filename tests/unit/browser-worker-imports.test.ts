import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { expect, test } from "vitest";

// R-38: the app's worker is bundled with nothing behind these Node modules (browser/scripts/build-app.mjs):
// a named import of one of them, however deep, breaks the build, which no other fast test runs.

const EMPTY_IN_THE_BROWSER = /^(node:)?(crypto|child_process|os|readline)$/;
/** Replaced by a browser version in the build. */
const REPLACED = /engine\/(host|paths)\.ts$/;
/** `import … from "x"` and `export … from "x"`, but for the type-only ones. */
const IMPORT =
	/^(?:import|export)\s+(?!type\b)([^"';]*?)\s*from\s*"([^"]+)";/gm;

function modulesFrom(entry: string): Map<string, string[]> {
	const found = new Map<string, string[]>();
	const visit = (file: string) => {
		if (found.has(file)) return;
		const names: string[] = [];
		found.set(file, names);
		for (const [, what, from = ""] of readFileSync(file, "utf8").matchAll(
			IMPORT,
		)) {
			if (!from.startsWith(".")) {
				if (what?.includes("{")) names.push(from);
				continue;
			}
			const next = resolve(dirname(file), from);
			if (!REPLACED.test(from) && existsSync(next)) visit(next);
		}
	};
	visit(resolve(entry));
	return found;
}

test("[R-38] the browser app's worker needs no Node module the build leaves empty", () => {
	const modules = modulesFrom("browser/worker/engine-worker.ts");
	const paths = [...modules.keys()].map((f) =>
		relative(".", f).replaceAll("\\", "/"),
	);
	expect(paths).toContain("src/report/render.ts");
	expect(paths).toContain("src/guide-sets.ts");
	const broken = [...modules]
		.filter(([, names]) => names.some((n) => EMPTY_IN_THE_BROWSER.test(n)))
		.map(([file]) => relative(".", file).replaceAll("\\", "/"));
	expect(broken).toEqual([]);
	// the MCP server's own modules are not part of the page
	expect(paths.filter((p) => p.startsWith("src/mcp/"))).toEqual([]);
});
