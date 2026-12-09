import { spawnSync } from "node:child_process";
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

type RpcReply = {
	jsonrpc: string;
	id: number;
	result?: Record<string, unknown>;
	error?: { code: number; message: string };
};

/**
 * Lightweight isolated PoB2 tree in a temp dir: junctions/symlinks to the heavy read-only
 * subdirs (runtime/pob2 is ~446 MB) plus private copies of top-level files, an empty
 * src/Builds/, and a sentinel src/Settings.xml. Returns the temp root and a cleanup fn
 * that unlinks junctions before removing the dir so the shared runtime is never touched.
 */
function makeTempPob2(realPob2: string): {
	root: string;
	src: string;
	settingsPath: string;
	tempBuildPath: string;
	cleanup: () => void;
} {
	const root = mkdtempSync(join(tmpdir(), "poe2gc-pob2-"));
	const src = join(root, "src");
	const builds = join(src, "Builds");
	mkdirSync(builds, { recursive: true });

	const linkType = process.platform === "win32" ? "junction" : "dir";
	const links: string[] = [];
	const linkDir = (target: string, dest: string) => {
		symlinkSync(target, dest, linkType);
		links.push(dest);
	};

	const manifest = join(realPob2, "manifest.xml");
	if (existsSync(manifest)) copyFileSync(manifest, join(root, "manifest.xml"));
	linkDir(join(realPob2, "runtime"), join(root, "runtime"));

	const realSrc = join(realPob2, "src");
	for (const entry of readdirSync(realSrc, { withFileTypes: true })) {
		if (entry.name === "Builds" || entry.name === "Settings.xml") continue;
		const from = join(realSrc, entry.name);
		const to = join(src, entry.name);
		if (entry.isDirectory()) {
			linkDir(from, to);
		} else if (entry.isFile()) {
			copyFileSync(from, to);
		}
	}

	const tempBuildPath = join(builds, "~~temp~~.xml");
	const settingsPath = join(src, "Settings.xml");
	const sentinelSettings = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		"<PathOfBuilding2>",
		'\t<Mode mode="BUILD">',
		`\t\t<Arg string="${tempBuildPath.replaceAll("\\", "/")}"/>`,
		'\t\t<Arg string="~~temp~~"/>',
		"\t</Mode>",
		"\t<SharedItems>",
		"\t\t<Item>Rarity: NORMAL\nIron Ring\n</Item>",
		"\t</SharedItems>",
		'\t<Misc disableDevAutoSave="false" thousandsSeparator="!"/>',
		"</PathOfBuilding2>",
		"",
	].join("\n");
	writeFileSync(settingsPath, sentinelSettings, "utf8");

	return {
		root,
		src,
		settingsPath,
		tempBuildPath,
		cleanup: () => {
			for (const l of links) {
				try {
					unlinkSync(l);
				} catch {
					// already removed
				}
			}
			rmSync(root, { recursive: true, force: true });
		},
	};
}

