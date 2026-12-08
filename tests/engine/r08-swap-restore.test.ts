import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-08-swap: emptying weapons drops their granted socket groups (F1 user: 14 -> 12 groups, main
// group 11 -> 9), so the slotset restore must bring back the group order, mainSocketGroup and the
// main skill (probe 2026-12-07: PoB's own itemEquip restore does). Empty guide slots are an
// explicit `false` (explicitEmpty); null, missing or extra entries throw, and requests without
// explicitEmpty (Kalandra) keep the original length check.

const fx = (id: string, side: "guide" | "user") =>
	`tests/fixtures/${id}/${side}.txt`;
const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(fx(id, side), "utf8"));
const has = existsSync(fx("F1", "user"));

type MainSkill = { group: number; gem: string };
type Facts = { skills: { groups: { name?: string; label?: string }[] } };
type LoopRes = {
	units: {
		id: string;
		dpsPct: number;
		ehpPct: number;
		mainSkillBefore?: { gem: string; minion: string | null };
		mainSkillAfter?: { gem: string; minion: string | null };
	}[];
};

describe.skipIf(!has)("R-08-swap slotset restore", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-08-swap] emptying every weapon slot and restoring keeps group order and main skill", async () => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: xmlOf("F1", "user"),
			name: "user",
		});
		const mainBefore = await host.call<MainSkill>("mainSkill", { buildId });
		const factsBefore = await host.call<Facts>("facts", { buildId });
		const slots = ["Weapon 1", "Weapon 2", "Weapon 1 Swap", "Weapon 2 Swap"];
		const res = await host.call<LoopRes>("loopMeasure", {
			buildId,
			xml: xmlOf("F1", "guide"),
			stat: "TotalDPS",
			units: [
				{
					id: "slotset:all-weapons",
					kind: "slotset",
					slots,
					guideTexts: slots.map(() => false),
					explicitEmpty: true,
					mainSkill: true,
				},
			],
		});
		const u = res.units[0];
		expect(u?.id).toBe("slotset:all-weapons");
		expect(u?.mainSkillBefore?.gem).toBe(mainBefore.gem);
		expect(u?.mainSkillAfter).toBeDefined();
		const mainAfter = await host.call<MainSkill>("mainSkill", { buildId });
		expect(mainAfter).toEqual(mainBefore);
		const factsAfter = await host.call<Facts>("facts", { buildId });
		expect(factsAfter.skills.groups).toEqual(factsBefore.skills.groups);
	}, 600_000);

	test("[R-08-swap] fix 1: slotset guideTexts must be explicit; Kalandra-style null tail still throws", async () => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: xmlOf("F1", "user"),
			name: "user",
		});
		const slots = ["Weapon 1 Swap", "Weapon 2 Swap"];
		const run = (unit: Record<string, unknown>) =>
			host.call<LoopRes>("loopMeasure", {
				buildId,
				xml: xmlOf("F1", "guide"),
				stat: "TotalDPS",
				units: [{ id: "slotset:test", kind: "slotset", slots, ...unit }],
			});
		await expect(
			run({ guideTexts: [false, null], explicitEmpty: true }),
		).rejects.toThrow(/guideTexts/);
		await expect(
			run({ guideTexts: [false], explicitEmpty: true }),
		).rejects.toThrow(/guideTexts/);
		await expect(
			run({ guideTexts: [false, false, false], explicitEmpty: true }),
		).rejects.toThrow(/guideTexts/);
		await expect(run({ guideTexts: [], explicitEmpty: true })).rejects.toThrow(
			/guideTexts/,
		);
		// Without explicitEmpty (the Kalandra path) a trailing null throws as before this branch.
		await expect(run({ guideTexts: [false, null] })).rejects.toThrow(
			/guideTexts length mismatch/,
		);
		const ok = await run({ guideTexts: [false, false], explicitEmpty: true });
		expect(ok.units[0]?.id).toBe("slotset:test");
	}, 600_000);
});
