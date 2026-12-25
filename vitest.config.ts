import { defineConfig } from "vitest/config";
import { ShardSequencer } from "./tests/shard-sequencer.ts";

export default defineConfig({
	test: {
		include: ["tests/**/*.test.ts"],
		// Per test. Engine tests that take 40 s on a PC have reached 100 s on a GitHub runner.
		testTimeout: 300_000,
		// Only changes `--shard` runs: which files each shard gets, and longest first.
		sequence: { sequencer: ShardSequencer },
	},
});