describe("engine host isolation (R-04a)", () => {
	test("[R-04a] host does not read/modify Settings.xml or create Builds/~~temp~~.xml", () => {
		const p = runtimePaths();
		const tmp = makeTempPob2(p.pob2);
		try {
			const beforeStat = statSync(tmp.settingsPath);
			const beforeContent = readFileSync(tmp.settingsPath, "utf8");
			const guideXml = xmlOf("F1/guide.txt");
			const userXml = xmlOf("F1/user.txt");

			const requests = [
				{
					jsonrpc: "2.0",
					id: 1,
					method: "load",
					params: { name: "guide", xml: guideXml },
				},
				{
					jsonrpc: "2.0",
					id: 2,
					method: "calc",
					params: { keys: ["Life", "TotalEHP"] },
				},
				{
					jsonrpc: "2.0",
					id: 3,
					method: "display",
					params: { keys: ["Life"] },
				},
				{
					jsonrpc: "2.0",
					id: 4,
					method: "load",
					params: { name: "user", xml: userXml },
				},
				{
					jsonrpc: "2.0",
					id: 5,
					method: "calc",
					params: { keys: ["Life", "TotalEHP"] },
				},
				{ jsonrpc: "2.0", id: 6, method: "shutdown" },
			];

			const r = spawnSync(p.luajit, [p.bridge, tmp.root, p.bin], {
				cwd: tmp.src,
				input: `${requests.map((q) => JSON.stringify(q)).join("\n")}\n`,
				encoding: "utf8",
				timeout: 120_000,
			});

			expect(r.status).toBe(0);
			const replies = r.stdout
				.split("\n")
				.filter(Boolean)
				.map((line) => JSON.parse(line) as RpcReply);
			expect(replies).toHaveLength(requests.length);
			for (const reply of replies) {
				expect(reply.error).toBeUndefined();
			}

			const calc1 = replies[1]?.result?.output as Record<string, number>;
			expect(calc1.Life).toBeGreaterThan(0);
			expect(calc1.TotalEHP).toBeGreaterThan(0);

			// Sentinel Settings.xml set thousandsSeparator="!"; default is ",".
			expect(replies[2]?.result?.thousandsSeparator).toBe(",");

			const calc2 = replies[4]?.result?.output as Record<string, number>;
			expect(calc2.Life).toBeGreaterThan(0);
			expect(calc2.TotalEHP).toBeGreaterThan(0);

			// Neither Builds/~~temp~~.xml nor Settings.xml may be written.
			expect(existsSync(tmp.tempBuildPath)).toBe(false);
			expect(readFileSync(tmp.settingsPath, "utf8")).toBe(beforeContent);
			expect(statSync(tmp.settingsPath).mtimeMs).toBe(beforeStat.mtimeMs);
		} finally {
			tmp.cleanup();
		}
	}, 120_000);

	test("[R-04a] headless.start stubs LoadSharedItems and SaveSettings against Settings.xml", () => {
		const p = runtimePaths();
		const tmp = makeTempPob2(p.pob2);
		try {
			const beforeStat = statSync(tmp.settingsPath);
			const beforeContent = readFileSync(tmp.settingsPath, "utf8");
			const headlessPath = join(dirname(p.bridge), "vendor", "headless.lua");
			const probeScriptPath = join(tmp.root, "probe-settings-hooks.lua");
			writeFileSync(
				probeScriptPath,
				[
					"local headlessPath, pobRoot, runtimeDir = arg[1], arg[2], arg[3]",
					'package.path = "./?.lua;" .. pobRoot .. "/runtime/lua/?.lua;" .. pobRoot .. "/runtime/lua/?/init.lua;" .. package.path',
					`package.cpath = runtimeDir .. "/?.${process.platform === "win32" ? "dll" : "so"};" .. pobRoot .. "/runtime/?.${process.platform === "win32" ? "dll" : "so"};" .. package.cpath`,
					"local headless = dofile(headlessPath)",
					"headless.loadApi()",
					"function ConPrintf() end",
					'function GetScriptPath() return "." end',
					"function GetRuntimePath() return runtimeDir end",
					'function GetWorkDir() return "." end',
					"headless.installCallbacks()",
					"local err = headless.start()",
					'assert(not err, "headless.start failed: " .. tostring(err))',
					"local mainObj = assert(__mainObject__.main, 'missing main')",
					'assert(mainObj.thousandsSeparator == ",", "LoadSettings not stubbed: " .. tostring(mainObj.thousandsSeparator))',
					'assert(#mainObj.sharedItemList == 0, "LoadSharedItems not stubbed during init: " .. tostring(#mainObj.sharedItemList))',
					"mainObj:LoadSharedItems()",
					'assert(#mainObj.sharedItemList == 0, "LoadSharedItems not stubbed on call: " .. tostring(#mainObj.sharedItemList))',
					'runCallback("OnExit")',
					"mainObj:SaveSettings()",
					'io.stdout:write("OK\\n")',
					"os.exit(0)",
				].join("\n"),
				"utf8",
			);

			const r = spawnSync(
				p.luajit,
				[probeScriptPath, headlessPath, tmp.root, p.bin],
				{
					cwd: tmp.src,
					encoding: "utf8",
					timeout: 120_000,
				},
			);

			expect(r.status, r.stderr).toBe(0);
			expect(r.stdout.trim()).toBe("OK");
			expect(existsSync(tmp.tempBuildPath)).toBe(false);
			expect(readFileSync(tmp.settingsPath, "utf8")).toBe(beforeContent);
			expect(statSync(tmp.settingsPath).mtimeMs).toBe(beforeStat.mtimeMs);
		} finally {
			tmp.cleanup();
		}
	}, 120_000);

	test("[R-04a] 4 concurrent hosts load and calc without racing", async () => {
		const guideXml = xmlOf("F1/guide.txt");
		const userXml = xmlOf("F1/user.txt");
		const hosts = Array.from({ length: 4 }, () => new EngineHost());
		try {
			const results = await Promise.all(
				hosts.map(async (host, idx) => {
					await host.call("load", { name: `g${idx}`, xml: guideXml });
					const first = await host.call<{ output: Record<string, number> }>(
						"calc",
						{ keys: ["Life", "TotalEHP"] },
					);
					await host.call("load", { name: `u${idx}`, xml: userXml });
					const second = await host.call<{ output: Record<string, number> }>(
						"calc",
						{ keys: ["Life", "TotalEHP"] },
					);
					return { first: first.output, second: second.output };
				}),
			);
			for (const res of results) {
				expect(res.first.Life).toBeGreaterThan(0);
				expect(res.first.TotalEHP).toBeGreaterThan(0);
				expect(res.second.Life).toBeGreaterThan(0);
				expect(res.second.TotalEHP).toBeGreaterThan(0);
				expect(res.first).toEqual(results[0]?.first);
				expect(res.second).toEqual(results[0]?.second);
			}
		} finally {
			await Promise.all(hosts.map((h) => h.shutdown()));
		}
	}, 180_000);
});
