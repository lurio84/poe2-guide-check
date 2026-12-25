import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, test } from "vitest";
import type { TestSpecification, Vitest } from "vitest/node";
import {
	planShards,
	readsStore,
	type ShardFile,
	ShardSequencer,
	secondsOf,
	splitIntoShards,
} from "../shard-sequencer.ts";

// The guard of the shards: whatever the split, every test file is in exactly one of them. What really ran is checked
// by scripts/merge-vitest-shards.mjs. No engine here.
const { repoTestFiles } = (await import(
	pathToFileURL(join(process.cwd(), "scripts", "merge-vitest-shards.mjs")).href
)) as { repoTestFiles: () => string[] };

const { shardTimes } = (await import(
	pathToFileURL(join(process.cwd(), "scripts", "update-shard-times.mjs")).href
)) as {
	shardTimes: (
		files: string[],
		reports: object[],
		previous?: Record<string, number>,
	) => Record<string, number>;
};

const ROOT = process.cwd();
const FILES = repoTestFiles();
const PACKAGING = [
	"tests/stage-runtime.test.ts",
	"tests/package-release.test.ts",
];
const sorted = (paths: string[]) => [...paths].sort();
const file = (path: string, seconds: number, store = false): ShardFile => ({
	path,
	seconds,
	readsStore: store,
});
const roots: string[] = [];
/** A folder with these files, removed at the end. */
function folder(files: Record<string, string>): string {
	const root = mkdtempSync(join(tmpdir(), "poe2gc-shards-"));
	roots.push(root);
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(join(root, path, ".."), { recursive: true });
		writeFileSync(join(root, path), text);
	}
	return root;
}
afterAll(() => {
	for (const root of roots) rmSync(root, { recursive: true, force: true });
});

describe("every test file is in exactly one shard", () => {
	const lists: [string, string[]][] = [
		["the files of the repository", FILES],
		[
			"the same without the packaging files",
			FILES.filter((f) => !PACKAGING.includes(f)),
		],
		[
			"files nobody has recorded",
			[
				...FILES,
				"tests/engine/zz-new.test.ts",
				"tests/unit/zz-new.test.ts",
				"tests/new-folder/zz-new.test.ts",
			],
		],
		["one file", FILES.slice(0, 1)],
		["no files", []],
	];
	for (const [name, files] of lists)
		test.each([1, 2, 3, 8, 13, files.length + 5])(
			`${name}, %i shards`,
			(count) => {
				const shards = planShards(files, ROOT, count);
				expect(shards).toHaveLength(count);
				expect(sorted(shards.flat())).toEqual(sorted(files));
			},
		);

	test("no shard is left empty while there are files for all, also when every file reads the store", () => {
		for (const store of [0, 1, 5, 9, 10])
			for (const count of [1, 2, 8, 10]) {
				const files = Array.from({ length: 10 }, (_, i) =>
					file(`tests/${i}.test.ts`, i === 0 ? 900 : 1, i < store),
				);
				const sizes = splitIntoShards(files, count).map((s) => s.length);
				expect(Math.min(...sizes), `${store} of 10, ${count}`).toBeGreaterThan(
					0,
				);
			}
	});
});

describe("the same split on every machine", () => {
	test("the order the files are found in changes nothing", () => {
		const once = planShards(FILES, ROOT, 8);
		expect(planShards([...FILES].reverse(), ROOT, 8)).toEqual(once);
		const mixed = FILES.map((f, i) => [(i * 7919) % 389, f] as const)
			.sort(([a], [b]) => a - b)
			.map(([, f]) => f);
		expect(planShards(mixed, ROOT, 8)).toEqual(once);
	});

	const project = {
		"tests/engine/_reports.ts": "",
		"tests/engine/a.test.ts": 'import { x } from "./_reports.ts";',
		"tests/engine/b.test.ts": "",
		"tests/unit/c.test.ts": "",
		"tests/unit/d.test.ts": 'await import("../engine/_reports.ts");',
	};
	const paths = Object.keys(project).filter((p) => p.endsWith(".test.ts"));
	/** What Vitest runs in each shard of a checkout at `root`, given its files with this separator. */
	const run = async (root: string, separator: string, count: number) => {
		const files = paths.map((path) => ({
			moduleId: `${root}/${path}`.replaceAll(/[\\/]/g, separator),
		}));
		const shards: string[][] = [];
		for (let index = 1; index <= count; index++) {
			const ctx = { config: { root, shard: { index, count } } };
			const mine = await new ShardSequencer(ctx as unknown as Vitest).shard(
				files as TestSpecification[],
			);
			shards.push(
				mine.map((f) =>
					f.moduleId.slice(root.length + 1).replaceAll("\\", "/"),
				),
			);
		}
		return shards;
	};

	test("nor does the folder of the checkout, and the shards add up to the whole list", async () => {
		const once = await run(folder(project), "/", 3);
		expect(sorted(once.flat())).toEqual(sorted(paths));
		expect(await run(folder(project), "/", 3)).toEqual(once);
	});

	test.runIf(process.platform === "win32")(
		"nor does the path separator",
		async () => {
			const root = folder(project);
			expect(await run(root, "\\", 3)).toEqual(await run(root, "/", 3));
		},
	);
});

