import { spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import type { BuildFactsWithConfig } from "../../src/diff/config-types.ts";
import { EngineError, EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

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

// R-06 gap regressions:
// 1. Atomic mutate/restore when a mutator, undo, or recalc throws partway.
// 2. Restoring a config list option whose original value was nil restores "unset" (nil),
//    not a default/empty value, and restores BuildModList side effects (placeholders/controls).
// 3. load clears open undo tokens and rejects stale tokens with -32000 / unknown token.
// All PoB behaviors below were confirmed by probing F5/user.txt (and F7/guide.txt for jewel rollback) through the engine.

const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

type Output = Record<string, number>;

async function expectRpcError(
	p: Promise<unknown>,
	code: number,
	pattern: RegExp,
): Promise<void> {
	const err = await p.then(
		() => null,
		(e: unknown) => e,
	);
	expect(err).toBeInstanceOf(EngineError);
	expect((err as EngineError).code).toBe(code);
	expect((err as EngineError).message).toMatch(pattern);
}

describe("R-06 mutate/restore gaps", () => {
	let host: EngineHost;
	const f5User = xmlOf("F5/user.txt");
	const f5Guide = xmlOf("F5/guide.txt");
	const f7Guide = xmlOf("F7/guide.txt");

	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-06] failed mutate that throws partway leaves build state unchanged and engine usable", async () => {
		await host.call("load", { xml: f5User });
		const baseFacts = await host.call<BuildFactsWithConfig>("facts");
		const baseCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;

		// Probed: ConfigOptions presetBossSkills.apply indexes nil bossData after input is written.
		await expectRpcError(
			host.call("mutate", {
				kind: "config",
				key: "presetBossSkills",
				value: "NonexistentBossSkill",
			}),
			-32000,
			/bossData|nil/,
		);

		const afterFacts = await host.call<BuildFactsWithConfig>("facts");
		const afterCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;
		expect(afterFacts).toEqual(baseFacts);
		expect(afterCalc).toEqual(baseCalc);

		// Engine must still be usable for valid mutate/calc/restore after the error.
		const tok = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "enemyIsBoss",
			value: "None",
		});
		const mutatedCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;
		expect(mutatedCalc.TotalEHP).not.toBe(baseCalc.TotalEHP);
		await host.call("restore", { token: tok.token });
		const restoredCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;
		expect(restoredCalc).toEqual(baseCalc);
	});

	test("[R-06] restoring a config list option whose original value was nil restores unset state", async () => {
		await host.call("load", { xml: f5User });
		const baseFacts = await host.call<BuildFactsWithConfig>("facts");
		const baseCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;

		// Probed: F5/user starts with enemyDamageType unset (nil), absent from facts.config.options.
		expect(
			baseFacts.config.options.find((o) => o.key === "enemyDamageType"),
		).toBeUndefined();

		// Case A: presetBossSkills mutates enemyDamageType from nil -> "Spell"; PoB's own
		// presetBossSkills.apply("None") overwrites it to "Average" unless controls+input restore first.
		const bossTok = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "presetBossSkills",
			value: "Atziri Flameblast",
		});
		const bossFacts = await host.call<BuildFactsWithConfig>("facts");
		const bossCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;
		expect(
			bossFacts.config.options.find((o) => o.key === "enemyDamageType")?.value,
		).toBe("Spell");
		expect(bossCalc.TotalEHP).not.toBe(baseCalc.TotalEHP);

		await host.call("restore", { token: bossTok.token });
		const afterBossFacts = await host.call<BuildFactsWithConfig>("facts");
		const afterBossCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;
		expect(
			afterBossFacts.config.options.find((o) => o.key === "enemyDamageType"),
		).toBeUndefined();
		expect(afterBossFacts.config).toEqual(baseFacts.config);
		expect(afterBossCalc).toEqual(baseCalc);

		// Case B: direct nil list option mutated to a value and restored to nil ("unset").
		const dmgTok = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "enemyDamageType",
			value: "Spell",
		});
		const dmgFacts = await host.call<BuildFactsWithConfig>("facts");
		expect(
			dmgFacts.config.options.find((o) => o.key === "enemyDamageType")?.value,
		).toBe("Spell");
		await host.call("restore", { token: dmgTok.token });
		const afterDmgFacts = await host.call<BuildFactsWithConfig>("facts");
		const afterDmgCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;
		expect(
			afterDmgFacts.config.options.find((o) => o.key === "enemyDamageType"),
		).toBeUndefined();
		expect(afterDmgCalc).toEqual(baseCalc);

		// Case C: list option with BuildModList side effects (enemyIsBoss) whose original value is nil.
		// PoB's BuildModList skips varData.apply when input[var] is nil, so restore must bring back
		// placeholders and outputs from before the second mutation.
		const unsetTok = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "enemyIsBoss",
			value: null,
		});
		const nilFacts = await host.call<BuildFactsWithConfig>("facts");
		const nilCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;

		const setBossTok = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "enemyIsBoss",
			value: "Boss",
		});
		const setBossCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;
		expect(setBossCalc.TotalEHP).not.toBe(nilCalc.TotalEHP);
		expect(setBossCalc.TotalDPS).not.toBe(nilCalc.TotalDPS);

		await host.call("restore", { token: setBossTok.token });
		const restoredNilFacts = await host.call<BuildFactsWithConfig>("facts");
		const restoredNilCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;
		expect(restoredNilFacts.config).toEqual(nilFacts.config);
		expect(restoredNilCalc).toEqual(nilCalc);

		await host.call("restore", { token: unsetTok.token });
		const finalCalc = (
			await host.call<{ output: Output }>("calc", { nested: true })
		).output;
		expect(finalCalc).toEqual(baseCalc);
	});

	test("[R-06] load clears open undo tokens and rejects stale tokens with -32000", async () => {
		await host.call("load", { xml: f5User });
		const t1 = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "enemyIsBoss",
			value: "None",
		});
		const t2 = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "conditionEnemyShocked",
			value: true,
		});

		// A new load drops all open undo tokens from the previous build.
		await host.call("load", { xml: f5Guide });

		await expectRpcError(
			host.call("restore", { token: t2.token }),
			-32000,
			/unknown token/,
		);
		await expectRpcError(
			host.call("restore", { token: t1.token }),
			-32000,
			/unknown token/,
		);

		// New mutations after the load work normally and stale tokens from the prior load
		// remain rejected even while a new token is open.
		const guideBase = (
			await host.call<{ output: Output }>("calc", { keys: ["TotalEHP"] })
		).output;
		const t3 = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "enemyIsBoss",
			value: "None",
		});
		const guideMut = (
			await host.call<{ output: Output }>("calc", { keys: ["TotalEHP"] })
		).output;
		expect(guideMut.TotalEHP).not.toBe(guideBase.TotalEHP);
		await expectRpcError(
			host.call("restore", { token: t1.token }),
			-32000,
			/unknown token/,
		);
		await expectRpcError(
			host.call("restore", { token: t2.token }),
			-32000,
			/unknown token/,
		);
		await host.call("restore", { token: t3.token });
		const guideRestored = (
			await host.call<{ output: Output }>("calc", { keys: ["TotalEHP"] })
		).output;
		expect(guideRestored.TotalEHP).toBe(guideBase.TotalEHP);
	});

	test("[R-06] mutate and restore are atomic when a mutator, undo, or recalc throws partway", () => {
		const p = runtimePaths();
		const repoRoot = resolve(import.meta.dirname, "..", "..").replaceAll(
			"\\",
			"/",
		);
		const xmlPath = join(
			resolve(import.meta.dirname, "..", ".."),
			"tests",
			"fixtures",
			"F5",
			"user.txt",
		);
		const xml = decodeShareCode(readFileSync(xmlPath, "utf8"));
		const luaScript = `
package.path = "./?.lua;${p.pob2.replaceAll("\\", "/")}/runtime/lua/?.lua;${p.pob2.replaceAll("\\", "/")}/runtime/lua/?/init.lua;" .. package.path
package.cpath = "${p.bin.replaceAll("\\", "/")}/?.${process.platform === "win32" ? "dll" : "so"};${p.pob2.replaceAll("\\", "/")}/runtime/?.${process.platform === "win32" ? "dll" : "so"};" .. package.cpath
local headless = dofile("${repoRoot}/lua/vendor/headless.lua")
headless.loadApi()
function ConPrintf() end
function GetScriptPath() return "." end
function GetRuntimePath() return "${p.bin.replaceAll("\\", "/")}" end
function GetWorkDir() return "." end
function GetTime() return 0 end
headless.installCallbacks()
local startupErr = headless.start()
assert(not startupErr, tostring(startupErr))
dofile("${repoRoot}/lua/vendor/copytable.lua").install()
local mutateMod = dofile("${repoRoot}/lua/mutate.lua")

local mainObj = __mainObject__.main
local xml = io.read("*a")
mainObj:SetMode("BUILD", false, "f5user", xml)
runCallback("OnFrame")
local b = mainObj.modes["BUILD"]

local failNextRecalc = false
local function recalc()
	if failNextRecalc then
		failNextRecalc = false
		error("injected recalc failure")
	end
	b.buildFlag = true
	runCallback("OnFrame")
end

local eng = mutateMod.new({
	currentBuild = function() return mainObj.modes["BUILD"] end,
	recalc = recalc,
	getTime = GetTime,
	jsonNull = require("dkjson").null,
})

local function ehp() return b.calcsTab.mainOutput.TotalEHP end
local function dps() return b.calcsTab.mainOutput.TotalDPS end

-- 1. Config undo throws partway inside BuildModList: restore must roll back to mutated state
--    and keep the token open so a retry succeeds.
local baseEhp = ehp()
local baseDps = dps()
local origBoss = b.configTab.input.enemyIsBoss
local m1 = eng.mutate({ kind = "config", key = "enemyIsBoss", value = "None" })
local mutEhp = ehp()
assert(mutEhp ~= baseEhp, "enemyIsBoss mutation moved EHP")
local origBuildModList = b.configTab.BuildModList
b.configTab.BuildModList = function(self, ...)
	b.configTab.BuildModList = origBuildModList
	error("injected BuildModList failure during undo")
end
local ok1, err1 = pcall(eng.restore, { token = m1.token })
assert(not ok1 and tostring(err1):find("injected BuildModList failure", 1, true), "expected undo failure")
assert(b.configTab.input.enemyIsBoss == "None", "config input must stay at pre-restore value, got " .. tostring(b.configTab.input.enemyIsBoss))
assert(ehp() == mutEhp, "EHP must stay at pre-restore value after failed undo")
-- Token must still be open; retrying restore now succeeds and restores baseline.
eng.restore({ token = m1.token })
assert(b.configTab.input.enemyIsBoss == origBoss, "retry restore brings back original enemyIsBoss")
assert(ehp() == baseEhp, "retry restore brings back baseline EHP")

-- 2. Recalc throws during restore: build stays at mutated state and token stays open.
local m2 = eng.mutate({ kind = "config", key = "enemyIsBoss", value = "None" })
assert(ehp() == mutEhp)
failNextRecalc = true
local ok2, err2 = pcall(eng.restore, { token = m2.token })
assert(not ok2 and tostring(err2):find("injected recalc failure", 1, true), "expected recalc failure")
assert(b.configTab.input.enemyIsBoss == "None", "config input rolled back to pre-restore on recalc throw")
assert(ehp() == mutEhp, "EHP rolled back to pre-restore on recalc throw")
eng.restore({ token = m2.token })
assert(b.configTab.input.enemyIsBoss == origBoss)
assert(ehp() == baseEhp)

-- 3. Gem mutator throws partway inside ProcessSocketGroup (after observable gem fields are corrupted):
--    mutate must roll back gem fields and computed DPS, and leave no open token.
local groupIdx = b.mainSocketGroup
local group = b.skillsTab.socketGroupList[groupIdx]
local gem = group.gemList[2]
local origEnabled = gem.enabled
local origLevel = gem.level
local origQuality = gem.quality
local origProcess = b.skillsTab.ProcessSocketGroup
b.skillsTab.ProcessSocketGroup = function(self, g)
	b.skillsTab.ProcessSocketGroup = origProcess
	g.gemList[2].level = origLevel + 5
	g.gemList[2].quality = origQuality + 10
	g.gemList[2].gemData = nil -- simulate partway mutation before throw
	error("injected ProcessSocketGroup failure")
end
local ok3, err3 = pcall(eng.mutate, { kind = "gem", group = groupIdx, gem = 2 })
assert(not ok3 and tostring(err3):find("injected ProcessSocketGroup failure", 1, true))
assert(gem.enabled == origEnabled, "gem.enabled rolled back")
assert(gem.level == origLevel, "gem.level rolled back")
assert(gem.quality == origQuality, "gem.quality rolled back")
assert(dps() == baseDps, "TotalDPS unchanged after failed gem mutate")
-- And gem undo throwing partway rolls back to mutated state and keeps token open.
local m3 = eng.mutate({ kind = "gem", group = groupIdx, gem = 2 })
local mutGemDps = dps()
assert(gem.enabled == (not origEnabled))
assert(mutGemDps ~= baseDps, "toggling gem 2 actually moved TotalDPS")
b.skillsTab.ProcessSocketGroup = function(self, g)
	b.skillsTab.ProcessSocketGroup = origProcess
	g.gemList[2].level = origLevel + 5
	g.gemList[2].quality = origQuality + 10
	g.gemList[2].gemData = nil
	error("injected ProcessSocketGroup undo failure")
end
local ok3u, err3u = pcall(eng.restore, { token = m3.token })
assert(not ok3u and tostring(err3u):find("injected ProcessSocketGroup undo failure", 1, true))
assert(gem.enabled == (not origEnabled), "gem.enabled stayed mutated after failed restore")
assert(gem.level == origLevel, "gem.level restored after failed restore")
assert(gem.quality == origQuality, "gem.quality restored after failed restore")
assert(dps() == mutGemDps, "TotalDPS stayed at mutated value after failed gem restore")
eng.restore({ token = m3.token })
assert(gem.enabled == origEnabled)
assert(gem.level == origLevel)
assert(gem.quality == origQuality)
assert(dps() == baseDps, "retry gem restore brings back baseline TotalDPS")

-- 4. Node mutator throws partway inside DeallocNode (after partial dealloc):
--    mutate rolls back allocation; restore throwing partway rolls back to deallocated state.
local leafId
for id, node in pairs(b.spec.allocNodes) do
	if #node.depends == 1 and not node.ascendancyName and (node.type == "Normal" or node.type == "Notable")
		and (node.allocMode or 0) == 0 and not b.spec.jewels[id] then
		if not leafId or id < leafId then leafId = id end
	end
end
assert(leafId, "found leaf node")
local origDealloc = b.spec.DeallocNode
b.spec.DeallocNode = function(self, node)
	b.spec.DeallocNode = origDealloc
	origDealloc(self, node) -- mutate partway then throw
	error("injected DeallocNode failure")
end
local ok4, err4 = pcall(eng.mutate, { kind = "node", nodeId = leafId })
assert(not ok4 and tostring(err4):find("injected DeallocNode failure", 1, true))
assert(b.spec.nodes[leafId].alloc == true, "leaf node stays allocated after failed DeallocNode")
assert(ehp() == baseEhp)
local m4 = eng.mutate({ kind = "node", nodeId = leafId })
assert(not b.spec.nodes[leafId].alloc)
local origRestoreUndo = b.spec.RestoreUndoState
b.spec.RestoreUndoState = function(self, state)
	b.spec.RestoreUndoState = origRestoreUndo
	origRestoreUndo(self, state) -- restore partway then throw
	error("injected RestoreUndoState failure")
end
local ok4u, err4u = pcall(eng.restore, { token = m4.token })
assert(not ok4u and tostring(err4u):find("injected RestoreUndoState failure", 1, true))
assert(not b.spec.nodes[leafId].alloc, "leaf node stays deallocated after failed restore")
eng.restore({ token = m4.token })
assert(b.spec.nodes[leafId].alloc == true)
assert(ehp() == baseEhp)

-- 5. Item mutator throws partway inside SetSelItemId:
--    mutate rolls back slot; restore throwing partway rolls back to unequipped state.
local slotName
for _, name in ipairs({ "Gloves", "Boots", "Helmet", "Amulet", "Ring 1" }) do
	local s = b.itemsTab.slots[name]
	if s and s.selItemId and s.selItemId ~= 0 then slotName = name; break end
end
assert(slotName, "found equipped slot")
local slot = b.itemsTab.slots[slotName]
local origItemId = slot.selItemId
local origSetSel = slot.SetSelItemId
slot.SetSelItemId = function(self, id)
	slot.SetSelItemId = origSetSel
	origSetSel(self, id) -- mutate then throw
	error("injected SetSelItemId failure")
end
local ok5, err5 = pcall(eng.mutate, { kind = "item", slot = slotName })
assert(not ok5 and tostring(err5):find("injected SetSelItemId failure", 1, true))
assert(slot.selItemId == origItemId, "slot selItemId rolled back")
assert(b.itemsTab.activeItemSet[slotName].selItemId == origItemId, "activeItemSet selItemId rolled back")
assert(ehp() == baseEhp)
local m5 = eng.mutate({ kind = "item", slot = slotName })
assert(slot.selItemId == 0)
slot.SetSelItemId = function(self, id)
	slot.SetSelItemId = origSetSel
	origSetSel(self, id)
	error("injected SetSelItemId undo failure")
end
local ok5u, err5u = pcall(eng.restore, { token = m5.token })
assert(not ok5u and tostring(err5u):find("injected SetSelItemId undo failure", 1, true))
assert(slot.selItemId == 0, "slot stayed unequipped after failed restore")
eng.restore({ token = m5.token })
assert(slot.selItemId == origItemId)
assert(ehp() == baseEhp)

print("ATOMIC_OK")
`;
		const r = spawnSync(p.luajit, ["-e", luaScript], {
			cwd: p.cwd,
			input: xml,
			encoding: "utf8",
			timeout: 120_000,
		});
		expect(r.status, `stderr:\n${r.stderr}\nstdout:\n${r.stdout}`).toBe(0);
		expect(r.stdout.trim()).toBe("ATOMIC_OK");
	}, 120_000);

	test("[R-06] jewel-socket mutate/restore rollback restores spec.jewels and rebuilds cluster graphs", () => {
		const p = runtimePaths();
		const repoRoot = resolve(import.meta.dirname, "..", "..").replaceAll(
			"\\",
			"/",
		);
		const luaScript = `
package.path = "./?.lua;${p.pob2.replaceAll("\\", "/")}/runtime/lua/?.lua;${p.pob2.replaceAll("\\", "/")}/runtime/lua/?/init.lua;" .. package.path
package.cpath = "${p.bin.replaceAll("\\", "/")}/?.${process.platform === "win32" ? "dll" : "so"};${p.pob2.replaceAll("\\", "/")}/runtime/?.${process.platform === "win32" ? "dll" : "so"};" .. package.cpath
local headless = dofile("${repoRoot}/lua/vendor/headless.lua")
headless.loadApi()
function ConPrintf() end
function GetScriptPath() return "." end
function GetRuntimePath() return "${p.bin.replaceAll("\\", "/")}" end
function GetWorkDir() return "." end
function GetTime() return 0 end
headless.installCallbacks()
local startupErr = headless.start()
assert(not startupErr, tostring(startupErr))
dofile("${repoRoot}/lua/vendor/copytable.lua").install()
local mutateMod = dofile("${repoRoot}/lua/mutate.lua")

local mainObj = __mainObject__.main
local xml = io.read("*a")
mainObj:SetMode("BUILD", false, "f7guide", xml)
runCallback("OnFrame")
local b = mainObj.modes["BUILD"]

local eng = mutateMod.new({
	currentBuild = function() return mainObj.modes["BUILD"] end,
	recalc = function()
		b.buildFlag = true
		runCallback("OnFrame")
	end,
	getTime = GetTime,
	jsonNull = require("dkjson").null,
})

-- Probed on F7/guide: "Jewel 26178" (nodeId 26178, Kraken Glimmer) affects both TotalEHP and TotalDPS.
local slotName = "Jewel 26178"
local slot = assert(b.itemsTab.slots[slotName], "missing jewel slot " .. slotName)
local nodeId = assert(slot.nodeId, "expected jewel socket nodeId")
local origJewelId = slot.selItemId
assert(origJewelId and origJewelId ~= 0, "expected equipped jewel")
assert(b.spec.jewels[nodeId] == origJewelId, "spec.jewels matches slot")

local baseEhp = b.calcsTab.mainOutput.TotalEHP
local baseDps = b.calcsTab.mainOutput.TotalDPS

-- 1. Inject failure inside BuildClusterJewelGraphs during mutate (after SetSelItemId already wrote spec.jewels[nodeId] = 0).
local origBuildGraphs = b.spec.BuildClusterJewelGraphs
local rollbackRebuilds = 0
local jewelDuringRollbackRebuild
local failOnce = true
b.spec.BuildClusterJewelGraphs = function(self, ...)
	if failOnce then
		failOnce = false
		assert(self.jewels[nodeId] == 0, "SetSelItemId wrote spec.jewels[nodeId]=0 before throwing")
		error("injected BuildClusterJewelGraphs failure during mutate")
	end
	rollbackRebuilds = rollbackRebuilds + 1
	jewelDuringRollbackRebuild = self.jewels[nodeId]
	return origBuildGraphs(self, ...)
end

local ok1, err1 = pcall(eng.mutate, { kind = "item", slot = slotName })
b.spec.BuildClusterJewelGraphs = origBuildGraphs
assert(not ok1 and tostring(err1):find("injected BuildClusterJewelGraphs failure during mutate", 1, true))
assert(slot.selItemId == origJewelId, "slot.selItemId rolled back")
assert(b.spec.jewels[nodeId] == origJewelId, "spec.jewels[nodeId] rolled back, got " .. tostring(b.spec.jewels[nodeId]))
assert(rollbackRebuilds == 1, "rollback rebuilt cluster jewel graphs, count=" .. tostring(rollbackRebuilds))
assert(jewelDuringRollbackRebuild == origJewelId, "spec.jewels[nodeId] restored before BuildClusterJewelGraphs")
assert(b.calcsTab.mainOutput.TotalEHP == baseEhp, "TotalEHP unchanged after failed jewel mutate")
assert(b.calcsTab.mainOutput.TotalDPS == baseDps, "TotalDPS unchanged after failed jewel mutate")

-- 2. Valid jewel unequip moves both TotalEHP and TotalDPS.
local tok = eng.mutate({ kind = "item", slot = slotName })
assert(slot.selItemId == 0 and b.spec.jewels[nodeId] == 0)
local mutEhp = b.calcsTab.mainOutput.TotalEHP
local mutDps = b.calcsTab.mainOutput.TotalDPS
assert(mutEhp ~= baseEhp, "unequipping Jewel 26178 moved TotalEHP")
assert(mutDps ~= baseDps, "unequipping Jewel 26178 moved TotalDPS")

-- 3. Inject failure inside BuildClusterJewelGraphs during restore (after SetSelItemId wrote spec.jewels[nodeId] = origJewelId).
rollbackRebuilds = 0
jewelDuringRollbackRebuild = nil
failOnce = true
b.spec.BuildClusterJewelGraphs = function(self, ...)
	if failOnce then
		failOnce = false
		assert(self.jewels[nodeId] == origJewelId, "SetSelItemId wrote spec.jewels[nodeId]=orig before throwing")
		error("injected BuildClusterJewelGraphs failure during restore")
	end
	rollbackRebuilds = rollbackRebuilds + 1
	jewelDuringRollbackRebuild = self.jewels[nodeId]
	return origBuildGraphs(self, ...)
end

local ok2, err2 = pcall(eng.restore, { token = tok.token })
b.spec.BuildClusterJewelGraphs = origBuildGraphs
assert(not ok2 and tostring(err2):find("injected BuildClusterJewelGraphs failure during restore", 1, true))
assert(slot.selItemId == 0, "slot.selItemId stayed unequipped after failed restore")
assert(b.spec.jewels[nodeId] == 0, "spec.jewels[nodeId] rolled back to 0, got " .. tostring(b.spec.jewels[nodeId]))
assert(rollbackRebuilds == 1, "restore rollback rebuilt cluster jewel graphs, count=" .. tostring(rollbackRebuilds))
assert(jewelDuringRollbackRebuild == 0, "spec.jewels[nodeId] was 0 during restore rollback rebuild")
assert(b.calcsTab.mainOutput.TotalEHP == mutEhp, "TotalEHP stayed at mutated value after failed restore")
assert(b.calcsTab.mainOutput.TotalDPS == mutDps, "TotalDPS stayed at mutated value after failed restore")

-- 4. Token stayed open; retry restore succeeds and restores baseline.
eng.restore({ token = tok.token })
assert(slot.selItemId == origJewelId and b.spec.jewels[nodeId] == origJewelId)
assert(b.calcsTab.mainOutput.TotalEHP == baseEhp)
assert(b.calcsTab.mainOutput.TotalDPS == baseDps)

print("JEWEL_ROLLBACK_OK")
`;
		const r = spawnSync(p.luajit, ["-e", luaScript], {
			cwd: p.cwd,
			input: f7Guide,
			encoding: "utf8",
			timeout: 120_000,
		});
		expect(r.status, `stderr:\n${r.stderr}\nstdout:\n${r.stdout}`).toBe(0);
		expect(r.stdout.trim()).toBe("JEWEL_ROLLBACK_OK");
	}, 120_000);

	test("[R-06] rollback failure reports rollbackFailed error data and marks host dirty", async () => {
		const p = runtimePaths();
		const realBridge = p.bridge.replaceAll("\\", "/");
		const cacheRoot = join(resolve(import.meta.dirname, "..", ".."), ".cache");
		mkdirSync(cacheRoot, { recursive: true });
		const tmpDir = mkdtempSync(join(cacheRoot, "r06-rollback-"));
		const shimPath = join(tmpDir, "fault-bridge.lua");
		// Wraps real lua/bridge.lua and injects a primary+rollback throw once on node mutate,
		// and a recalc-during-rollback throw once on config mutate.
		const shimLua = `
local realBridge = "${realBridge}"
arg[0] = realBridge
local origDofile = dofile
function dofile(path, ...)
	local res = origDofile(path, ...)
	if type(path) == "string" and path:sub(-10) == "mutate.lua" then
		local origNew = res.new
		res.new = function(deps)
			local failRollbackRecalc = false
			local origRecalc = deps.recalc
			deps = {
				currentBuild = deps.currentBuild,
				getTime = deps.getTime,
				jsonNull = deps.jsonNull,
				recalc = function(...)
					if failRollbackRecalc then
						failRollbackRecalc = false
						error("injected rollback recalc failure")
					end
					return origRecalc(...)
				end,
			}
			local eng = origNew(deps)
			local armedNode = true
			local armedConfig = true
			local origMutate = eng.mutate
			eng.mutate = function(params)
				local b = deps.currentBuild()
				if armedNode and params.kind == "node" then
					armedNode = false
					local origDealloc = b.spec.DeallocNode
					b.spec.DeallocNode = function(self, node)
						b.spec.DeallocNode = origDealloc
						origDealloc(self, node)
						error("injected DeallocNode primary failure")
					end
					local origRestoreUndo = b.spec.RestoreUndoState
					b.spec.RestoreUndoState = function(self, state)
						b.spec.RestoreUndoState = origRestoreUndo
						error("injected RestoreUndoState rollback failure")
					end
				elseif armedConfig and params.kind == "config" and params.key == "presetBossSkills" then
					armedConfig = false
					failRollbackRecalc = true
				end
				return origMutate(params)
			end
			return eng
		end
	end
	return res
end
return origDofile(realBridge)
`;
		writeFileSync(shimPath, shimLua, "utf8");
		let faultHost: EngineHost | undefined;
		try {
			bridgeOverride.path = shimPath;
			faultHost = new EngineHost();

			const loaded = await faultHost.call<{ buildId: number }>("load", {
				xml: f5User,
			});
			const baseFacts = await faultHost.call<BuildFactsWithConfig>("facts", {
				buildId: loaded.buildId,
			});
			const baseCalc = (
				await faultHost.call<{ output: Output }>("calc", {
					buildId: loaded.buildId,
					keys: ["TotalEHP", "TotalDPS"],
				})
			).output;
			const targets = await faultHost.call<{
				node: { nodeId: number };
			}>("targets", { buildId: loaded.buildId });

			const loadsBefore = faultHost.stdoutLines.filter((l) =>
				l.includes('"active"'),
			).length;

			// Case 1: rollback() itself throws during node mutate -> JSON-RPC error includes rollbackFailed data.
			const err1 = await faultHost
				.call("mutate", {
					buildId: loaded.buildId,
					kind: "node",
					nodeId: targets.node.nodeId,
				})
				.then(
					() => null,
					(e: unknown) => e,
				);
			expect(err1).toBeInstanceOf(EngineError);
			const ee1 = err1 as EngineError;
			expect(ee1.code).toBe(-32000);
			expect(ee1.message).toMatch(/injected DeallocNode primary failure/);
			expect(ee1.data).toEqual({
				rollbackFailed: true,
				rollbackError: expect.stringContaining(
					"injected RestoreUndoState rollback failure",
				),
			});

			// Host marked build dirty; next buildId call must reload cleanly and restore the deallocated node.
			const afterCalc = (
				await faultHost.call<{ output: Output }>("calc", {
					buildId: loaded.buildId,
					keys: ["TotalEHP", "TotalDPS"],
				})
			).output;
			const afterFacts = await faultHost.call<BuildFactsWithConfig>("facts", {
				buildId: loaded.buildId,
			});
			const loadsAfter1 = faultHost.stdoutLines.filter((l) =>
				l.includes('"active"'),
			).length;
			expect(loadsAfter1).toBe(loadsBefore + 1);
			expect(afterCalc).toEqual(baseCalc);
			expect(afterFacts).toEqual(baseFacts);

			// Case 2: rollback succeeds, but rollback recalc throws -> also reports rollbackFailed and triggers reload.
			const err2 = await faultHost
				.call("mutate", {
					buildId: loaded.buildId,
					kind: "config",
					key: "presetBossSkills",
					value: "NonexistentBossSkill",
				})
				.then(
					() => null,
					(e: unknown) => e,
				);
			expect(err2).toBeInstanceOf(EngineError);
			const ee2 = err2 as EngineError;
			expect(ee2.code).toBe(-32000);
			expect(ee2.data).toEqual({
				rollbackFailed: true,
				rollbackError: expect.stringContaining(
					"injected rollback recalc failure",
				),
			});

			const afterCalc2 = (
				await faultHost.call<{ output: Output }>("calc", {
					buildId: loaded.buildId,
					keys: ["TotalEHP", "TotalDPS"],
				})
			).output;
			const loadsAfter2 = faultHost.stdoutLines.filter((l) =>
				l.includes('"active"'),
			).length;
			expect(loadsAfter2).toBe(loadsAfter1 + 1);
			expect(afterCalc2).toEqual(baseCalc);
		} finally {
			bridgeOverride.path = undefined;
			await faultHost?.shutdown();
			rmSync(tmpDir, { recursive: true, force: true });
		}
	}, 120_000);
});
