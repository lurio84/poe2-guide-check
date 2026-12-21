import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import {
	getDefaultEnvironment,
	StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { QUEST_TREE_WARNING } from "../../src/report/quest-tree.ts";
import { GGG_NOTICE } from "../../src/report/render.ts";
import { loadToolInfo } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// Per-run temp folder for the spawned server: the report path hashes only the share codes,
// so a shared tmpdir lets another worktree's run overwrite this run's report mid-test.
const RUN_TMP = mkdtempSync(join(tmpdir(), "poe2gc-mcptest-"));

// R-12 slice 1: stdio MCP server with the `compare_builds` tool. Contract:
// contracts/archive/R-12-tool.md. Target tests written before the implementation: every test is
// `test.fails` until the implementer's gate removes `.fails`; never remove it by hand.
// src/mcp/server.ts and src/compare/report.ts do not exist yet, so report.ts is loaded with
// a dynamic import inside the test and the MCP client connects lazily inside tests (missing
// modules/files fail tests at runtime, not `npm run typecheck` or hook collection).
// Moved off the 0.5 pairs (2026-12-21): compare_builds runs on F4 (was F1); the summaries check runs on
// F4-F7 plus a synthetic swapped pair built in-test from F4 (`synthUserXml`), the only 1.0 source of a
// nonzero swap-slot row in `unrankedRows` (R-17k; F1 had two). The R-09q quest-tree warning exists only on
// 0.5 trees, so its report.json check stays on F1.

const FIXTURES = ["F4", "F5", "F6", "F7"] as const;
/** report.json warning for F4 (main skill Thrashing Vines deals no Elemental damage), probe 2026-12-21. */
const F4_DEALS_NO_WARNING =
	"Your main skill deals no Elemental damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add Elemental damage measure 0 % for it.";
const allFixturesExist = FIXTURES.every(
	(f) =>
		existsSync(`tests/fixtures/${f}/guide.txt`) &&
		existsSync(`tests/fixtures/${f}/user.txt`),
);

const pair = (side: "guide" | "user", f: "F1" | "F4" = "F4") =>
	`tests/fixtures/${f}/${side}.txt`;
const codeOf = (side: "guide" | "user", f: "F1" | "F4" = "F4") =>
	readFileSync(pair(side, f), "utf8").trim();
const f4Xml = (side: "guide" | "user") => decodeShareCode(codeOf(side));

/** Applies a string/regex replacement and asserts it actually changed the XML. */
function replaceChecked(
	xml: string,
	pattern: string | RegExp,
	replacement: string,
	label: string,
): string {
	const next = xml.replace(pattern, replacement);
	expect(next, `expected XML replace to match: ${label}`).not.toBe(xml);
	return next;
}

/**
 * Synthetic user: the F4 user renumbered (weapon sets 1 and 2 swapped, saved on set 2, item-granted groups
 * moved with their weapon), its set-2 staff replaced by the F4 guide's Ghoul Pile with "87% more Spell
 * Damage" rolled to 77 % (same name, different version) and that staff's granted Consecrate group.
 */
function synthUserXml(): string {
	const guide = f4Xml("guide");
	let xml = f4Xml("user");
	const guideStaff = /<Item id="4">([\s\S]*?)<\/Item>/.exec(guide)?.[1] ?? "";
	expect(guideStaff, "F4 guide item 4 is Ghoul Pile").toContain("Ghoul Pile");
	const staff = replaceChecked(
		guideStaff,
		"87% more Spell Damage",
		"77% more Spell Damage",
		"Ghoul Pile roll",
	);
	xml = replaceChecked(
		xml,
		/<Item id="1">[\s\S]*?<\/Item>/,
		`<Item id="1">${staff}</Item>`,
		"user item 1 -> Ghoul Pile",
	);
	const guideGroup =
		/<Skill [^>]*source="Item:4:Ghoul Pile, Sanctified Staff">[\s\S]*?<\/Skill>/.exec(
			guide,
		)?.[0] ?? "";
	const userGroup = replaceChecked(
		guideGroup,
		'set1="true" set2="false" set3="false" slot="Weapon 1" source="Item:4:',
		'set1="false" set2="true" set3="false" slot="Weapon 1 Swap" source="Item:1:',
		"Consecrate group -> user set 2",
	);
	xml = replaceChecked(
		xml,
		/<Skill [^>]*source="Item:1:Screamcatcher, Roaring Staff">[\s\S]*?<\/Skill>/,
		userGroup,
		"user staff group",
	);
	xml = replaceChecked(
		xml,
		'set1="false" set2="true" set3="false" slot="Weapon 1 Swap" source="Item:2:',
		'set1="true" set2="false" set3="false" slot="Weapon 1" source="Item:2:',
		"wand group -> set 1",
	);
	for (const [a, b] of [
		["Weapon 1", "Weapon 1 Swap"],
		["Weapon 2", "Weapon 2 Swap"],
	] as const) {
		xml = replaceChecked(
			xml,
			`name="${a}"/>`,
			'name="__TMP__"/>',
			`${a} -> tmp`,
		);
		xml = replaceChecked(xml, `name="${b}"/>`, `name="${a}"/>`, `${b} -> ${a}`);
		xml = replaceChecked(
			xml,
			'name="__TMP__"/>',
			`name="${b}"/>`,
			`tmp -> ${b}`,
		);
	}
	xml = replaceChecked(
		xml,
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="1">',
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="2">',
		"Items weaponSet 1 -> 2",
	);
	return replaceChecked(
		xml,
		'<ItemSet id="1" title="Default" weaponSet="1">',
		'<ItemSet id="1" title="Default" weaponSet="2">',
		"ItemSet weaponSet 1 -> 2",
	);
}

let synthHost: EngineHost | undefined;
/** The synthetic swapped pair (F4 guide vs renumbered F4 user), no preset like `fixtureReport`. */
const syntheticReport = async (): Promise<CompareReport> => {
	synthHost ??= new EngineHost();
	const r = await compareReport(synthHost, f4Xml("guide"), synthUserXml());
	expect(r.weaponSetMapping).toBe("swapped");
	expect(r.basis.ehpWeaponSet?.user).toMatchObject({ saved: 2, measured: 1 });
	return r;
};
const summaryReport = (fixture: (typeof FIXTURES)[number] | "SYN") =>
	fixture === "SYN" ? syntheticReport() : fixtureReport(fixture);

const extractText = (
	content: ReadonlyArray<{ type: string; text?: string }>,
): string =>
	content
		.filter(
			(b): b is { type: "text"; text: string } =>
				b.type === "text" && typeof b.text === "string",
		)
		.map((b) => b.text)
		.join("\n");

let client: Client | undefined;
let connectPromise: Promise<Client> | undefined;
type CallToolResult = Awaited<ReturnType<Client["callTool"]>>;
const compareBuildsMemo = new Map<string, Promise<CallToolResult>>();

const getClient = (): Promise<Client> => {
	connectPromise ??= (async () => {
		const c = new Client({ name: "poe2gc-mcp-test", version: "0.0.0" });
		const transport = new StdioClientTransport({
			command: process.execPath,
			args: ["src/mcp/server.ts"],
			env: {
				...getDefaultEnvironment(),
				TEMP: RUN_TMP,
				TMP: RUN_TMP,
				TMPDIR: RUN_TMP,
				...(process.env.POE2GC_RUNTIME
					? { POE2GC_RUNTIME: process.env.POE2GC_RUNTIME }
					: {}),
			},
			stderr: "pipe",
		});
		try {
			await c.connect(transport);
		} catch (err) {
			connectPromise = undefined;
			await transport.close().catch(() => {});
			throw err;
		}
		client = c;
		return c;
	})();
	return connectPromise;
};

const callCompareBuilds = (
	guide: string,
	user: string,
	preset?: "mapping" | "pinnacle-boss" | "none",
): Promise<CallToolResult> => {
	const key = `${guide}\0${user}\0${preset ?? ""}`;
	let p = compareBuildsMemo.get(key);
	if (!p) {
		p = (async () => {
			const c = await getClient();
			return c.callTool(
				{
					name: "compare_builds",
					arguments: preset ? { guide, user, preset } : { guide, user },
				},
				{ timeout: 300_000 },
			);
		})().catch((err) => {
			compareBuildsMemo.delete(key);
			throw err;
		});
		compareBuildsMemo.set(key, p);
	}
	return p;
};

/**
 * R-17k (maintainer 2026-12-08): swap-slot rows listed in the summary's unrankedRows with reason
 * swap-slot, pinned per fixture (synthetic swapped pair: Weapon 1, EHP -10.9 % in the user's measured
 * set 1, probe 2026-12-21; F4-F7 have none); returns their keys, the only rows exempt from the ranked-rows check.
 */
function checkedUnrankedKeys(
	fixture: (typeof FIXTURES)[number] | "SYN",
	parsed: { unrankedRows?: Array<{ key: string; reason: string }> },
	rows: ReadonlyArray<{ key: string; zero?: boolean }>,
): Set<string> {
	const unranked = parsed.unrankedRows ?? [];
	expect(
		unranked.map((r) => r.key),
		`${fixture} unranked rows`,
	).toEqual(fixture === "SYN" ? ["slot:Weapon 1"] : []);
	for (const r of unranked) {
		expect(r.reason, `${fixture} ${r.key} reason`).toBe("swap-slot");
		expect(
			rows.find((x) => x.key === r.key)?.zero,
			`${fixture} ${r.key} nonzero`,
		).toBe(false);
	}
	return new Set(unranked.map((r) => r.key));
}

describe("MCP server over stdio (R-12 slice 1)", () => {
	afterAll(async () => {
		await client?.close();
		await synthHost?.shutdown();
		await shutdownReportHost();
	});

	// R-12 slice 3 (contracts/archive/R-12-prompt.md): the server ships the R-18 prompt.
	test("[R-12] prompts/list exposes explain_against_guide with guide, user and guide_text", async () => {
		const c = await getClient();
		const { prompts } = await c.listPrompts();
		const p = prompts.find((x) => x.name === "explain_against_guide");
		expect(p).toBeDefined();
		expect((p?.arguments ?? []).map((a) => a.name).sort()).toEqual([
			"guide",
			"guide_text",
			"user",
		]);
	});

	test("[R-12] getPrompt returns the shipped prompt verbatim plus the compare_builds instruction and the guide text", async () => {
		const c = await getClient();
		const shipped = readFileSync("prompts/r18-explain.md", "utf8");
		const res = await c.getPrompt({
			name: "explain_against_guide",
			arguments: {
				guide: "GCODE",
				user: "UCODE",
				guide_text: "[03] sample guide words here",
			},
		});
		expect(res.messages).toHaveLength(1);
		const m = res.messages[0];
		expect(m?.role).toBe("user");
		const text = m?.content.type === "text" ? m.content.text : "";
		expect(text.startsWith(shipped.trimEnd())).toBe(true);
		expect(text).toContain("compare_builds");
		expect(text).toContain("GCODE");
		expect(text).toContain("UCODE");
		const at = text.indexOf("GUIDE TEXT:");
		expect(at).toBeGreaterThan(-1);
		expect(text.slice(at)).toContain("[03] sample guide words here");
	});

	test("[R-12] compare_builds description names explain_against_guide", async () => {
		const c = await getClient();
		const { tools } = await c.listTools();
		const d = tools.find((t) => t.name === "compare_builds")?.description ?? "";
		expect(d).toContain("explain_against_guide");
		expect(d).toContain("{{");
	});

	test("[R-12] tools/list exposes compare_builds with guide and user", async () => {
		const c = await getClient();
		const { tools } = await c.listTools();
		const tool = tools.find((t) => t.name === "compare_builds");
		expect(tool).toBeDefined();
		expect(tool?.inputSchema.type).toBe("object");
		const props = tool?.inputSchema.properties as
			| Record<string, { type?: string }>
			| undefined;
		expect(props?.guide?.type).toBe("string");
		expect(props?.user?.type).toBe("string");
		expect(tool?.inputSchema.required).toEqual(
			expect.arrayContaining(["guide", "user"]),
		);
	});

	describe.skipIf(!existsSync(pair("user")))("F4 compare_builds", () => {
		test("[R-12] an invalid guide code is isError naming guide, and a later valid call succeeds", async () => {
			const c = await getClient();
			const guide = codeOf("guide");
			const user = codeOf("user");

			const bad = await c.callTool({
				name: "compare_builds",
				arguments: { guide: "not-a-valid-pob2-share-code!!!", user },
			});
			expect(bad.isError).toBe(true);
			expect(extractText(bad.content)).toMatch(/\bguide\b/i);

			const good = await callCompareBuilds(guide, user);
			expect(good.isError).not.toBe(true);
			const text = extractText(
				good.content as ReadonlyArray<{ type: string; text?: string }>,
			);
			expect(text.length).toBeGreaterThan(0);
			expect(text.length).toBeLessThanOrEqual(32_000);
		}, 300_000);

		test("[R-12] F4 compare_builds returns ≤32,000 chars and a path whose JSON deep-equals compareReport on F4", async () => {
			const guide = codeOf("guide");
			const user = codeOf("user");

			// Explicit "none": the guide-and-user hash and fixtureReport (library default) belong to "none" (R-10c).
			const res = await callCompareBuilds(guide, user, "none");
			expect(res.isError).not.toBe(true);

			const text = extractText(
				res.content as ReadonlyArray<{ type: string; text?: string }>,
			);
			expect(text.length).toBeGreaterThan(0);
			expect(text.length).toBeLessThanOrEqual(32_000);

			// assumed: tool result text is compact JSON from summarize(report, path) with a `path` field.
			const parsed = JSON.parse(text) as { path?: unknown };
			expect(typeof parsed.path).toBe("string");
			const reportPath = parsed.path as string;
			expect(isAbsolute(reportPath)).toBe(true);
			const expectedHash = createHash("sha256")
				.update(`${guide}\n${user}`)
				.digest("hex")
				.slice(0, 16);
			expect(reportPath).toBe(join(RUN_TMP, "poe2gc", `${expectedHash}.json`));
			expect(existsSync(reportPath)).toBe(true);

			const fileJson = JSON.parse(readFileSync(reportPath, "utf8")) as unknown;
			const expected = await fixtureReport("F4");
			// report.json = the compare report plus the `tool` footer field (version + PoB2 pin).
			// F4 is on tree 1_0 (no quest-tree warning); its main skill deals no Elemental damage, so
			// report.json carries the deals-no warning (probe 2026-12-21).
			expect(fileJson).toEqual({
				...expected,
				tool: loadToolInfo(),
				warnings: [F4_DEALS_NO_WARNING],
			});
		}, 300_000);
	});

	// R-09q: only a 0.5 tree carries the quest-tree warning; stays on F1 (0.5 pair) until F1-F3 go.
	describe.skipIf(!existsSync(pair("user", "F1")))(
		"F1 quest-tree warning",
		() => {
			test("[R-09] F1 (tree 0_5): report.json carries the quest-tree warning", async () => {
				const res = await callCompareBuilds(
					codeOf("guide", "F1"),
					codeOf("user", "F1"),
					"none",
				);
				expect(res.isError).not.toBe(true);
				const parsed = JSON.parse(
					extractText(
						res.content as ReadonlyArray<{ type: string; text?: string }>,
					),
				) as { path: string };
				const fileJson = JSON.parse(readFileSync(parsed.path, "utf8")) as {
					warnings?: string[];
				};
				expect(fileJson.warnings).toEqual([QUEST_TREE_WARNING]);
			}, 300_000);
		},
	);

	describe("compare_builds preset (R-10b)", () => {
		test("[R-10] tools/list: compare_builds has an optional preset enum none|pinnacle-boss|mapping", async () => {
			const c = await getClient();
			const { tools } = await c.listTools();
			const tool = tools.find((t) => t.name === "compare_builds");
			const schema = tool?.inputSchema as {
				properties?: Record<string, { enum?: string[] }>;
				required?: string[];
			};
			expect(schema.properties?.preset?.enum?.slice().sort()).toEqual([
				"mapping",
				"none",
				"pinnacle-boss",
			]);
			expect(schema.required ?? []).not.toContain("preset");
		});

		test("[R-10] an unknown preset is rejected naming preset, before any engine work", async () => {
			const c = await getClient();
			let message = "";
			try {
				const res = await c.callTool({
					name: "compare_builds",
					arguments: { guide: "x", user: "y", preset: "boss" },
				});
				expect(res.isError).toBe(true);
				message = extractText(
					res.content as ReadonlyArray<{ type: string; text?: string }>,
				);
			} catch (err) {
				message = err instanceof Error ? err.message : String(err);
			}
			expect(message).toMatch(/preset/i);
			// Not a share-code error: validation ran first.
			expect(message).not.toMatch(/share code/i);
		});

		describe.skipIf(!existsSync(pair("user")))("F4 with preset", () => {
			test("[R-10] F4 mapping: report file carries basis.preset + profiles, summary carries them, path differs from no-preset", async () => {
				const guide = codeOf("guide");
				const user = codeOf("user");
				const res = await callCompareBuilds(guide, user, "mapping");
				expect(res.isError).not.toBe(true);
				const summary = JSON.parse(
					extractText(
						res.content as ReadonlyArray<{ type: string; text?: string }>,
					),
				) as {
					path: string;
					basis?: { preset?: string };
					profiles?: unknown;
				};
				const noPresetHash = createHash("sha256")
					.update(`${guide}\n${user}`)
					.digest("hex")
					.slice(0, 16);
				expect(summary.path).not.toBe(
					join(RUN_TMP, "poe2gc", `${noPresetHash}.json`),
				);
				const file = JSON.parse(readFileSync(summary.path, "utf8")) as {
					basis?: { preset?: string };
					profiles?: Record<string, unknown>;
				};
				expect(file.basis?.preset).toBe("mapping");
				expect(Object.keys(file.profiles ?? {}).sort()).toEqual([
					"guideConfig",
					"pobDefault",
					"realistic",
				]);
				expect(summary.basis?.preset).toBe("mapping");
				expect(summary.profiles).toEqual(file.profiles);
			}, 300_000);
		});
		describe.skipIf(!existsSync(pair("user")))(
			"F4 default preset (R-10c)",
			() => {
				test("[R-10] F4 omitted preset: summary basis.preset is pinnacle-boss and the path is the pinnacle-boss path", async () => {
					const guide = codeOf("guide");
					const user = codeOf("user");
					const res = await callCompareBuilds(guide, user);
					expect(res.isError).not.toBe(true);
					const summary = JSON.parse(
						extractText(
							res.content as ReadonlyArray<{ type: string; text?: string }>,
						),
					) as { path: string; basis?: { preset?: string } };
					const hash = createHash("sha256")
						.update(`${guide}\n${user}\npinnacle-boss`)
						.digest("hex")
						.slice(0, 16);
					expect(summary.path).toBe(join(RUN_TMP, "poe2gc", `${hash}.json`));
					expect(summary.basis?.preset).toBe("pinnacle-boss");
					const file = JSON.parse(readFileSync(summary.path, "utf8")) as {
						basis?: { preset?: string };
					};
					expect(file.basis?.preset).toBe("pinnacle-boss");
				}, 300_000);
			},
		);
	});

	describe("compare_builds markdown report (R-11b)", () => {
		describe.skipIf(!existsSync(pair("user")))("F4 markdown report", () => {
			test("[R-11] F4 compare_builds writes .md next to .json with GGG_NOTICE, all nonzero row keys, and summary mdPath + notice", async () => {
				const guide = codeOf("guide");
				const user = codeOf("user");

				// Explicit "none": this test is about the .md file at the guide-and-user hash path (R-10c).
				const res = await callCompareBuilds(guide, user, "none");
				expect(res.isError).not.toBe(true);

				const summary = JSON.parse(
					extractText(
						res.content as ReadonlyArray<{ type: string; text?: string }>,
					),
				) as {
					path: string;
					mdPath?: string;
					notice?: string;
				};
				const hash = createHash("sha256")
					.update(`${guide}\n${user}`)
					.digest("hex")
					.slice(0, 16);
				const expectedJsonPath = join(RUN_TMP, "poe2gc", `${hash}.json`);
				const expectedMdPath = join(RUN_TMP, "poe2gc", `${hash}.md`);

				expect(summary.path).toBe(expectedJsonPath);
				expect(summary.mdPath).toBe(expectedMdPath);
				expect(summary.notice).toBe(GGG_NOTICE);
				expect(existsSync(expectedMdPath)).toBe(true);

				const md = readFileSync(expectedMdPath, "utf8");
				const nonEmptyLines = md
					.split(/\r?\n/)
					.filter((line) => line.trim().length > 0);
				expect(nonEmptyLines.at(-1)).toBe(GGG_NOTICE);

				const jsonReport = JSON.parse(
					readFileSync(expectedJsonPath, "utf8"),
				) as {
					rows: Array<{ key: string; zero: boolean }>;
				};
				const nonzeroKeys = jsonReport.rows
					.filter((r) => !r.zero)
					.map((r) => r.key);
				expect(nonzeroKeys.length).toBeGreaterThan(0);
				for (const key of nonzeroKeys) {
					expect(md, `missing nonzero row key ${key}`).toContain(key);
				}
			}, 300_000);

			test("[R-11] F4 mapping preset: .md path follows preset hash and md says Preset: mapping", async () => {
				const guide = codeOf("guide");
				const user = codeOf("user");

				const res = await callCompareBuilds(guide, user, "mapping");
				expect(res.isError).not.toBe(true);

				const summary = JSON.parse(
					extractText(
						res.content as ReadonlyArray<{ type: string; text?: string }>,
					),
				) as {
					path: string;
					mdPath?: string;
					notice?: string;
				};
				const presetHash = createHash("sha256")
					.update(`${guide}\n${user}\nmapping`)
					.digest("hex")
					.slice(0, 16);
				const expectedMdPath = join(RUN_TMP, "poe2gc", `${presetHash}.md`);

				expect(summary.mdPath).toBe(expectedMdPath);
				expect(summary.notice).toBe(GGG_NOTICE);
				expect(existsSync(expectedMdPath)).toBe(true);

				const md = readFileSync(expectedMdPath, "utf8");
				expect(md).toContain("Preset: mapping");
			}, 300_000);
		});
	});

	describe.skipIf(!allFixturesExist)("F4-F7 summaries (R-12 slice 2)", () => {
		test("[R-12] F4-F7 and synthetic swapped summaries keep every nonzero row key and stay ≤32,000", async () => {
			for (const fixture of [...FIXTURES, "SYN"] as const) {
				const report = await summaryReport(fixture);
				const out = summarize(report, `/tmp/poe2gc/${fixture}.json`);
				expect(out.length, `${fixture} summary length`).toBeLessThanOrEqual(
					32_000,
				);

				const parsed = JSON.parse(out) as {
					rows?: Array<{ key: string }>;
					unrankedRows?: Array<{ key: string; reason: string }>;
				};
				const summaryKeys = new Set((parsed.rows ?? []).map((r) => r.key));
				// R-17k (maintainer 2026-12-08): a swap-slot row (the synthetic pair's Weapon 1 row, nonzero EHP
				// in the user's measured set 1, swapped mapping) is not ranked; it counts as kept when the summary
				// lists it in unrankedRows with reason swap-slot. Only those rows are exempt, pinned per fixture.
				const exempt = checkedUnrankedKeys(fixture, parsed, report.rows);
				const nonzeroKeys = report.rows
					.filter((r) => !r.zero)
					.map((r) => r.key);
				expect(
					nonzeroKeys.length,
					`${fixture} nonzero row count`,
				).toBeGreaterThan(0);
				for (const key of nonzeroKeys) {
					if (exempt.has(key)) continue;
					expect(
						summaryKeys.has(key),
						`${fixture} summary missing nonzero row ${key}`,
					).toBe(true);
				}
			}
		}, 600_000);
	});

	test("[R-12] every stdout line of a raw spawn is a JSON-RPC message", async () => {
		const child = spawn(process.execPath, ["src/mcp/server.ts"], {
			stdio: ["pipe", "pipe", "pipe"],
			env: process.env,
		});

		try {
			const initReq = {
				jsonrpc: "2.0",
				id: 1,
				method: "initialize",
				params: {
					protocolVersion: "2025-03-26",
					capabilities: {},
					clientInfo: { name: "raw-stdout-test", version: "0.0.0" },
				},
			};

			const stdout = await new Promise<string>((resolve, reject) => {
				let buf = "";
				const timer = setTimeout(() => {
					child.kill();
					reject(new Error("timed out waiting for initialize response"));
				}, 15_000);

				const finish = () => {
					clearTimeout(timer);
					resolve(buf);
				};

				child.stdout.setEncoding("utf8");
				child.stdout.on("data", (chunk: string) => {
					buf += chunk;
					const lines = buf.split(/\r?\n/).filter((l) => l.length > 0);
					for (const line of lines) {
						try {
							const msg = JSON.parse(line) as { id?: unknown };
							if (msg.id === 1) {
								child.stdin.end();
								return;
							}
						} catch {
							// Non-JSON line will be caught by the assertion below.
						}
					}
				});

				child.once("error", (err) => {
					clearTimeout(timer);
					reject(err);
				});
				child.once("close", finish);

				child.stdin.write(`${JSON.stringify(initReq)}\n`);
			});

			const lines = stdout.split(/\r?\n/).filter((l) => l.length > 0);
			expect(lines.length).toBeGreaterThan(0);

			let sawInitResponse = false;
			for (const line of lines) {
				const msg = JSON.parse(line) as Record<string, unknown>;
				expect(msg.jsonrpc).toBe("2.0");
				expect("id" in msg || "method" in msg).toBe(true);
				if (msg.id === 1 && "result" in msg) {
					sawInitResponse = true;
				}
			}
			expect(sawInitResponse).toBe(true);
		} finally {
			if (child.exitCode === null && !child.killed) {
				child.kill();
			}
		}
	}, 30_000);
});
