#!/usr/bin/env node
// Gate for protected paths (protected-paths.txt). Exit 1 = a protected path was touched where it may not be.
// Modes:
//   --staged                 pre-commit: staged files; allowed only on protected/* branches (or the root commit).
//   --worktree <dir> [--base <ref>]
//                            before applying an agy worktree: any change vs merge-base(<ref>, HEAD) is rejected.
//                            Always run the MAIN checkout's copy of this script, never the worktree's.
//   --ci                     GitHub Actions. PR: protected changes only from protected/* heads.
//                            Branch push: every first-parent commit of HEAD that touches a protected path
//                            must be the merge commit of a protected/* PR. The root (bootstrap) commit is exempt.
//                            The whole first-parent history is checked, so github.event.before is not used.
//                            Commits listed in audited-commits.txt (full SHA) are skipped.
// --no-renames: with rename detection a moved protected file lists only its new path.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const listFile = join(here, "..", "protected-paths.txt");
const patterns = readFileSync(listFile, "utf8")
	.split(/\r?\n/)
	.map((l) => l.trim())
	.filter((l) => l && !l.startsWith("#"));
// Full SHAs the maintainer audited (audited-commits.txt, itself protected). Only --ci reads it.
const auditedFile = join(here, "..", "audited-commits.txt");
const audited = new Set(
	existsSync(auditedFile)
		? readFileSync(auditedFile, "utf8")
				.split(/\r?\n/)
				.map((l) => l.trim().split(/\s+/)[0])
				.filter((s) => /^[0-9a-f]{40}$/.test(s))
		: [],
);

export function isProtected(path) {
	const p = path.replaceAll("\\", "/");
	return patterns.some((pat) =>
		pat.endsWith("/**") ? p.startsWith(pat.slice(0, -2)) : p === pat,
	);
}

function git(args, cwd) {
	return execFileSync("git", args, {
		cwd,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	}).trim();
}
const lines = (s) => s.split(/\r?\n/).filter(Boolean);
// Fallback repo owner when GITHUB_REPOSITORY is unset (e.g. local --ci runs).
const DEFAULT_REPO_OWNER = "lurio84";

function escapeRegExp(s) {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function protectedMergePattern(repo = process.env.GITHUB_REPOSITORY) {
	const owner = repo?.split("/")[0]?.trim() || DEFAULT_REPO_OWNER;
	return new RegExp(
		`^Merge pull request #\\d+ from ${escapeRegExp(owner)}/protected/`,
	);
}

function isSameRepoPr(eventPath = process.env.GITHUB_EVENT_PATH) {
	if (!eventPath) return false;
	try {
		const payload = JSON.parse(readFileSync(eventPath, "utf8"));
		const headRepo = payload?.pull_request?.head?.repo?.full_name;
		const baseRepo = payload?.pull_request?.base?.repo?.full_name;
		return (
			typeof headRepo === "string" &&
			typeof baseRepo === "string" &&
			headRepo.length > 0 &&
			headRepo.toLowerCase() === baseRepo.toLowerCase()
		);
	} catch {
		return false;
	}
}

function report(touched, context) {
	if (touched.length === 0) {
		console.log(`check-protected: OK (${context})`);
		return 0;
	}
	console.error(`check-protected: FAIL (${context}). Protected paths touched:`);
	for (const t of touched) console.error(`  ${t}`);
	console.error(
		"Protected edits go only through a protected/* branch and a PR that the maintainer merges.",
	);
	return 1;
}

function staged() {
	let hasHead = true;
	try {
		git(["rev-parse", "--verify", "HEAD"]);
	} catch {
		hasHead = false;
	}
	if (!hasHead) return report([], "root commit, bootstrap exemption");
	const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
	if (branch.startsWith("protected/")) return report([], `branch ${branch}`);
	const files = lines(git(["diff", "--cached", "--name-only", "--no-renames"]));
	return report(files.filter(isProtected), `staged on ${branch}`);
}

function worktree(dir, base) {
	const mb = git(["merge-base", base, "HEAD"], dir);
	const files = new Set([
		...lines(git(["diff", "--name-only", "--no-renames", mb], dir)),
		...lines(git(["ls-files", "--others", "--exclude-standard"], dir)),
	]);
	return report([...files].filter(isProtected), `worktree ${dir} vs ${base}`);
}

function ciPullRequest() {
	const head = process.env.GITHUB_HEAD_REF ?? "";
	const base = `origin/${process.env.GITHUB_BASE_REF}`;
	const sameRepo = isSameRepoPr();
	if (sameRepo && head.startsWith("protected/"))
		return report([], `PR from ${head}`);
	const mb = git(["merge-base", base, "HEAD"]);
	return report(
		lines(git(["diff", "--name-only", "--no-renames", mb, "HEAD"])).filter(
			isProtected,
		),
		`PR from ${head}${sameRepo ? "" : " (fork)"}`,
	);
}

function ci() {
	if (process.env.GITHUB_EVENT_NAME === "pull_request") return ciPullRequest();
	// Only push and pull_request are understood; anything else (e.g. pull_request_target) fails closed.
	if (process.env.GITHUB_EVENT_NAME !== "push") {
		console.error(
			`check-protected: unsupported event ${process.env.GITHUB_EVENT_NAME}`,
		);
		process.exit(1);
	}
	const ref =
		process.env.GITHUB_REF_NAME ?? git(["rev-parse", "--abbrev-ref", "HEAD"]);
	if (ref.startsWith("protected/")) return report([], `push to ${ref}`);
	const protectedMerge = protectedMergePattern();
	const bad = [];
	for (const sha of lines(git(["rev-list", "--first-parent", "HEAD"]))) {
		const parents = git(["rev-list", "--parents", "-n", "1", sha])
			.split(" ")
			.slice(1);
		// Root = bootstrap commit, exempt; audited = listed in audited-commits.txt by the maintainer.
		if (parents.length === 0 || audited.has(sha)) continue;
		const touched = lines(
			git(["diff", "--name-only", "--no-renames", parents[0], sha]),
		).filter(isProtected);
		if (touched.length === 0) continue;
		const subject = git(["log", "-1", "--format=%s", sha]);
		if (parents.length >= 2 && protectedMerge.test(subject)) continue;
		bad.push(
			...touched.map((t) => `${t} (commit ${sha.slice(0, 7)}: ${subject})`),
		);
	}
	return report(bad, `push to ${ref}, first-parent history`);
}

const [mode, ...rest] = process.argv.slice(2);
const opt = (name, def) => {
	const i = rest.indexOf(name);
	return i >= 0 ? rest[i + 1] : def;
};
let code;
if (mode === "--staged") code = staged();
else if (mode === "--worktree") code = worktree(rest[0], opt("--base", "main"));
else if (mode === "--ci") code = ci();
else {
	console.error(
		"usage: check-protected.mjs --staged | --worktree <dir> [--base <ref>] | --ci",
	);
	code = 2;
}
process.exit(code);
