import { createRequire } from "node:module";
import { Client } from "@modelcontextprotocol/client";
import {
	getDefaultEnvironment,
	StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";
import { describe, expect, test } from "vitest";

const require = createRequire(import.meta.url);
const pkg = require("../package.json") as { version: string };

describe("MCP server version", () => {
	test("[R-12] reports package.json version on initialize", async () => {
		const client = new Client({
			name: "poe2gc-version-test",
			version: "0.0.0",
		});
		const transport = new StdioClientTransport({
			command: process.execPath,
			args: ["src/mcp/server.ts"],
			env: {
				...getDefaultEnvironment(),
				...(process.env.POE2GC_RUNTIME
					? { POE2GC_RUNTIME: process.env.POE2GC_RUNTIME }
					: {}),
			},
			stderr: "pipe",
		});
		try {
			await client.connect(transport);
			expect(client.getServerVersion()).toEqual({
				name: "poe2-guide-check",
				version: pkg.version,
			});
		} finally {
			await client.close().catch(() => {});
		}
	});
});
