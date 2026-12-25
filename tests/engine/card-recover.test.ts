import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, test, vi } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuild } from "../../src/parse.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { versionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-recover item 9: the engine fails on purpose (`_fault-bridge.lua`) while a card is measured a second time (R-10d,
// R-11i) or the added quest rewards' Spirit is read (R-11h). Only that is lost, and the card is not "adopt".

const bridge = vi.hoisted(() => ({ path: undefined as string | undefined }));
vi.mock("../../src/engine/paths.ts", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("../../src/engine/paths.ts")>();
	return {
		...actual,
		runtimePaths: () => {
			const paths = actual.runtimePaths();
			return bridge.path ? { ...paths, bridge: bridge.path } : paths;
		},
	};
});

const read = (f: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));

type Calls = { method: string; params: Record<string, unknown> }[];

async function report(
	guide: string,
	user: string,
	preset: "pinnacle-boss" | "mapping",
	faults = "",
	calls: Calls = [],
): Promise<CompareReport> {
	bridge.path = join(import.meta.dirname, "_fault-bridge.lua");
	vi.stubEnv("POE2GC_FAULT", faults);
	const host = new EngineHost();
	bridge.path = undefined;
	const call = host.call.bind(host);
	vi.spyOn(host, "call").mockImplementation((method, params, ...rest) => {
		calls.push({ method, params: params as Record<string, unknown> });
		return call(method, params, ...rest);
	});
	try {
		return await compareReport(host, guide, user, { preset });
	} finally {
		vi.unstubAllEnvs();
		await host.shutdown();
	}
}

const markdown = (r: CompareReport, guide: string, user: string) =>
	renderMarkdown(
		buildFullReport(r, versionCheck(parseBuild(guide), parseBuild(user))),
	);

const without = <K extends keyof CompareReport>(r: CompareReport, key: K) => {
	const { [key]: _, ...rest } = r;
	return rest;
};

describe("a card whose second measurement fails (R-08-recover, R-10d, R-11i)", () => {
	afterAll(shutdownReportHost);

	// As in card-conditions.test.ts: F4's guide build with Zenith II where the guide has two other supports.
	const guide = read("F4", "guide");
	const group =
		/<Skill (?:(?!<\/Skill>)[\s\S])*skillId="ThrashingVinesPlayer"[\s\S]*?<\/Skill>/.exec(
			guide,
		)?.[0] as string;
	const gem = (xml: string, id: string) =>
		new RegExp(`<Gem [^>]*skillId="${id}"[^>]*/>`).exec(xml)?.[0] as string;
	const user = guide.replace(group, () =>
		group
			.replace(gem(group, "SupportBrutalityPlayerTwo"), () =>
				gem(read("F4", "user"), "SupportZenithPlayerTwo"),
			)
			.replace(gem(group, "ProlongedDurationSupportPlayerTwo"), ""),
	);

	test("[R-08-recover] [R-10d] F4 with Zenith II: conditions not read, or not measured, are no adopt", async () => {
		const calls: Calls = [];
		const clean = await report(guide, user, "pinnacle-boss", "", calls);
		expect(clean.cardChecks).toHaveLength(1);
		const [check] = clean.cardChecks ?? [];
		if (!check) throw new Error("no card check");

		// One card, so there is no second try.
		const unread = await report(
			guide,
			user,
			"pinnacle-boss",
			"read/read:1:measure",
		);
		expect(without(unread, "cardChecks")).toEqual(without(clean, "cardChecks"));
		expect(unread.cardChecks).toEqual([
			{ source: check.source, key: check.key, conditionsNotRead: true },
		]);
		expect(markdown(unread, guide, user)).toContain(
			"   - Verdict: it may depend on the fight: Path of Building failed when this was checked\n",
		);

		const batches = calls.filter(
			(c) => c.method === "mutate" && c.params.kind === "configBatch",
		);
		const at = batches.findIndex(
			(c) =>
				Object.hasOwn(c.params.values as object, "conditionFullMana") &&
				Object.keys(c.params.values as object).length === 1,
		);
		expect(at).toBeGreaterThan(0);
		const crashed = await report(
			guide,
			user,
			"pinnacle-boss",
			`configBatch:${at + 1}:crash`,
		);
		expect(without(crashed, "cardChecks")).toEqual(
			without(clean, "cardChecks"),
		);
		expect(crashed.cardChecks).toEqual([
			{
				source: check.source,
				key: check.key,
				conditions: [
					{
						option: "conditionFullMana",
						label: "Are you always on Full Mana?",
						on: true,
						notMeasured: true,
					},
				],
			},
		]);
		expect(markdown(crashed, guide, user)).toContain(
			"   - Verdict: it may depend on the fight. It could not be measured when you are always on Full Mana. The number above is for the opposite case.\n",
		);
	}, 600_000);

	test("[R-08-recover] [R-11i] F7 mapping: the cards are tried one by one, and only the one that fails says so", async () => {
		const clean = await fixtureReport("F7", "mapping");
		expect(clean.cardChecks?.map((c) => c.key)).toContain("slot:Gloves");
		const [f7Guide, f7User] = [read("F7", "guide"), read("F7", "user")];
		// The cards together, then each alone.
		const once = await report(
			f7Guide,
			f7User,
			"mapping",
			"read/keepOnly:1:measure",
		);
		expect(once).toEqual(clean);
		const all = Array.from(
			{ length: 12 },
			(_, i) => `read/keepOnly:${i + 1}:measure`,
		).join(",");
		const none = await report(f7Guide, f7User, "mapping", all);
		expect(without(none, "cardChecks")).toEqual(without(clean, "cardChecks"));
		const gloves = none.cardChecks?.find((c) => c.key === "slot:Gloves");
		expect(gloves).toEqual({
			source: "compare",
			key: "slot:Gloves",
			cullingNotMeasured: true,
		});
		expect(markdown(none, f7Guide, f7User)).toContain(
			"   - Culling Strike: Path of Building failed when its part of this number was measured\n",
		);
	}, 600_000);

	test("[R-08-recover] [R-11h] F7 mapping: the quest rewards' Spirit is not measured, and the report goes on", async () => {
		const clean = await fixtureReport("F7", "mapping");
		const [f7Guide, f7User] = [read("F7", "guide"), read("F7", "user")];
		const broken = await report(
			f7Guide,
			f7User,
			"mapping",
			"read/missingQuestSpirit:1:measure",
		);
		expect(broken.spirit?.guide.withoutAddedQuests).toEqual({
			notMeasured: true,
		});
		expect(without(broken, "spirit")).toEqual(without(clean, "spirit"));
		expect(broken.spirit?.user).toEqual(clean.spirit?.user);
		expect(markdown(broken, f7Guide, f7User)).toContain(
			"| **From quest rewards not in the build** | not measured |",
		);
	}, 600_000);
});
