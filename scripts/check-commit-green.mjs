#!/usr/bin/env node
// Release gate (job `green` in release.yml). Exit 0 only when `engine` and `ci` have both passed for this exact
// commit, on a push to main. A release then does not run the suite again. Everything else is a failure:
//   - the commit is not on main, or a finished run is not a success: fails at once;
//   - no run yet, a run still going, or a GitHub API error: asks again until --wait-minutes is over, then fails.
// Runs are found by workflow file, event and branch: `ci` also runs on the tag push itself, and a pull request run
// tests the merge result, not the commit.
// Usage: node scripts/check-commit-green.mjs [--commit <ref>] [--wait-minutes <n>]   (needs git and a logged-in gh)
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";

export const WORKFLOWS = ["engine.yml", "ci.yml"];
const POLL_MS = 30_000;
const FULL_SHA = /^[0-9a-f]{40}$/;

/**
 * Verdict for one workflow from the runs GitHub lists for it. Pure. The filters of the query are checked again here,
 * so a run of another commit, branch, event or workflow never counts. The newest run decides.
 * @returns {{ verdict: "pass" | "wait" | "fail", reason: string }}
 */
export function judgeRuns(runs, { commit, workflow }) {
	if (!FULL_SHA.test(commit))
		return { verdict: "fail", reason: `"${commit}" is not a full commit SHA` };
	const own = runs.filter(
		(r) =>
			r.head_sha === commit &&
			r.event === "push" &&
			r.head_branch === "main" &&
			r.path === `.github/workflows/${workflow}`,
	);
	if (own.length === 0)
		return { verdict: "wait", reason: "no push run on main for this commit" };
	if (!own.every((r) => Number.isInteger(r.run_number)))
		return { verdict: "fail", reason: "a run has no run_number" };
	const run = own.reduce((a, b) => (b.run_number > a.run_number ? b : a));
	const label = `run ${run.id}, attempt ${run.run_attempt}`;
	if (run.status !== "completed")
		return { verdict: "wait", reason: `${label}: ${run.status}` };
	return {
		verdict: run.conclusion === "success" ? "pass" : "fail",
		reason: `${label}: ${run.conclusion}`,
	};
}

function queryRuns(workflow, commit) {
	const repo = process.env.GITHUB_REPOSITORY || "lurio84/poe2-guide-check";
	const out = execFileSync(
		"gh",
		[
			"api",
			`repos/${repo}/actions/workflows/${workflow}/runs?head_sha=${commit}&event=push&branch=main&per_page=100`,
		],
		{
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 60_000,
			maxBuffer: 64 * 1024 * 1024,
		},
	);
	const runs = JSON.parse(out)?.workflow_runs;
	if (!Array.isArray(runs)) throw new Error("the answer has no workflow_runs");
	return runs;
}

async function judgeWorkflow(workflow, commit, query) {
	try {
		return judgeRuns(await query(workflow, commit), { commit, workflow });
	} catch (err) {
		const why = String(err?.stderr || err?.message || err).trim();
		return { verdict: "wait", reason: `GitHub API error: ${why}` };
	}
}

/** Returns only when every workflow passes in the same round; throws in every other case. */
export async function waitForGreen({
	commit,
	waitMs,
	query = queryRuns,
	now = Date.now,
	sleep = delay,
	log = console.log,
}) {
	const deadline = now() + waitMs;
	for (;;) {
		const results = [];
		for (const workflow of WORKFLOWS) {
			const result = await judgeWorkflow(workflow, commit, query);
			log(`${workflow}: ${result.verdict} (${result.reason})`);
			results.push({ workflow, ...result });
		}
		if (results.every((r) => r.verdict === "pass")) return;
		const open = results
			.filter((r) => r.verdict !== "pass")
			.map((r) => `${r.workflow}: ${r.reason}`)
			.join("; ");
		if (results.some((r) => r.verdict === "fail"))
			throw new Error(`${commit} is not green. ${open}`);
		const left = deadline - now();
		// Written so that a NaN also ends the wait.
		if (!(left > 0))
			throw new Error(`${commit} is not green and the wait is over. ${open}`);
		await sleep(Math.min(POLL_MS, left));
	}
}

function git(...args) {
	return execFileSync("git", args, {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	}).trim();
}

async function main() {
	const { values } = parseArgs({
		options: {
			commit: { type: "string", default: "HEAD" },
			"wait-minutes": { type: "string", default: "0" },
		},
	});
	if (!/^\d+$/.test(values["wait-minutes"]))
		throw new Error(
			`--wait-minutes "${values["wait-minutes"]}" is not a whole number`,
		);
	// ^{commit}: release tags are annotated, and the id of the tag object finds no run.
	const commit = git(
		"rev-parse",
		"--verify",
		"--end-of-options",
		`${values.commit}^{commit}`,
	);
	try {
		git("merge-base", "--is-ancestor", commit, "origin/main");
	} catch (err) {
		throw new Error(
			`${commit} is not on origin/main (git merge-base exit ${err.status}) ${err.stderr ?? ""}`.trim(),
		);
	}
	console.log(`${commit} is on origin/main`);
	await waitForGreen({
		commit,
		waitMs: Number(values["wait-minutes"]) * 60_000,
	});
	console.log(`${commit}: ${WORKFLOWS.join(" and ")} passed on main`);
}

// `!== false`, not a plain truth test: a Node without import.meta.main must run the check, not exit 0 having done nothing.
if (import.meta.main !== false) {
	try {
		await main();
	} catch (err) {
		console.error(`::error::check-commit-green: ${err.message}`);
		process.exitCode = 1;
	}
}
