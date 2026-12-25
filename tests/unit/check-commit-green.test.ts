import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";

type Run = {
	id: number;
	run_number: number;
	run_attempt: number;
	head_sha: string;
	head_branch: string;
	event: string;
	path: string;
	status: string;
	conclusion: string | null;
};
type Result = { verdict: "pass" | "wait" | "fail"; reason: string };
type Query = (workflow: string, commit: string) => Partial<Run>[];

const { WORKFLOWS, judgeRuns, waitForGreen } = (await import(
	pathToFileURL(join(process.cwd(), "scripts", "check-commit-green.mjs")).href
)) as {
	WORKFLOWS: string[];
	judgeRuns: (
		runs: Partial<Run>[],
		target: { commit: string; workflow: string },
	) => Result;
	waitForGreen: (options: {
		commit: string;
		waitMs: number;
		query: Query;
		now: () => number;
		sleep: (ms: number) => Promise<void>;
		log: (line: string) => void;
	}) => Promise<void>;
};

const commit = "a".repeat(40);
const other = "b".repeat(40);

function run(over: Partial<Run> = {}): Run {
	return {
		id: 1001,
		run_number: 7,
		run_attempt: 1,
		head_sha: commit,
		head_branch: "main",
		event: "push",
		path: ".github/workflows/engine.yml",
		status: "completed",
		conclusion: "success",
		...over,
	};
}
const judge = (...runs: Partial<Run>[]) =>
	judgeRuns(runs, { commit, workflow: "engine.yml" });

describe("check-commit-green: the verdict for one workflow", () => {
	test("a successful run passes, and the reason names the run and its attempt", () => {
		expect(judge(run({ run_attempt: 2 }))).toEqual({
			verdict: "pass",
			reason: "run 1001, attempt 2: success",
		});
	});

	test.each([
		"failure",
		"cancelled",
		"timed_out",
		"skipped",
		"neutral",
		"action_required",
		"stale",
		null,
	])("a finished run with conclusion %s fails", (conclusion) => {
		expect(judge(run({ conclusion })).verdict).toBe("fail");
	});

	test.each(["queued", "in_progress", "waiting", "pending", "requested"])(
		"a run that is %s waits",
		(status) => {
			expect(judge(run({ status, conclusion: null })).verdict).toBe("wait");
		},
	);

	test("a run that is not completed never passes, whatever its conclusion says", () => {
		expect(judge(run({ status: "in_progress" })).verdict).toBe("wait");
	});

	test("no run waits", () => {
		expect(judge().verdict).toBe("wait");
	});

	test("of two runs the newest counts, in any order", () => {
		const oldGreen = run({ id: 1, run_number: 7 });
		const newRed = run({ id: 2, run_number: 8, conclusion: "failure" });
		expect(judge(oldGreen, newRed).verdict).toBe("fail");
		expect(judge(newRed, oldGreen).verdict).toBe("fail");
		const oldRed = run({ id: 1, run_number: 7, conclusion: "failure" });
		const newGreen = run({ id: 2, run_number: 8 });
		expect(judge(oldRed, newGreen).verdict).toBe("pass");
		expect(judge(newGreen, oldRed).verdict).toBe("pass");
		const newGoing = run({ run_number: 8, status: "queued", conclusion: null });
		expect(judge(oldGreen, newGoing).verdict).toBe("wait");
	});

	test("a green run of another commit, branch, event or workflow does not count", () => {
		expect(judge(run({ head_sha: other })).verdict).toBe("wait");
		expect(judge(run({ head_branch: "v1.5.0" })).verdict).toBe("wait");
		expect(judge(run({ event: "pull_request" })).verdict).toBe("wait");
		expect(judge(run({ event: "schedule" })).verdict).toBe("wait");
		expect(judge(run({ path: ".github/workflows/ci.yml" })).verdict).toBe(
			"wait",
		);
	});

	test("a green run of another commit does not hide a failure of this one", () => {
		const newer = run({ head_sha: other, run_number: 99 });
		expect(judge(newer, run({ conclusion: "failure" })).verdict).toBe("fail");
	});

	test("incomplete data never passes", () => {
		expect(judge({}).verdict).toBe("wait");
		expect(judge(run({ run_number: undefined })).verdict).toBe("fail");
		expect(
			judgeRuns([run({ head_sha: "" })], { commit: "", workflow: "engine.yml" })
				.verdict,
		).toBe("fail");
	});
});

describe("check-commit-green: the wait", () => {
	const green: Query = (workflow) => [
		run({ path: `.github/workflows/${workflow}` }),
	];

	// Runs the loop on a fake clock; `query` gets the round it is asked in, from 1.
	async function wait(
		waitMinutes: number,
		query: (round: number, workflow: string) => Partial<Run>[],
	) {
		let clock = 0;
		let round = 1;
		const log: string[] = [];
		const outcome = await waitForGreen({
			commit,
			waitMs: waitMinutes * 60_000,
			query: (workflow) => query(round, workflow),
			now: () => clock,
			sleep: async (ms) => {
				clock += ms;
				round++;
			},
			log: (line) => log.push(line),
		}).then(
			() => "green",
			(err: Error) => err.message,
		);
		return { outcome, minutes: clock / 60_000, round, log };
	}

	test("asks for both workflows and ends when both are green", async () => {
		expect(WORKFLOWS).toEqual(["engine.yml", "ci.yml"]);
		const r = await wait(45, (_, workflow) => green(workflow, commit));
		expect(r.outcome).toBe("green");
		expect(r.round).toBe(1);
		expect(r.log).toEqual([
			"engine.yml: pass (run 1001, attempt 1: success)",
			"ci.yml: pass (run 1001, attempt 1: success)",
		]);
	});

	test.each(["engine.yml", "ci.yml"])(
		"one red workflow (%s) fails at once",
		async (red) => {
			const r = await wait(45, (_, workflow) => [
				run({
					path: `.github/workflows/${workflow}`,
					conclusion: workflow === red ? "failure" : "success",
				}),
			]);
			expect(r.outcome).toContain(`${red}: run 1001, attempt 1: failure`);
			expect(r.minutes).toBe(0);
		},
	);

	test("waits for a run that is still going, and for one that has not started", async () => {
		const r = await wait(45, (round, workflow) => {
			if (workflow === "ci.yml" || round > 4) return green(workflow, commit);
			return round > 2
				? [run({ status: "in_progress", conclusion: null })]
				: [];
		});
		expect(r.outcome).toBe("green");
		expect(r.round).toBe(5);
	});

	test("a missing run fails when the wait is over, and at once with no wait", async () => {
		const missing = (_: number, workflow: string) =>
			workflow === "ci.yml" ? green(workflow, commit) : [];
		const r = await wait(45, missing);
		expect(r.outcome).toContain("the wait is over");
		expect(r.minutes).toBe(45);
		const none = await wait(0, missing);
		expect(none.outcome).toContain("the wait is over");
		expect(none.round).toBe(1);
	});

	test("an API error is asked again, and fails when it lasts", async () => {
		const down = () => {
			throw new Error("HTTP 502");
		};
		const once = await wait(45, (round, workflow) =>
			round === 1 ? down() : green(workflow, commit),
		);
		expect(once.outcome).toBe("green");
		expect(once.round).toBe(2);
		const lasting = await wait(45, down);
		expect(lasting.outcome).toContain("GitHub API error: HTTP 502");
		expect(lasting.minutes).toBe(45);
	});

	test("a wait that is not a number ends after one round", async () => {
		const r = await wait(Number.NaN, () => []);
		expect(r.outcome).toContain("the wait is over");
		expect(r.round).toBe(1);
	});
});
