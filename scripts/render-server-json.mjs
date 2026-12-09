#!/usr/bin/env node
// Renders server.json (official MCP registry metadata) for one release from packaging/server.template.json.
// CLI: node scripts/render-server-json.mjs --version <semver> (--mcpb <file> | --sha256 <hex>) [--out server.json]
// Schema: https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SHA256 = /^[a-f0-9]{64}$/;
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

export function mcpbFileName(name, version) {
	return `${name}-${version}-win32.mcpb`;
}

export function renderServerJson({ version, sha256, pkg, template }) {
	if (!SEMVER.test(version)) throw new Error(`bad version: ${version}`);
	if (!SHA256.test(sha256))
		throw new Error("sha256 must be 64 lowercase hex chars");
	const repoUrl = pkg.repository.url.replace(/\.git$/, "");
	const url = `${repoUrl}/releases/download/v${version}/${mcpbFileName(pkg.name, version)}`;
	const text = JSON.stringify(template)
		.replaceAll("__REPOSITORY_URL__", repoUrl)
		.replaceAll("__VERSION__", version)
		.replaceAll("__MCPB_URL__", url)
		.replaceAll("__SHA256__", sha256);
	const out = JSON.parse(text);
	const problems = validateServerJson(out);
	if (problems.length) throw new Error(problems.join("; "));
	return out;
}

function validatePackage(k, version) {
	const p = [];
	if (k.registryType !== "mcpb") p.push("registryType must be mcpb");
	if (!/^https:\/\/github\.com\/.+\.mcpb$/.test(k.identifier ?? ""))
		p.push("identifier must be a GitHub release .mcpb URL");
	if (!k.identifier?.includes("mcp")) p.push('identifier must contain "mcp"');
	if (!k.identifier?.includes(`/v${version}/`))
		p.push("identifier tag must match version");
	if (!SHA256.test(k.fileSha256 ?? "")) p.push("fileSha256 must be 64 hex");
	if (k.transport?.type !== "stdio") p.push("transport must be stdio");
	return p;
}

// Local structural checks mirroring registry rules (the authoritative check is `mcp-publisher validate` in CI).
export function validateServerJson(s) {
	const p = [];
	if (!/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/.test(s.name ?? ""))
		p.push("name must be reverse-DNS namespace/name");
	if (!s.name?.startsWith("io.github.lurio84/"))
		p.push("name must start with io.github.lurio84/");
	if (!s.description || s.description.length > 100)
		p.push("description must be 1-100 chars");
	if (!s.version || !SEMVER.test(s.version)) p.push("bad version");
	if (s.packages?.length !== 1) p.push("expected exactly one package");
	for (const k of s.packages ?? []) p.push(...validatePackage(k, s.version));
	return p;
}

function arg(name) {
	const i = process.argv.indexOf(`--${name}`);
	return i > 0 ? process.argv[i + 1] : undefined;
}

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
	const template = JSON.parse(
		readFileSync(join(root, "packaging", "server.template.json"), "utf8"),
	);
	const version = arg("version") ?? pkg.version;
	const mcpb = arg("mcpb");
	const sha256 =
		arg("sha256") ??
		(mcpb
			? createHash("sha256").update(readFileSync(mcpb)).digest("hex")
			: undefined);
	if (!sha256) {
		console.error("render-server-json: need --mcpb <file> or --sha256 <hex>");
		process.exit(2);
	}
	try {
		const out = renderServerJson({ version, sha256, pkg, template });
		writeFileSync(
			resolve(arg("out") ?? "server.json"),
			`${JSON.stringify(out, null, "\t")}\n`,
		);
		console.log(
			`render-server-json: ${out.name} ${out.version} sha256=${sha256}`,
		);
	} catch (e) {
		console.error(`render-server-json: FAIL: ${e.message}`);
		process.exit(1);
	}
}
