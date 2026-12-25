import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// What the shared store of test reports (tests/engine/_reports.ts) keeps apart, and what its readers get. No engine here.

const measure = vi.hoisted(() => vi.fn());
vi.mock("../../src/compare/report.ts", () => ({ compareReport: measure }));
vi.mock("../../src/engine/host.ts", () => ({
	EngineHost: class {
		async shutdown() {}
	},
}));

const COMMIT = "1".repeat(40);
const OTHER_COMMIT = "2".repeat(40);

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "poe2gc-store-"));
	for (const name of ["TEMP", "TMP", "TMPDIR"]) vi.stubEnv(name, dir);
	measure.mockReset().mockResolvedValue({ rows: [] });
});
afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(dir, { recursive: true, force: true });
});

/** Writes files (path in the runtime -> text) and returns the runtime's folder. */
function runtimeWith(name: string, files: Record<string, string>): string {
	for (const [path, text] of Object.entries(files)) {
		const full = join(dir, name, path);
		mkdirSync(dirname(full), { recursive: true });
		writeFileSync(full, text);
	}
	return join(dir, name);
}
/** A git checkout of Path of Building at `commit`, by hand: inside a git hook `git init` would act on this repository. */
function checkout(name: string, commit: string): string {
	for (const folder of ["objects", "refs"])
		mkdirSync(join(dir, name, "pob2/.git", folder), { recursive: true });
	return runtimeWith(name, { "pob2/.git/HEAD": `${commit}\n` });
}

/** F4's report as another test file asks for it: a worker of its own, on this runtime. */
async function ask(runtime: string) {
	vi.stubEnv("POE2GC_RUNTIME", runtime);
	vi.resetModules();
	const { fixtureReport } = await import("../engine/_reports.ts");
	return fixtureReport("F4");
}

describe("shared store of test reports", () => {
	test("[R-17] a report is measured once per runtime folder", async () => {
		await ask(checkout("a", COMMIT));
		await ask(join(dir, "a"));
		expect(measure).toHaveBeenCalledTimes(1);
		await ask(checkout("b", COMMIT));
		expect(measure).toHaveBeenCalledTimes(2);
	});

	test.each([
		["a git checkout", checkout],
		[
			"a staged runtime's PIN",
			(name: string, commit: string) =>
				runtimeWith(name, { "pob2/PIN": `${commit}\n` }),
		],
		[
			"the manifest of a copy that records no commit",
			(name: string, commit: string) =>
				runtimeWith(name, { "pob2/manifest.xml": `<File sha1="${commit}"/>` }),
		],
	])(
		"[R-17] another Path of Building in the same folder measures again: %s",
		async (_, put) => {
			await ask(put("a", COMMIT));
			await ask(put("a", OTHER_COMMIT));
			expect(measure).toHaveBeenCalledTimes(2);
			await ask(put("a", COMMIT));
			expect(measure).toHaveBeenCalledTimes(2);
		},
	);

	test("[R-17] a git hook's GIT_DIR does not stand in for the runtime's commit", async () => {
		await ask(checkout("a", COMMIT));
		vi.stubEnv("GIT_DIR", join(checkout("hook", OTHER_COMMIT), "pob2/.git"));
		await ask(join(dir, "a"));
		expect(measure).toHaveBeenCalledTimes(1);
	});

	test("[R-17] a staged runtime is measured again when its own lua/ changes", async () => {
		const staged = (text: string) =>
			runtimeWith("a", { "pob2/PIN": COMMIT, "lua/bridge.lua": text });
		await ask(staged("-- one"));
		await ask(staged("-- two"));
		expect(measure).toHaveBeenCalledTimes(2);
	});

	test("[R-17] a pair that is not a fixture is kept by its codes: one name does not mix two", async () => {
		vi.stubEnv("POE2GC_RUNTIME", checkout("a", COMMIT));
		vi.resetModules();
		const { pairReport } = await import("../engine/_reports.ts");
		measure.mockImplementation(async (_host, guide, user) => ({ guide, user }));
		expect(await pairReport("pair", "g", "u")).toEqual({
			guide: "g",
			user: "u",
		});
		expect(await pairReport("pair", "g", "other")).toEqual({
			guide: "g",
			user: "other",
		});
		await pairReport("pair", "g", "u");
		expect(measure).toHaveBeenCalledTimes(2);
	});

	test("[R-17] whoever measures a report gets the copy the others read", async () => {
		const measured = {
			units: [{ dpsPct: Number.NaN, note: undefined }],
			rows: [{ dps: Number.POSITIVE_INFINITY, ehp: -0 }],
			tree: { nodeNames: { b: "x", "7": "y" } },
		};
		measure.mockResolvedValue(measured);
		const first = await ask(checkout("a", COMMIT));
		const later = await ask(join(dir, "a"));
		expect(measure).toHaveBeenCalledTimes(1);
		expect(first).toStrictEqual({
			units: [{ dpsPct: null }],
			rows: [{ dps: null, ehp: 0 }],
			tree: { nodeNames: { b: "x", "7": "y" } },
		});
		expect(later).toStrictEqual(first);
		// compare-json compares a fresh report with the stored one as text.
		const store = join(dir, "poe2gc-test-reports");
		const text = readFileSync(join(store, String(readdirSync(store))), "utf8");
		expect(text).toBe(JSON.stringify(measured));
		expect(JSON.stringify(first)).toBe(text);
	});
});
