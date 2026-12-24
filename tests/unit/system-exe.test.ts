import type { execFile } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, resolve, win32 } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { tasklistWorkingSet } from "../../src/engine/host.ts";
import { windowsProgram } from "../../src/util/system-exe.ts";

const TASKLIST = "System32\\tasklist.exe";
const has =
	(...files: string[]) =>
	(path: string) =>
		files.includes(path);

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
	vi.resetModules();
});

describe("[R-04b] operating system programs", () => {
	test("[R-04b] a Windows program is its full path under SystemRoot", () => {
		expect(
			windowsProgram(
				TASKLIST,
				{ SystemRoot: "D:\\WINNT", windir: "E:\\Other" },
				has("D:\\WINNT\\System32\\tasklist.exe"),
			),
		).toBe("D:\\WINNT\\System32\\tasklist.exe");
	});

	test.each([
		["missing", undefined],
		["empty", ""],
		["relative", "Windows"],
		["current folder", "."],
		["drive-relative", "C:Windows"],
		["root-relative", "\\Windows"],
		["network", "\\\\server\\share\\Windows"],
		["without the program", "Z:\\Nowhere"],
	])(
		"[R-04b] a %s SystemRoot falls back to windir, then C:\\Windows",
		(_label, SystemRoot) => {
			const file = "C:\\Windows\\System32\\tasklist.exe";
			const anyRelative = (p: string) => p === file || !win32.isAbsolute(p);
			expect(windowsProgram(TASKLIST, { SystemRoot }, anyRelative)).toBe(file);
			expect(
				windowsProgram(
					TASKLIST,
					{ SystemRoot, windir: "D:\\Win" },
					has(file, "D:\\Win\\System32\\tasklist.exe"),
				),
			).toBe("D:\\Win\\System32\\tasklist.exe");
		},
	);

	test("[R-04b] a program that is not in the Windows folder is undefined, never a bare name", () => {
		expect(
			windowsProgram(TASKLIST, { SystemRoot: "C:\\Windows" }, () => false),
		).toBeUndefined();
	});

	test.skipIf(process.platform !== "win32")(
		"[R-04b] the memory probe runs Windows' own tasklist by its full path, in its own folder",
		async () => {
			const calls: { file: string; cwd: unknown }[] = [];
			const exec = ((
				file: string,
				_args: string[],
				opts: { cwd?: unknown },
				cb: (e: null, out: string) => void,
			) => {
				calls.push({ file, cwd: opts.cwd });
				cb(null, '"x.exe","1","Console","1","2,048 K"\r\n');
			}) as unknown as typeof execFile;
			await expect(tasklistWorkingSet(1, { exec })).resolves.toBe(2048 * 1024);
			const system32 = join(process.env.SystemRoot ?? "", "System32");
			expect(calls).toEqual([
				{ file: join(system32, "tasklist.exe"), cwd: system32 },
			]);
		},
	);

	test("[R-04b] no source file starts a program by a bare name", () => {
		const walk = (dir: string): string[] =>
			readdirSync(dir).flatMap((n) => {
				const p = join(dir, n);
				if (statSync(p).isDirectory()) return walk(p);
				return p.endsWith(".ts") ? [p] : [];
			});
		const bare = /\b(?:spawn|exec|execFile)(?:Sync)?\(\s*["'`][^"'`\\/]*["'`]/;
		expect(
			walk("src").filter((p) => bare.test(readFileSync(p, "utf8"))),
		).toEqual([]);
	});
});

describe("[R-04b] engine files", () => {
	const load = async () =>
		(await import("../../src/engine/paths.ts")).runtimePaths();

	test("[R-04b] an empty POE2GC_RUNTIME counts as unset", async () => {
		vi.stubEnv("POE2GC_RUNTIME", undefined);
		const unset = await load();
		vi.stubEnv("POE2GC_RUNTIME", "");
		expect(await load()).toEqual(unset);
	});

	test("[R-04b] every engine path is absolute", async () => {
		vi.stubEnv("POE2GC_RUNTIME", "some/runtime");
		for (const path of Object.values(await load()))
			expect(isAbsolute(path), path).toBe(true);
	});

	const inBundle = async (value: string | undefined) => {
		vi.stubEnv("POE2GC_RUNTIME", value);
		vi.stubGlobal("__POE2GC_VERSION__", "0.0.0");
		vi.resetModules();
		return load();
	};

	test.each([
		"runtime",
		".",
		"./runtime",
		"../other",
		// Windows: relative to the current folder of a drive, or to the current drive.
		...(process.platform === "win32" ? ["C:runtime", "\\runtime", "/x"] : []),
	])("[R-04b] a release bundle ignores POE2GC_RUNTIME=%s", async (value) => {
		expect(await inBundle(value)).toEqual(await inBundle(undefined));
	});

	test.each(
		process.platform === "win32"
			? ["D:\\pob\\runtime", "D:/pob/runtime", "\\\\nas\\pob\\runtime"]
			: ["/opt/pob/runtime"],
	)("[R-04b] a release bundle takes the full path %s", async (value) => {
		expect((await inBundle(value)).runtime).toBe(resolve(value));
	});

	test("[R-04b] a release bundle has no engine path outside its own package", async () => {
		vi.stubEnv("POE2GC_RUNTIME", undefined);
		vi.stubGlobal("__POE2GC_VERSION__", "0.0.0");
		vi.resetModules();
		const { runtime, ...rest } = await load();
		// The module sits in src/engine/ here and in dist/ in a bundle: one level up either way.
		expect(runtime).toBe(join(process.cwd(), "src", "runtime"));
		for (const path of Object.values(rest))
			expect(path.startsWith(runtime), path).toBe(true);
	});
});
