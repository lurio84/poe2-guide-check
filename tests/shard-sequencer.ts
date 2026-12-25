import { readFileSync, statSync } from "node:fs";
import { join, posix, relative } from "node:path";
import { BaseSequencer, type TestSpecification } from "vitest/node";
import recorded from "./shard-times.json" with { type: "json" };

// Which test files run in which shard of `vitest --shard=i/n` (engine.yml), split by recorded time instead of by
// Vitest's hash of the path. Every shard works out the whole split on its own machine, so it may depend on nothing but
// the list of files, their imports and tests/shard-times.json. Unit tests: tests/unit/shard-sequencer.test.ts.

/** Files that import this one, directly or through a helper, read reports that only one machine shares. */
const STORE = "tests/engine/_reports.ts";
/**
 * How far over an even split the shards of those files may go. Their recorded time holds reports that several shards
 * measured again, and fewer shards measure fewer. Worked out from the runs of 2026-12-25 (c33ad79c, c59685c5): never
 * over an even split is 4 shards and 38 reports measured, this is 3 and 29, with the slowest shard no slower.
 */
const STORE_OVER = 1.25;

export interface ShardFile {
	/** From the root of the repository, with `/`. */
	path: string;
	seconds: number;
	readsStore: boolean;
}

// Not localeCompare: its order depends on the machine's language.
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The paths of each shard. The files that read the store share as few shards as their time allows (STORE_OVER); the
 * others then fill all the shards. Longest first, each to the shard with the least so far.
 */
export function splitIntoShards(
	files: readonly ShardFile[],
	count: number,
): string[][] {
	const shards = Array.from({ length: count }, () => ({
		seconds: 0,
		paths: [] as string[],
	}));
	const place = (group: ShardFile[], into: typeof shards) => {
		for (const file of group) {
			const least = into.reduce((a, b) => (b.seconds < a.seconds ? b : a));
			least.seconds += file.seconds;
			least.paths.push(file.path);
		}
	};
	const total = (group: ShardFile[]) =>
		group.reduce((sum, file) => sum + file.seconds, 0);

	const longestFirst = [...files].sort(
		(a, b) => b.seconds - a.seconds || byText(a.path, b.path),
	);
	const store = longestFirst.filter((file) => file.readsStore);
	const others = longestFirst.filter((file) => !file.readsStore);
	const evenSplit = total(longestFirst) / count;
	const storeShards = Math.max(
		Math.ceil(total(store) / (evenSplit * STORE_OVER)),
		count - others.length, // Vitest fails a shard without files.
	);
	place(store, shards.slice(0, storeShards));
	place(others, shards);
	return shards.map((shard) => shard.paths);
}

const middle = (values: number[]) =>
	values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Recorded seconds of a file. One that was never recorded counts as the median of its folder, else of all files. */
export function secondsOf(
	path: string,
	times: Readonly<Record<string, number>> = recorded,
): number {
	const known = times[path];
	if (known !== undefined) return known;
	const folder = posix.dirname(path);
	const siblings = Object.keys(times).filter(
		(other) => posix.dirname(other) === folder,
	);
	return (
		middle(siblings.map((other) => times[other] as number)) ??
		middle(Object.values(times)) ??
		1
	);
}

const IMPORT = /\b(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g;

/** Whether a test file imports the shared store, itself or through other files of tests/. */
export function readsStore(
	path: string,
	root: string,
	seen = new Set<string>(),
): boolean {
	if (path === STORE) return true;
	if (seen.has(path) || !path.startsWith("tests/")) return false;
	seen.add(path);
	const file = join(root, path);
	if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return false;
	return [...readFileSync(file, "utf8").matchAll(IMPORT)].some((match) =>
		readsStore(posix.join(posix.dirname(path), match[1] as string), root, seen),
	);
}

/** The split of these test files of the repository at `root`, in whatever order they are given. */
export const planShards = (
	paths: readonly string[],
	root: string,
	count: number,
): string[][] =>
	splitIntoShards(
		paths.map((path) => ({
			path,
			seconds: secondsOf(path),
			readsStore: readsStore(path, root),
		})),
		count,
	);

const pathIn = (root: string, file: TestSpecification) =>
	relative(root, file.moduleId).replaceAll("\\", "/");

/** Without `--shard` this is Vitest's own sequencer: Vitest calls `shard` only with it, and `sort` checks it. */
export class ShardSequencer extends BaseSequencer {
	async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
		const { root, shard } = this.ctx.config;
		if (!shard) return files;
		const paths = [...new Set(files.map((file) => pathIn(root, file)))];
		const mine = planShards(paths, root, shard.count)[shard.index - 1];
		return files.filter((file) => mine?.includes(pathIn(root, file)));
	}

	/** Longest first, so that a long file does not start last. A new machine has no earlier run for Vitest to sort by. */
	async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
		const { root, shard } = this.ctx.config;
		const sorted = await super.sort(files);
		if (!shard) return sorted;
		const seconds = (file: TestSpecification) => secondsOf(pathIn(root, file));
		return sorted.sort((a, b) => seconds(b) - seconds(a));
	}
}
