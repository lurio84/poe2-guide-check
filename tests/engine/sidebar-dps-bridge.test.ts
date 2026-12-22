import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import {
	readSidebarDps,
	SIDEBAR_DPS_STATS,
	type SidebarDps,
} from "../../src/compare/sidebar-stat.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

// R-17p (spec/R-17.md): the profiles read `calc`'s `sidebar`, computed by lua/bridge.lua
// `sidebarPowerValue`, the function the ranked rows use. These tests drive that Lua function.

const bridgeOverride = vi.hoisted(() => ({
	path: undefined as string | undefined,
}));

vi.mock("../../src/engine/paths.ts", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("../../src/engine/paths.ts")>();
	return {
		...actual,
		runtimePaths: () => {
			const paths = actual.runtimePaths();
			return bridgeOverride.path
				? { ...paths, bridge: bridgeOverride.path }
				: paths;
		},
	};
});

type Calc = { output: Record<string, number>; sidebar?: SidebarDps };

const f4User = decodeShareCode(
	readFileSync("tests/fixtures/F4/user.txt", "utf8"),
);

/** In-test XML edit of F4 (fixtures are protected): a Skeletal Sniper group added as the main skill. */
function minionMain(includeInFullDPS: boolean): string {
	const group = `<Skill enabled="true" includeInFullDPS="${includeInFullDPS}" label="" mainActiveSkill="1" mainActiveSkillCalcs="1" set1="true" set2="true" set3="true"><Gem corruptLevel="0" corrupted="false" count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SkillGemSkeletalSniper" level="14" nameSpec="Skeletal Sniper" quality="0" skillId="SummonSkeletalSnipersPlayer" variantId="SkeletalSniper"/></Skill>`;
	expect(f4User.split("</SkillSet>")).toHaveLength(2);
	const groups = f4User.match(/<Skill /g)?.length ?? 0;
	return f4User
		.replace("</SkillSet>", `${group}</SkillSet>`)
		.replace(/mainSocketGroup="\d+"/, `mainSocketGroup="${groups + 1}"`);
}

let host: EngineHost;
let tmp: string;
beforeAll(() => {
	host = new EngineHost();
	tmp = mkdtempSync(join(tmpdir(), "poe2gc-sidebar-"));
});
afterAll(async () => {
	await host?.shutdown();
	if (tmp) rmSync(tmp, { recursive: true, force: true });
});

async function calc(xml: string): Promise<Required<Calc>> {
	const { buildId } = await host.call<{ buildId: number }>("load", { xml });
	const r = await host.call<Calc>("calc", {
		buildId,
		nested: true,
		sidebar: SIDEBAR_DPS_STATS,
	});
	if (!r.sidebar) throw new Error("no sidebar in the calc response");
	return { output: r.output, sidebar: r.sidebar };
}

type ReadLiteral = (output: object) => Promise<SidebarDps | undefined>;

/** Runs `fn` against an engine whose `calc` reads the literal mainOutput given to `read`. */
async function withLiteralOutputs(
	fn: (read: ReadLiteral) => Promise<void>,
): Promise<void> {
	// The shim adds a mutate kind that replaces the build's mainOutput; the real `calc` then reads it.
	const real = runtimePaths().bridge.replaceAll("\\", "/");
	const shim = join(tmp, "output-bridge.lua");
	writeFileSync(
		shim,
		`
local realBridge = "${real}"
arg[0] = realBridge
local origDofile = dofile
function dofile(path, ...)
	local res = origDofile(path, ...)
	if type(path) == "string" and path:sub(-10) == "mutate.lua" then
		local origNew = res.new
		res.new = function(deps)
			local eng = origNew(deps)
			local origMutate = eng.mutate
			eng.mutate = function(params)
				if params.kind ~= "testOutput" then return origMutate(params) end
				-- JSON has no non-finite numbers: the tests send them as strings.
				local special = { inf = math.huge, ["-inf"] = -math.huge, nan = 0 / 0 }
				for _, t in ipairs({ params.output, params.output.Minion }) do
					for k, v in pairs(t) do t[k] = special[v] or v end
				end
				deps.currentBuild().calcsTab.mainOutput = params.output
				return { token = 0 }
			end
			return eng
		end
	end
	return res
end
return origDofile(realBridge)
`,
		"utf8",
	);
	bridgeOverride.path = shim;
	const own = new EngineHost();
	try {
		const { buildId } = await own.call<{ buildId: number }>("load", {
			xml: f4User,
		});
		const read = async (output: object) => {
			await own.call("mutate", { buildId, kind: "testOutput", output });
			const r = await own.call<Calc>("calc", {
				buildId,
				keys: [],
				sidebar: SIDEBAR_DPS_STATS,
			});
			return r.sidebar;
		};
		await fn(read);
	} finally {
		bridgeOverride.path = undefined;
		await own.shutdown();
	}
}

