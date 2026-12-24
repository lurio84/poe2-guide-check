import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";

const root = process.cwd();
const mod = (await import(
	pathToFileURL(join(root, "scripts", "render-server-json.mjs")).href
)) as {
	renderServerJson: (a: unknown) => {
		name: string;
		title: string;
		websiteUrl: string;
		description: string;
		version: string;
		packages: {
			identifier: string;
			fileSha256: string;
			registryType: string;
			transport: { type: string };
		}[];
	};
	validateServerJson: (s: unknown) => string[];
};
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const template = JSON.parse(
	readFileSync(join(root, "packaging", "server.template.json"), "utf8"),
);
const sha = `${"a".repeat(63)}f`;
const render = (version = "9.8.7-beta.1", sha256 = sha) =>
	mod.renderServerJson({ version, sha256, pkg, template });

function firstPkg(s: ReturnType<typeof render>) {
	const p = s.packages[0];
	if (!p) throw new Error("no package");
	return p;
}

describe("server.json rendering (MCP registry)", () => {
	test("renders for a fake version with matching URL, hash and stdio mcpb package", () => {
		const s = render();
		expect(s.name).toBe("io.github.lurio84/poe2-guide-check");
		expect(s.version).toBe("9.8.7-beta.1");
		expect(s.packages).toHaveLength(1);
		const p = firstPkg(s);
		expect(p.registryType).toBe("mcpb");
		expect(p.transport.type).toBe("stdio");
		expect(p.identifier).toBe(
			"https://github.com/lurio84/poe2-guide-check/releases/download/v9.8.7-beta.1/poe2-guide-check-9.8.7-beta.1-win32.mcpb",
		);
		expect(p.fileSha256).toBe(sha);
	});
	test("carries the product name and the site, within the schema's limits", () => {
		const s = render();
		expect(s.title).toBe("PoE2 Guide Check");
		expect(s.title.length).toBeLessThanOrEqual(100);
		expect(new URL(s.websiteUrl).href).toBe(
			"https://lurio84.github.io/poe2-guide-check/",
		);
	});
	test("description is 1-100 chars", () => {
		const d = render().description;
		expect(d.length).toBeGreaterThan(0);
		expect(d.length).toBeLessThanOrEqual(100);
	});
	test('package URL contains "mcp" and sha256 is 64 lowercase hex', () => {
		const p = firstPkg(render());
		expect(p.identifier).toContain("mcp");
		expect(p.fileSha256).toMatch(/^[a-f0-9]{64}$/);
	});
	test("rejects bad sha256 and bad version", () => {
		expect(() => render("1.0.0", "ABC")).toThrow(/sha256/);
		expect(() => render("1.0.0", sha.toUpperCase())).toThrow(/sha256/);
		expect(() => render("^1.0.0")).toThrow(/version/);
	});
	test("validator flags a URL without mcp and an over-long description", () => {
		const s = render();
		const bad = {
			...s,
			description: "x".repeat(101),
			packages: [
				{
					...s.packages[0],
					identifier:
						"https://github.com/a/b/releases/download/v9.8.7-beta.1/x.zip",
				},
			],
		};
		const problems = mod.validateServerJson(bad);
		expect(problems.join("|")).toMatch(/description/);
		expect(problems.join("|")).toMatch(/mcp/);
	});
});
