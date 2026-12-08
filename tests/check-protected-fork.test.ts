import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, test } from "vitest";

const SCRIPT = resolve("scripts/check-protected.mjs");
const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	tempDirs.push(dir);
	return dir;
}

function git(cwd: string, args: string[]): void {
	execFileSync(
		"git",
		[
			"-c",
			"user.name=Test",
			"-c",
			"user.email=test@example.com",
			"-c",
			"commit.gpgsign=false",
			...args,
		],
		{ cwd, stdio: "pipe" },
	);
}

function runCheck(
	cwd: string,
	envOverrides: Record<string, string | undefined>,
) {
	const env: NodeJS.ProcessEnv = {};
	for (const [k, v] of Object.entries(process.env)) {
		if (!k.startsWith("GITHUB_")) env[k] = v;
	}
	for (const [k, v] of Object.entries(envOverrides)) {
		if (v !== undefined) env[k] = v;
	}
	return spawnSync(process.execPath, [SCRIPT, "--ci"], {
		cwd,
		env,
		encoding: "utf8",
	});
}

function createPrRepo(branch: string): string {
	const dir = makeTempDir("poe2gc-pr-");
	git(dir, ["init", "-b", "main"]);
	writeFileSync(join(dir, "pins.json"), '{"v":1}\n');
	git(dir, ["add", "pins.json"]);
	git(dir, ["commit", "-m", "bootstrap"]);
	git(dir, ["update-ref", "refs/remotes/origin/main", "HEAD"]);
	git(dir, ["checkout", "-b", branch]);
	writeFileSync(join(dir, "pins.json"), '{"v":2}\n');
	git(dir, ["add", "pins.json"]);
	git(dir, ["commit", "-m", "edit protected file"]);
	return dir;
}

function createPushMergeRepo(mergeSubject: string): string {
	const dir = makeTempDir("poe2gc-push-");
	git(dir, ["init", "-b", "main"]);
	writeFileSync(join(dir, "pins.json"), '{"v":1}\n');
	git(dir, ["add", "pins.json"]);
	git(dir, ["commit", "-m", "bootstrap"]);
	git(dir, ["checkout", "-b", "feature"]);
	writeFileSync(join(dir, "pins.json"), '{"v":2}\n');
	git(dir, ["add", "pins.json"]);
	git(dir, ["commit", "-m", "edit protected file"]);
	git(dir, ["checkout", "main"]);
	git(dir, ["merge", "--no-ff", "feature", "-m", mergeSubject]);
	return dir;
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir) rmSync(dir, { recursive: true, force: true });
	}
});

