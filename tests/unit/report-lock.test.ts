import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { lockOwner, tryAcquireLock } from "../engine/_reports.ts";

// The lock around a report that several test files share (tests/engine/_reports.ts). No engine here.
let dir: string;
let lock: string;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "poe2gc-lock-"));
	lock = join(dir, "F6-pinnacle-boss.lock");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function deadPid(): number {
	const { pid, status } = spawnSync(process.execPath, ["-e", ""]);
	expect(status).toBe(0);
	return pid;
}

function setAge(seconds: number): void {
	const then = Date.now() / 1000 - seconds;
	utimesSync(lock, then, then);
}

describe("lock of a shared test report", () => {
	test("[R-17] the lock holds the PID of the process that measures", () => {
		expect(tryAcquireLock(lock)).toBe(true);
		expect(readFileSync(lock, "utf8")).toBe(String(process.pid));
		expect(lockOwner(lock)).toBe(process.pid);
	});

	test("[R-17] a lock whose process is gone is dropped at once", () => {
		writeFileSync(lock, String(deadPid()));
		expect(tryAcquireLock(lock)).toBe(false);
		expect(existsSync(lock)).toBe(false);
		expect(tryAcquireLock(lock)).toBe(true);
	});

	test("[R-17] a lock whose process runs stays until the 300 s limit, which also covers a reused PID", () => {
		writeFileSync(lock, String(process.pid));
		setAge(290);
		expect(tryAcquireLock(lock)).toBe(false);
		expect(existsSync(lock)).toBe(true);
		setAge(310);
		expect(tryAcquireLock(lock)).toBe(false);
		expect(existsSync(lock)).toBe(false);
	});

	// Empty: the lock of an older checkout, or one read between its creation and its write.
	// 0 and negative numbers mean a group of processes to process.kill, never one process.
	test.each(["", "not a pid", "0", "-1", "12.5", "9".repeat(30)])(
		"[R-17] a lock that names no process (%j) stays until the 300 s limit",
		(text) => {
			writeFileSync(lock, text);
			expect(lockOwner(lock)).toBeUndefined();
			expect(tryAcquireLock(lock)).toBe(false);
			expect(existsSync(lock)).toBe(true);
			setAge(310);
			expect(tryAcquireLock(lock)).toBe(false);
			expect(existsSync(lock)).toBe(false);
		},
	);

	test("[R-17] a lock that is not there has no owner", () => {
		expect(lockOwner(lock)).toBeUndefined();
	});
});