describe("[R-17p] calc returns the DPS stats as the ranked rows read them", () => {
	test("[R-17p] minion main skill: the minion's value is added; FullDPS falls back to CombinedDPS + minion", async () => {
		const { output: o, sidebar } = await calc(minionMain(false));
		const sum = (k: string) => (o[k] ?? 0) + (o[`Minion.${k}`] ?? 0);
		for (const k of ["CombinedDPS", "TotalDPS", "AverageDamage"] as const) {
			expect(o[`Minion.${k}`], k).toBeGreaterThan(0);
			expect(sidebar[k], k).toBe(sum(k));
		}
		expect(o.FullDPS).toBe(0);
		expect(sidebar.FullDPS).toBe(sum("CombinedDPS"));
	}, 120_000);

	test("[R-17p] a skill ticked in Full DPS: FullDPS is read as is, no minion added", async () => {
		const { output: o, sidebar } = await calc(minionMain(true));
		expect(o.FullDPS).toBeGreaterThan(0);
		expect(o["Minion.CombinedDPS"]).toBeGreaterThan(0);
		expect(sidebar.FullDPS).toBe(o.FullDPS);
	}, 120_000);

	test("[R-17p] no minion: player value only, FullDPS falls back to CombinedDPS", async () => {
		const { output: o, sidebar } = await calc(f4User);
		expect(o["Minion.CombinedDPS"]).toBeUndefined();
		expect(sidebar.TotalDPS).toBe(o.TotalDPS);
		expect(sidebar.CombinedDPS).toBe(o.CombinedDPS);
		expect(sidebar.FullDPS).toBe(o.CombinedDPS);
	}, 120_000);

	test("[R-17p] calc without `sidebar` returns none; an unknown stat is an error", async () => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: f4User,
		});
		const r = await host.call<Calc>("calc", { buildId, keys: ["TotalDPS"] });
		expect(r).not.toHaveProperty("sidebar");
		await expect(
			host.call("calc", { buildId, sidebar: ["NoSuchDPS"] }),
		).rejects.toThrow(/unknown power stat NoSuchDPS/);
	}, 120_000);

	test("[R-17p] literal outputs: player + minion, pure minion, and SkillDPS absent, empty or filled", async () => {
		await withLiteralOutputs(async (read) => {
			expect(
				await read({
					CombinedDPS: 100,
					TotalDPS: 80,
					AverageDamage: 50,
					Minion: { CombinedDPS: 1000, TotalDPS: 900, AverageDamage: 400 },
				}),
			).toEqual({
				FullDPS: 1100,
				CombinedDPS: 1100,
				TotalDPS: 980,
				AverageDamage: 450,
			});
			expect(
				await read({ CombinedDPS: 0, TotalDPS: 0, Minion: { TotalDPS: 1234 } }),
			).toEqual({
				FullDPS: 0,
				CombinedDPS: 0,
				TotalDPS: 1234,
				AverageDamage: 0,
			});
			const base = {
				FullDPS: 0,
				CombinedDPS: 300,
				Minion: { CombinedDPS: 20 },
			};
			expect((await read(base))?.FullDPS).toBe(320);
			expect((await read({ ...base, SkillDPS: [] }))?.FullDPS).toBe(320);
			expect(
				(await read({ ...base, FullDPS: 5000, SkillDPS: [{ dps: 5000 }] }))
					?.FullDPS,
			).toBe(5000);
		});
	}, 120_000);

	test("[R-17p] a non-finite value (inf, -inf, NaN, or a sum with one) reads 0", async () => {
		await withLiteralOutputs(async (read) => {
			expect(
				await read({
					CombinedDPS: 100,
					TotalDPS: "nan",
					AverageDamage: "-inf",
					FullDPS: 5000,
					SkillDPS: [{ dps: 5000 }],
					Minion: { CombinedDPS: "inf" },
				}),
			).toEqual({
				FullDPS: 5000,
				CombinedDPS: 0,
				TotalDPS: 0,
				AverageDamage: 0,
			});
		});
	}, 120_000);
});