describe("the split by time", () => {
	test("the longest files go first, each to the shard with the least so far", () => {
		const files = [
			file("tests/a.test.ts", 5),
			file("tests/b.test.ts", 9),
			file("tests/c.test.ts", 4),
			file("tests/d.test.ts", 1),
		];
		expect(splitIntoShards(files, 2)).toEqual([
			["tests/b.test.ts", "tests/d.test.ts"],
			["tests/a.test.ts", "tests/c.test.ts"],
		]);
	});

	test("the files that read the store share few shards, and the others fill up all of them", () => {
		const files = [
			...Array.from({ length: 6 }, (_, i) => file(`s${i}`, 10, true)),
			...Array.from({ length: 18 }, (_, i) => file(`o${i}`, 10)),
		];
		// 60 of 240 s: two of the eight shards of 30 s.
		const shards = splitIntoShards(files, 8);
		expect(
			shards.map((s) => s.filter((p) => p.startsWith("s")).length),
		).toEqual([3, 3, 0, 0, 0, 0, 0, 0]);
		expect(shards.map((s) => s.length)).toEqual([3, 3, 3, 3, 3, 3, 3, 3]);
	});

	test("a file without a recorded time counts as the median of its folder, else of all files", () => {
		const times = {
			"tests/engine/a.test.ts": 10,
			"tests/engine/b.test.ts": 50,
			"tests/engine/c.test.ts": 400,
			"tests/unit/d.test.ts": 1,
			"tests/unit/e.test.ts": 2,
		};
		expect(secondsOf("tests/engine/b.test.ts", times)).toBe(50);
		expect(secondsOf("tests/engine/new.test.ts", times)).toBe(50);
		expect(secondsOf("tests/unit/new.test.ts", times)).toBe(2);
		expect(secondsOf("tests/other/new.test.ts", times)).toBe(10);
		expect(secondsOf("tests/other/new.test.ts", {})).toBe(1);
	});
});

describe("which files read the shared store", () => {
	test("by their imports, direct or through a helper, and not by a mention", () => {
		const root = folder({
			"tests/engine/_reports.ts": "",
			"tests/engine/_pair.ts": 'import { r } from "./_reports.ts";',
			"tests/engine/_loop.ts": 'import "./_loop.ts";',
			"tests/engine/direct.test.ts":
				'import {\n\tr,\n} from "./_reports.ts";\nimport "./_loop.ts";',
			"tests/engine/helper.test.ts":
				'import "./_loop.ts";\nimport { p } from "./_pair.ts";',
			"tests/unit/dynamic.test.ts":
				'const { r } = await import(\n\t"../engine/_reports.ts"\n);',
			"tests/engine/mention.test.ts":
				'// like tests/engine/_reports.ts\nimport "./_loop.ts";\nimport { x } from "../../src/x.ts";',
		});
		const reads = (path: string) => readsStore(path, root);
		expect(reads("tests/engine/direct.test.ts")).toBe(true);
		expect(reads("tests/engine/helper.test.ts")).toBe(true);
		expect(reads("tests/unit/dynamic.test.ts")).toBe(true);
		expect(reads("tests/engine/mention.test.ts")).toBe(false);
	});

	test("in this repository they are found, and share fewer shards than a push has", () => {
		const reads = (path: string) => readsStore(path, ROOT);
		expect(reads("tests/engine/card-conditions.test.ts")).toBe(true);
		expect(reads("tests/engine/weapon-pair.test.ts")).toBe(false);
		const holding = planShards(FILES, ROOT, 8).filter((s) => s.some(reads));
		expect(holding.length).toBeLessThan(8);
	});
});

test("the times come from the last report that has the file, else stay as they were", () => {
	const report = (times: Record<string, number>) => ({
		testResults: Object.entries(times).map(([path, ms]) => ({
			name: `D:/a/repo/repo/${path}`,
			startTime: 1000,
			endTime: 1000 + ms,
		})),
	});
	const [a, b, c, d, gone] = ["a", "b", "c", "d", "gone"].map(
		(name) => `tests/${name}.test.ts`,
	) as [string, string, string, string, string];
	expect(
		shardTimes(
			[a, b, c, d],
			[report({ [a]: 9000, [b]: 4200 }), report({ [a]: 12, [gone]: 5000 })],
			{ [a]: 7, [c]: 30, [gone]: 8 },
		),
	).toEqual({ [a]: 1, [b]: 5, [c]: 30 });
});
