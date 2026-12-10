import {
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
	MAX_REMEMBERED_BUILDS,
	MAX_STDOUT_LINES,
} from "../../src/engine/host.ts";
import {
	isPobbinLink,
	MAX_URL_CHARS,
	resolveBuildInput,
} from "../../src/input/resolve.ts";
import {
	ensurePrivateDir,
	writeFileFresh,
} from "../../src/util/private-dir.ts";

const scratch: string[] = [];
const fresh = () => {
	const d = mkdtempSync(join(tmpdir(), "poe2gc-hard-"));
	scratch.push(d);
	return d;
};
afterEach(() => {
	vi.restoreAllMocks();
	for (const d of scratch.splice(0))
		rmSync(d, { recursive: true, force: true });
});

describe("[R-12] private report dir", () => {
	test("[R-12] creates a real directory and accepts it again", async () => {
		const dir = join(fresh(), "poe2gc");
		await ensurePrivateDir(dir);
		await ensurePrivateDir(dir);
		expect(statSync(dir).isDirectory()).toBe(true);
		if (process.platform !== "win32") {
			expect(statSync(dir).mode & 0o777).toBe(0o700);
		}
	});

	test("[R-12] refuses a symlinked directory", async () => {
		const base = fresh();
		const target = join(base, "target");
		await ensurePrivateDir(target);
		const link = join(base, "link");
		try {
			symlinkSync(target, link, "junction");
		} catch {
			return; // no symlink privilege on this machine
		}
		await expect(ensurePrivateDir(link)).rejects.toThrow(
			/not a real directory/,
		);
	});

	test("[R-12] writeFileFresh replaces a link instead of following it", async () => {
		const base = fresh();
		const victim = join(base, "victim.txt");
		await writeFileFresh(victim, "keep");
		const out = join(base, "out.txt");
		try {
			symlinkSync(victim, out, "file");
		} catch {
			return;
		}
		await writeFileFresh(out, "new");
		expect(readFileSync(victim, "utf8")).toBe("keep");
		expect(readFileSync(out, "utf8")).toBe("new");
	});

	test("[R-12] writeFileFresh overwrites a regular file", async () => {
		const f = join(fresh(), "a.txt");
		await writeFileFresh(f, "one");
		await writeFileFresh(f, "two");
		expect(readFileSync(f, "utf8")).toBe("two");
	});
});

describe("[R-12] engine host bounds", () => {
	test("[R-12] stdout line and build memory caps are finite", () => {
		expect(MAX_STDOUT_LINES).toBeGreaterThan(0);
		expect(MAX_STDOUT_LINES).toBeLessThanOrEqual(1000);
		expect(MAX_REMEMBERED_BUILDS).toBeGreaterThanOrEqual(2);
	});
});

describe("[R-25] pobb.in input limits", () => {
	test("[R-25] an over-long URL is refused without any request", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		const url = `https://pobb.in/${"a".repeat(MAX_URL_CHARS)}`;
		await expect(resolveBuildInput(url)).rejects.toThrow(/pobb\.in/);
		expect(isPobbinLink(url)).toBe(false);
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	test("[R-25] a normal link still reaches fetch with an abort signal", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response("code", { status: 200 }));
		await expect(resolveBuildInput("https://pobb.in/abc123")).resolves.toBe(
			"code",
		);
		const init = fetchSpy.mock.calls[0]?.[1] as RequestInit;
		expect(init.signal).toBeInstanceOf(AbortSignal);
	});
});
