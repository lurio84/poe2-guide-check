import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
	classifyGuide,
	compareGuide,
	listGuideStages,
	readGuideSets,
} from "../../browser/worker/guide-input.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import type { GuideSetSelection } from "../../src/guide-sets.ts";
import { buildFullReport, reportJson } from "../../src/report/render.ts";
import { multisetCode } from "./_multiset.ts";

// R-19 (spec/R-19.md, the app's picker): the stage picked in the app gives the CLI's report.json for
// the same sets. The worker's own functions run on the Node engine host; browser/scripts/app-flow.mjs
// repeats it on the wasm engine.

const code = (rel: string) =>
	readFileSync(`tests/fixtures/${rel}`, "utf8").trim();
const F6 = { guide: code("F6/guide.txt"), user: code("F6/user.txt") };
const MULTI = { guide: multisetCode, user: code("F4/user.txt") };

let host: EngineHost;
beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

// PoB writes an item's `{base:n}` lines in pairs() order (Item.lua, BuildRaw), so two runs can print
// the same item with them swapped: their order is not compared.
const sorted = (json: string) =>
	json.replace(/(?:\{base:\d+\}[^{}\\"]+\\n){2,}/g, (lines) =>
		lines.split("\\n").filter(Boolean).sort().join("\\n").concat("\\n"),
	);

async function appJson(
	{ guide, user }: { guide: string; user: string },
	sets: GuideSetSelection,
): Promise<string> {
	const guideSets = readGuideSets(sets);
	const input = classifyGuide(guide, user, guideSets);
	if (input.kind !== "code") throw new Error("expected a share code");
	const { report, version } = await compareGuide(
		host,
		{ xml: decodeShareCode(input.code) },
		decodeShareCode(user),
		"pinnacle-boss",
		guideSets,
	);
	return JSON.stringify(reportJson(report, buildFullReport(report, version)));
}

function cliJson(
	{ guide, user }: { guide: string; user: string },
	sets: GuideSetSelection,
): string {
	const dir = mkdtempSync(join(tmpdir(), "poe2gc-r19-app-"));
	try {
		writeFileSync(join(dir, "guide.txt"), guide);
		writeFileSync(join(dir, "user.txt"), user);
		const cli = spawnSync(
			process.execPath,
			[
				"src/cli.ts",
				join(dir, "guide.txt"),
				join(dir, "user.txt"),
				"--out",
				dir,
				...Object.entries(sets).flatMap(([k, v]) => [`--guide-${k}`, v]),
			],
			{ encoding: "utf8", env: process.env },
		);
		expect(cli.status, cli.stderr).toBe(0);
		return readFileSync(join(dir, "report.json"), "utf8");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe("R-19 app stage = CLI sets", () => {
	test("[R-19] the synthetic multi-set guide on a listed stage", async () => {
		const list = await listGuideStages(MULTI.guide);
		const act5 = list?.stages.find((s) => s.name === "Act5");
		if (!act5) throw new Error("no Act5 stage");
		const app = await appJson(MULTI, act5.sets);
		expect(app).toBe(
			cliJson(MULTI, {
				tree: "Act5",
				skills: "Act5",
				items: "Act5",
				config: "Act5",
			}),
		);
		expect(JSON.parse(app).basis.guideSets.used).toEqual(act5.sets);
	}, 900_000);

	test("[R-19] F6 with its Endgame skills, items and config on its 1.0 tree", async () => {
		const sets = { tree: "1", skills: "5", items: "5", config: "5" };
		const app = await appJson(F6, sets);
		const cli = cliJson(F6, {
			skills: "Endgame",
			items: "Endgame",
			config: "Endgame",
		});
		expect(sorted(app)).toBe(sorted(cli));
		expect(JSON.parse(app).basis.guideSets.used).toEqual(sets);
	}, 900_000);

	test("[R-19] an unknown set, or a stage on an Early Access tree, is refused before any engine call", async () => {
		const idle = {
			call: () => {
				throw new Error("engine must not be called");
			},
		} as unknown as EngineHost;
		const run = (sets: GuideSetSelection) =>
			compareGuide(
				idle,
				{ xml: decodeShareCode(F6.guide) },
				decodeShareCode(F6.user),
				"none",
				sets,
			);
		await expect(run({ items: "99" })).rejects.toThrow(
			/No guide item set matches "99"/,
		);
		await expect(run({ tree: "6" })).rejects.toThrow(/Early Access/);
	});
});