describe("[R-17p] a bridge that does not return the value", () => {
	test("[R-17p] compareReport fails instead of computing the value itself", async () => {
		const guide = decodeShareCode(
			readFileSync("tests/fixtures/F4/guide.txt", "utf8"),
		);
		const orig = host.call.bind(host);
		// biome-ignore lint/suspicious/noExplicitAny: test-only call interceptor
		(host as any).call = async (method: string, params?: unknown) => {
			const res = await orig<Calc>(method, params);
			if (method === "calc") delete res.sidebar;
			return res;
		};
		try {
			await expect(
				compareReport(host, guide, f4User, { preset: "pinnacle-boss" }),
			).rejects.toThrow(/no sidebar value for FullDPS/);
		} finally {
			host.call = orig;
		}
	}, 300_000);

	test("[R-17p] one missing or null stat is an error", () => {
		const all = { FullDPS: 1, CombinedDPS: 2, TotalDPS: 3, AverageDamage: 0 };
		expect(readSidebarDps(all)).toEqual(all);
		expect(() => readSidebarDps({ ...all, TotalDPS: undefined })).toThrow(
			/TotalDPS/,
		);
		expect(() => readSidebarDps({ ...all, AverageDamage: null })).toThrow(
			/AverageDamage/,
		);
	});
});

describe("[R-17p] dpsStat none", () => {
	test('[R-17p] dpsStat "none": the profiles keep the raw player CombinedDPS, without the minion', async () => {
		const guide = decodeShareCode(
			readFileSync("tests/fixtures/F4/guide.txt", "utf8"),
		);
		const orig = host.call.bind(host);
		// No DPS line in the user's sidebar, and a player at 100 with a minion at 1000.
		// biome-ignore lint/suspicious/noExplicitAny: test-only call interceptor
		(host as any).call = async (method: string, params?: unknown) => {
			// biome-ignore lint/suspicious/noExplicitAny: test-only
			const res = await orig<any>(method, params);
			if (method === "compareCandidates")
				return {
					...res,
					sidebar: [],
					averageMode: false,
					averageGate: undefined,
				};
			if (method === "calc" && res.sidebar) {
				res.output.CombinedDPS = 100;
				for (const k of SIDEBAR_DPS_STATS) res.sidebar[k] = 1100;
			}
			return res;
		};
		try {
			const report = await compareReport(host, guide, f4User, {
				preset: "pinnacle-boss",
			});
			expect(report.dpsStat).toBe("none");
			const p = report.profiles;
			if (!p) throw new Error("no profiles in the report");
			for (const profile of ["realistic", "guideConfig", "pobDefault"] as const)
				for (const side of ["guide", "user"] as const)
					expect(p[profile][side].CombinedDPS, `${profile} ${side}`).toBe(100);
		} finally {
			host.call = orig;
		}
	}, 300_000);
});
