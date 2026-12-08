#!/usr/bin/env node
// Bundles the MCP server (src/mcp/server.ts) and CLI (src/cli.ts) into plain node20 JS in dist/.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export async function buildBundles(outDir = join(root, "dist")) {
	const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
	const explainPrompt = readFileSync(
		join(root, "prompts", "r18-explain.md"),
		"utf8",
	);

	mkdirSync(outDir, { recursive: true });

	const result = await build({
		entryPoints: {
			server: join(root, "src", "mcp", "server.ts"),
			cli: join(root, "src", "cli.ts"),
		},
		outdir: outDir,
		bundle: true,
		platform: "node",
		target: "node20",
		format: "esm",
		metafile: true,
		logLevel: "warning",
		define: {
			__POE2GC_VERSION__: JSON.stringify(pkg.version),
			__POE2GC_EXPLAIN_PROMPT__: JSON.stringify(explainPrompt),
		},
	});

	writeFileSync(
		join(outDir, "package.json"),
		`${JSON.stringify({ type: "module" })}\n`,
		"utf8",
	);
	writeFileSync(
		join(outDir, "metafile.json"),
		`${JSON.stringify(result.metafile, null, "\t")}\n`,
		"utf8",
	);

	return {
		outDir,
		serverPath: join(outDir, "server.js"),
		cliPath: join(outDir, "cli.js"),
		metafile: result.metafile,
	};
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
	const outDir = process.argv[2]
		? resolve(process.argv[2])
		: join(root, "dist");
	const { serverPath, cliPath } = await buildBundles(outDir);
	console.log(`Built bundles -> ${serverPath}, ${cliPath}`);
}
