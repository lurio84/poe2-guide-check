import { describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	f4,
	PROFILE_PRESET,
	questNodeIds,
	SIDES,
	withChoice,
} from "./_quest-nodes.ts";

describe("quest rewards as passive tree nodes (R-09q)", () => {
	test("[R-09] R-09q every profile mutate on the builds is restored exactly (allocations, hashOverrides, calc)", async () => {
		const { fixed } = questNodeIds();
		const [g, u] = f4();
		// The guide carries a choice node + option (a hashOverride), so a restore that dropped or
		// kept an override would show in facts (nodes) or calc (armour/evasion/EHP).
		const guideXml = withChoice(g);
		const own = new EngineHost();
		const orig = own.call.bind(own);
		type Snap = string;
		const snap = async (buildId: number): Promise<Snap> =>
			JSON.stringify({
				facts: await orig("facts", { buildId }),
				calc: await orig("calc", { buildId }),
			});
		const stacks = new Map<number, { token: number; before?: Snap }[]>();
		const mismatches: string[] = [];
		let checked = 0;
		// biome-ignore lint/suspicious/noExplicitAny: test-only call interceptor
		(own as any).call = async (method: string, params?: any) => {
			const buildId = params?.buildId;
			if (typeof buildId !== "number") return orig(method, params);
			const stack = stacks.get(buildId) ?? [];
			stacks.set(buildId, stack);
			if (method === "mutate") {
				const before = stack.length === 0 ? await snap(buildId) : undefined;
				// biome-ignore lint/suspicious/noExplicitAny: test-only
				const res = (await orig(method, params)) as any;
				stack.push({ token: res.token, before });
				return res;
			}
			if (method === "restore") {
				const res = await orig(method, params);
				const top = stack.pop();
				if (top?.before !== undefined) {
					checked++;
					if ((await snap(buildId)) !== top.before)
						mismatches.push(`build ${buildId} token ${top.token}`);
				}
				return res;
			}
			return orig(method, params);
		};
		try {
			const r = await compareReport(own, guideXml, u, {
				preset: PROFILE_PRESET,
			});
			// The profiles must have counted the quest nodes at all (fails today: equal).
			const p = r.profiles;
			for (const side of SIDES)
				expect(
					p?.realistic[side].TotalEHP,
					`${side} realistic > guideConfig`,
				).toBeGreaterThan(p?.guideConfig[side].TotalEHP ?? Infinity);
			expect(checked, "outermost mutate/restore pairs seen").toBeGreaterThan(0);
			expect(mismatches).toEqual([]);
			expect(fixed.length).toBeGreaterThan(0);
		} finally {
			await own.shutdown();
		}
	}, 900_000);
});