describe("check-protected --ci fork and owner checks", () => {
	test("rejects a fork PR with head protected/x touching a protected path", () => {
		const repo = createPrRepo("protected/x");
		const eventPath = join(repo, "event.json");
		writeFileSync(
			eventPath,
			JSON.stringify({
				pull_request: {
					head: { repo: { full_name: "evil/poe2-guide-check" } },
					base: { repo: { full_name: "lurio84/poe2-guide-check" } },
				},
			}),
		);

		const res = runCheck(repo, {
			GITHUB_EVENT_NAME: "pull_request",
			GITHUB_HEAD_REF: "protected/x",
			GITHUB_BASE_REF: "main",
			GITHUB_EVENT_PATH: eventPath,
		});

		expect(res.status).toBe(1);
		expect(res.stderr).toContain("pins.json");
		expect(res.stderr).toContain("(fork)");
	});

	test("treats missing or incomplete GITHUB_EVENT_PATH as a fork PR", () => {
		const repo = createPrRepo("protected/x");

		const missingRes = runCheck(repo, {
			GITHUB_EVENT_NAME: "pull_request",
			GITHUB_HEAD_REF: "protected/x",
			GITHUB_BASE_REF: "main",
		});
		expect(missingRes.status).toBe(1);
		expect(missingRes.stderr).toContain("pins.json");

		const nullHeadRepoPath = join(repo, "null-head.json");
		writeFileSync(
			nullHeadRepoPath,
			JSON.stringify({
				pull_request: {
					head: { repo: null },
					base: { repo: { full_name: "lurio84/poe2-guide-check" } },
				},
			}),
		);
		const nullHeadRes = runCheck(repo, {
			GITHUB_EVENT_NAME: "pull_request",
			GITHUB_HEAD_REF: "protected/x",
			GITHUB_BASE_REF: "main",
			GITHUB_EVENT_PATH: nullHeadRepoPath,
		});
		expect(nullHeadRes.status).toBe(1);
		expect(nullHeadRes.stderr).toContain("pins.json");
	});

	test("allows a same-repo PR with head protected/x touching a protected path", () => {
		const repo = createPrRepo("protected/x");
		const eventPath = join(repo, "event.json");
		writeFileSync(
			eventPath,
			JSON.stringify({
				pull_request: {
					head: { repo: { full_name: "lurio84/poe2-guide-check" } },
					base: { repo: { full_name: "lurio84/poe2-guide-check" } },
				},
			}),
		);

		const res = runCheck(repo, {
			GITHUB_EVENT_NAME: "pull_request",
			GITHUB_HEAD_REF: "protected/x",
			GITHUB_BASE_REF: "main",
			GITHUB_EVENT_PATH: eventPath,
		});

		expect(res.status).toBe(0);
		expect(res.stdout).toContain("OK (PR from protected/x)");
	});

	test("rejects push merge commit from another owner (evil/protected/x)", () => {
		const repo = createPushMergeRepo(
			"Merge pull request #42 from evil/protected/x",
		);

		const withEnv = runCheck(repo, {
			GITHUB_EVENT_NAME: "push",
			GITHUB_REF_NAME: "main",
			GITHUB_REPOSITORY: "lurio84/poe2-guide-check",
		});
		expect(withEnv.status).toBe(1);
		expect(withEnv.stderr).toContain("pins.json");

		const withFallback = runCheck(repo, {
			GITHUB_EVENT_NAME: "push",
			GITHUB_REF_NAME: "main",
		});
		expect(withFallback.status).toBe(1);
		expect(withFallback.stderr).toContain("pins.json");
	});

	test("fails closed on events other than push/pull_request (pull_request_target)", () => {
		const repo = createPushMergeRepo(
			"Merge pull request #42 from lurio84/protected/x",
		);
		const res = runCheck(repo, {
			GITHUB_EVENT_NAME: "pull_request_target",
			GITHUB_REF_NAME: "protected/x",
			GITHUB_REPOSITORY: "lurio84/poe2-guide-check",
		});
		expect(res.status).toBe(1);
		expect(res.stderr).toContain("unsupported event");
	});

	test("accepts push merge commit from repo owner (lurio84/protected/x)", () => {
		const repo = createPushMergeRepo(
			"Merge pull request #42 from lurio84/protected/x",
		);

		const withEnv = runCheck(repo, {
			GITHUB_EVENT_NAME: "push",
			GITHUB_REF_NAME: "main",
			GITHUB_REPOSITORY: "lurio84/poe2-guide-check",
		});
		expect(withEnv.status).toBe(0);
		expect(withEnv.stdout).toContain("OK");

		const withFallback = runCheck(repo, {
			GITHUB_EVENT_NAME: "push",
			GITHUB_REF_NAME: "main",
		});
		expect(withFallback.status).toBe(0);
		expect(withFallback.stdout).toContain("OK");
	});

	test("escapes regex metacharacters in owner derived from GITHUB_REPOSITORY", () => {
		const badRepo = createPushMergeRepo(
			"Merge pull request #7 from myXorg/protected/x",
		);
		const badRes = runCheck(badRepo, {
			GITHUB_EVENT_NAME: "push",
			GITHUB_REF_NAME: "main",
			GITHUB_REPOSITORY: "my.org/poe2-guide-check",
		});
		expect(badRes.status).toBe(1);

		const goodRepo = createPushMergeRepo(
			"Merge pull request #7 from my.org/protected/x",
		);
		const goodRes = runCheck(goodRepo, {
			GITHUB_EVENT_NAME: "push",
			GITHUB_REF_NAME: "main",
			GITHUB_REPOSITORY: "my.org/poe2-guide-check",
		});
		expect(goodRes.status).toBe(0);
	});
});
