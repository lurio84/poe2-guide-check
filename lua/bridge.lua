-- poe2-guide-check engine host (R-04a). Own wrapper; the PoB2-derived boot steps live in vendor/headless.lua.
-- Run with cwd = <pob2>/src:  luajit.exe <repo>/lua/bridge.lua <pob2Root> <runtimeDir>
-- Protocol: newline-delimited JSON-RPC 2.0 on stdin/stdout. Nothing else may reach stdout.

local hasFfi, ffi = pcall(require, "ffi")
-- PoB2-derived boot steps (MIT), loaded by path because cwd is <pob2>/src.
local headless = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/vendor/headless.lua")
local facts = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/facts.lua")
local mutateMod = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/mutate.lua")
local configSignals = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/config-signals.lua")
local compareCandidates = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/vendor/compare-candidates.lua")
local buildFile = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/build-file.lua")
local skillName = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/skill-name.lua")
local pobPatches = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/pob-patches.lua")
local usable = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/usable.lua")
local pathNodes = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/path-nodes.lua")
local resistLoss = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/resist-loss.lua")
local conditionCheck = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/condition-check.lua")
local powerRows = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/power-rows.lua")

local POB_ROOT = assert(arg[1], "usage: bridge.lua <pob2Root> <runtimeDir>")
local RUNTIME = assert(arg[2], "usage: bridge.lua <pob2Root> <runtimeDir>")

-- 1. Clean stdout: keep a private handle for the protocol, send everything else to stderr.
local protoOut = io.stdout
local stderr = io.stderr
function print(...)
	local n = select("#", ...)
	local parts = {}
	for i = 1, n do parts[i] = tostring((select(i, ...))) end
	stderr:write(table.concat(parts, "\t"), "\n")
end
io.write = function(...) return stderr:write(...) end
io.stdout = stderr
io.output(stderr)

-- 2. Module search paths: PoB2's src, its runtime/lua, and the runtime DLL dir.
package.path = "./?.lua;" .. POB_ROOT .. "/runtime/lua/?.lua;" .. POB_ROOT .. "/runtime/lua/?/init.lua;" .. package.path
-- C modules are .dll on Windows and .so elsewhere (Linux runtime: scripts/build-runtime-linux.sh).
local CMOD = (hasFfi and ffi.os == "Windows") and "dll" or "so"
package.cpath = RUNTIME .. "/?." .. CMOD .. ";" .. POB_ROOT .. "/runtime/?." .. CMOD .. ";" .. package.cpath

headless.loadApi()

function ConPrintf(fmt, ...) stderr:write(string.format(fmt, ...), "\n") end
function GetScriptPath() return "." end
function GetRuntimePath() return RUNTIME end
function GetWorkDir() return "." end

-- 3. Clock.
if hasFfi and ffi.os == "Windows" then
	-- QueryPerformanceCounter: GetTickCount64 ticks in ~15.6 ms steps, too coarse for R-06 timings.
	ffi.cdef[[ int QueryPerformanceCounter(int64_t *c); int QueryPerformanceFrequency(int64_t *f); ]]
	local qpc, qpf = ffi.new("int64_t[1]"), ffi.new("int64_t[1]")
	ffi.C.QueryPerformanceFrequency(qpf)
	local freq = tonumber(qpf[0])
	function GetTime()
		ffi.C.QueryPerformanceCounter(qpc)
		return tonumber(qpc[0]) * 1000 / freq
	end
else
	function GetTime() return math.floor(os.clock() * 1000) end
end

-- 4. Inflate/Deflate via zlib FFI (PoB2's stubs return ""; at 601768b only code import and the unused
--    timeless-jewel LUT loader call Inflate, but R-04a requires a working pair).
local inflateCalls = 0
if hasFfi then
	ffi.cdef[[
typedef struct z_stream_s {
	const unsigned char *next_in; unsigned int avail_in; unsigned long total_in;
	unsigned char *next_out; unsigned int avail_out; unsigned long total_out;
	const char *msg; void *state; void *zalloc; void *zfree; void *opaque;
	int data_type; unsigned long adler; unsigned long reserved;
} z_stream;
const char *zlibVersion(void);
int deflateInit2_(z_stream *strm, int level, int method, int windowBits, int memLevel, int strategy, const char *version, int stream_size);
int deflate(z_stream *strm, int flush);
int deflateEnd(z_stream *strm);
int inflateInit2_(z_stream *strm, int windowBits, const char *version, int stream_size);
int inflate(z_stream *strm, int flush);
int inflateEnd(z_stream *strm);
]]
	-- Linux: the runtime soname, since servers without zlib1g-dev have no libz.so dev symlink.
	local zlib = ffi.load(ffi.os == "Windows" and (POB_ROOT .. "/runtime/zlib1.dll") or (ffi.os == "Linux" and "libz.so.1") or "z")
	local Z_OK, Z_STREAM_END, Z_FINISH, Z_NO_FLUSH = 0, 1, 4, 0
	local CHUNK = 65536

	local function zstream(data)
		local strm = ffi.new("z_stream")
		strm.next_in = data
		strm.avail_in = #data
		return strm
	end

	local function pump(strm, step)
		local out = {}
		local buf = ffi.new("unsigned char[?]", CHUNK)
		repeat
			strm.next_out = buf
			strm.avail_out = CHUNK
			local ret = step(strm)
			if ret ~= Z_OK and ret ~= Z_STREAM_END then
				return nil, "zlib error " .. ret .. (strm.msg ~= nil and (": " .. ffi.string(strm.msg)) or "")
			end
			out[#out + 1] = ffi.string(buf, CHUNK - strm.avail_out)
		until ret == Z_STREAM_END
		return table.concat(out)
	end

	function Deflate(data, isGzip)
		local strm = zstream(data)
		-- windowBits 15 = zlib header, 31 = gzip header
		if zlib.deflateInit2_(strm, 9, 8, isGzip and 31 or 15, 8, 0, zlib.zlibVersion(), ffi.sizeof(strm)) ~= Z_OK then
			return nil, "deflateInit failed"
		end
		local res, err = pump(strm, function(s) return zlib.deflate(s, Z_FINISH) end)
		zlib.deflateEnd(strm)
		return res, err
	end

	function Inflate(data)
		inflateCalls = inflateCalls + 1
		local strm = zstream(data)
		-- windowBits 47 = auto-detect zlib or gzip header
		if zlib.inflateInit2_(strm, 47, zlib.zlibVersion(), ffi.sizeof(strm)) ~= Z_OK then
			return nil, "inflateInit failed"
		end
		-- Truncated input ends in Z_BUF_ERROR, which pump reports as an error.
		local res, err = pump(strm, function(s) return zlib.inflate(s, Z_NO_FLUSH) end)
		local trailing = strm.avail_in
		zlib.inflateEnd(strm)
		-- A share code is exactly one stream: bytes after its end mean a corrupt or concatenated code.
		if res and trailing > 0 then return nil, "trailing data after zlib stream (" .. trailing .. " bytes)" end
		return res, err
	end
else
	local wzlib = require("poe2gc_zlib")
	function Deflate(data, isGzip)
		return wzlib.deflate(data, isGzip)
	end
	function Inflate(data)
		inflateCalls = inflateCalls + 1
		return wzlib.inflate(data)
	end
end

-- 5. Callbacks and PoB2 startup.
headless.installCallbacks()

local json = require("dkjson")

local function send(obj)
	protoOut:write(json.encode(obj), "\n")
	protoOut:flush()
end

-- PoB2 source patches (R-04a-patch): registered before PoB loads Modules/Calcs.lua; a mismatch is fatal.
local okPatches, appliedPatches = pcall(pobPatches.install)
if not okPatches then
	send({ jsonrpc = "2.0", method = "fatal", params = { message = tostring(appliedPatches) } })
	os.exit(2)
end

local startupError = headless.start()
if startupError then
	-- Startup failed: report on the protocol and exit (HeadlessWrapper blocks on io.read here).
	send({ jsonrpc = "2.0", method = "fatal", params = { message = tostring(startupError) } })
	os.exit(2)
end

-- PoB2 copyTableSafe pollutes the shared tree nodes (see vendor/copytable.lua).
dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/vendor/copytable.lua").install()

-- PoB2's data gives a support skill no `skillTypes`, and CalcSetup.lua:2067 (fe64d19) indexes them when it makes the
-- group of a skill an item grants; one item line can grant a support ("Grants Skill: Level 20 Elemental Discharge"), and
-- PoB2 then stops. An empty list says the same: no type (R-08-granted item 9).
for _, skill in pairs(data.skills) do
	skill.skillTypes = skill.skillTypes or {}
end

local mainObj = __mainObject__.main

local function currentBuild() return mainObj.modes["BUILD"] end

-- 6. Methods (H0 subset; the full R-04b table comes in H1).
local methods = {}

function methods.ping() return { pong = true, pob = POB_ROOT } end

function methods.stats()
	local uniqueCount = 0
	for _, list in pairs(mainObj.uniqueDB and mainObj.uniqueDB.list or {}) do
		if type(list) == "table" then uniqueCount = uniqueCount + 1 end
	end
	return {
		inflateCalls = inflateCalls,
		loadItemsPending = mainObj.onFrameFuncs ~= nil and mainObj.onFrameFuncs["LoadItems"] ~= nil,
		uniqueDBLoading = mainObj.uniqueDB ~= nil and mainObj.uniqueDB.loading ~= nil,
		uniqueCount = uniqueCount,
		patches = appliedPatches,
	}
end

function methods.selftest()
	local sample = string.rep("poe2-guide-check ", 500)
	local z = Deflate(sample)
	local back = Inflate(z)
	local gz = Deflate(sample, true)
	local trailing = Inflate(z .. "garbage") == nil and Inflate(gz .. "x") == nil
	-- Cut inside the deflate data, not only the 4-byte adler32 trailer.
	local truncated = Inflate(z:sub(1, #z - 4)) == nil and Inflate(z:sub(1, math.floor(#z / 2))) == nil
		and Inflate("") == nil
	return {
		inflateRoundTrip = (back == sample),
		compressedBytes = #z,
		inflateRoundTripGzip = (Inflate(gz) == sample),
		inflateRejectsTrailing = trailing,
		inflateRejectsTruncated = truncated,
	}
end

-- PoB2 catches an error in its frame, keeps it as a prompt (launch:ShowErrMsg) and leaves the old numbers in place:
-- without raising it here, a calculation that crashed reads as "no change" (R-08-recover).
local function runFrame()
	runCallback("OnFrame")
	local prompt = __mainObject__.promptMsg
	if not prompt then return end
	__mainObject__.promptMsg = nil
	error(tostring(prompt):match("In 'OnFrame': ([^\n]+)") or tostring(prompt), 0)
end

local function recalc()
	local b = currentBuild()
	b.buildFlag = true
	local t0 = GetTime()
	runFrame()
	return GetTime() - t0
end

local function newMutateEngine(recalcFn)
	return mutateMod.new({
		currentBuild = currentBuild,
		recalc = recalcFn,
		getTime = function() return GetTime() end,
		jsonNull = json.null,
	})
end

local mutateEngine = newMutateEngine(recalc)

local function resolveSet(tbl, raw, kind)
	-- Ids cross JSON as strings ("1") or numbers (1); both must reach the integer key PoB2 uses.
	local id
	if type(raw) == "number" then
		if raw == math.floor(raw) and raw >= 0 and raw < 2 ^ 31 then id = raw end
	elseif type(raw) == "string" and raw:match("^%d+$") then
		local n = tonumber(raw, 10)
		if n and tostring(n) == raw then id = n end
	end
	if id and tbl[id] then return id end
	local avail = {}
	for k in pairs(tbl) do
		if type(k) == "number" then avail[#avail + 1] = k end
	end
	table.sort(avail)
	for i, k in ipairs(avail) do avail[i] = tostring(k) end
	error("no " .. kind .. " with id " .. tostring(raw) .. " (available: " .. table.concat(avail, ", ") .. ")")
end

-- Defined with the mainSkill method below; declared here so load and loopMeasure's slotsets can read it.
local readMainSkill

function methods.load(p)
	mutateEngine.clear() -- undo closures point at the previous build
	__mainObject__.promptMsg = nil -- a failed load must not poison later loads
	if GlobalCache and GlobalCache.cachedData then wipeGlobalCache() end
	mainObj:SetMode("BUILD", false, p.name or "", p.xml)
	runCallback("OnFrame")
	if __mainObject__.promptMsg then error(tostring(__mainObject__.promptMsg)) end
	local b = currentBuild()
	if not b then error("build failed to load") end
	if p.sets then
		local switched = false
		if p.sets.specId ~= nil then
			local id = resolveSet(b.treeTab.specList, p.sets.specId, "passive tree")
			b.treeTab:SetActiveSpec(id, true)
			switched = true
		end
		if p.sets.skillSetId ~= nil then
			local id = resolveSet(b.skillsTab.skillSets, p.sets.skillSetId, "skill set")
			b.skillsTab:SetActiveSkillSet(id, true)
			switched = true
		end
		if p.sets.itemSetId ~= nil then
			local id = resolveSet(b.itemsTab.itemSets, p.sets.itemSetId, "item set")
			b.itemsTab:SetActiveItemSet(id, true)
			switched = true
		end
		if p.sets.configSetId ~= nil then
			local id = resolveSet(b.configTab.configSets, p.sets.configSetId, "config set")
			b.configTab:SetActiveConfigSet(id, false, true)
			switched = true
		end
		if switched then
			b.buildFlag = true
			runFrame()
		end
	end
	-- R-17w: the main skill the player picked, set as PoB's two dropdowns do. The name guards the indices.
	if p.main then
		local group = assert(b.skillsTab.socketGroupList[p.main.group], "no socket group " .. tostring(p.main.group))
		b.mainSocketGroup = p.main.group
		group.mainActiveSkill = p.main.skill
		b.buildFlag = true
		runFrame()
		local gem = readMainSkill(b).gem
		assert(gem == p.main.name, "the picked main skill is " .. tostring(p.main.name) .. ", PoB computes " .. tostring(gem))
	end
	-- R-35: saved passives of the selected Spec that PoB left unallocated on load (read by facts.loadCheck).
	b.poe2gcUnallocatedPassives = facts.unallocatedPassives(b, p.xml)
	return {
		ok = b ~= nil and b.calcsTab ~= nil,
		level = b.characterLevel, -- as PoB2's level box shows it: of an auto-level build, after calculating (R-06-auto-level)
		active = {
			specId = tostring(b.treeTab.activeSpec or 1),
			skillSetId = tostring(b.skillsTab.activeSkillSetId or 1),
			itemSetId = tostring(b.itemsTab.activeItemSetId or 1),
			configSetId = tostring(b.configTab.activeConfigSetId or 1),
		},
	}
end

local function finite(v) return type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge end

-- Top-level numbers only, or (nested) every finite number reachable through tables, keyed by
-- dotted path (Minion.TotalDPS, SkillDPS.1.dps). Each table is visited once, so shared or
-- cyclic references neither loop nor repeat; keys are walked in sorted order so a shared table
-- always gets the same path, even after a recalc rebuilds the tables.
local function numericOutput(out, nested)
	local res, seen = {}, {}
	local function walk(t, prefix)
		seen[t] = true
		local keys = {}
		for k in pairs(t) do keys[#keys + 1] = k end
		table.sort(keys, function(a, b)
			local ta, tb = type(a), type(b)
			if ta ~= tb then return ta < tb end
			if ta == "number" or ta == "string" then return a < b end
			return tostring(a) < tostring(b)
		end)
		for _, k in ipairs(keys) do
			local v = t[k]
			local key = prefix .. tostring(k)
			if finite(v) then
				res[key] = v
			elseif nested and type(v) == "table" and not seen[v] then
				walk(v, key .. ".")
			end
		end
	end
	walk(out, "")
	return res
end

local function outputKey(out, k)
	local v = out[k]
	if v ~= nil then return v end
	if type(k) == "string" and k:find(".", 1, true) then
		local cur = out
		for part in k:gmatch("[^.]+") do
			if type(cur) ~= "table" then return nil end
			cur = cur[part]
		end
		return finite(cur) and cur or nil
	end
	return nil
end

-- R-11i: what a cull multiplier adds to CombinedDPS and to FullDPS; PoB2 leaves both out of its stat list. The
-- first is a calc output, player plus minion like the others. The second is only a line of the Full DPS skill
-- list (Calcs.lua, end of calcFullDPS), so PoB2's own reader gets a case for it; every other stat reads as
-- before. Its `stat` makes the callers calculate Full DPS.
local CULLING_STATS = {
	CullingDPS = { stat = "CullingDPS", label = "Culling DPS" },
	FullCullingDPS = { stat = "FullDPS", label = "Full Culling DPS", cullingPart = true },
	-- CombinedDPS without its other multiplier, for the Life enemies have reserved; Full DPS has none.
	UnreservedDPS = { stat = "CombinedDPS", label = "Combined DPS, no Life reserved", unreserved = true },
}
local getFromOutput = data.powerStatList.GetFromOutput
function data.powerStatList.GetFromOutput(output, stat, ...)
	if stat.unreserved then
		local minion = output.Minion or {}
		return (output.CombinedDPS or 0) / (output.ReservationDpsMultiplier or 1)
			+ (minion.CombinedDPS or 0) / (minion.ReservationDpsMultiplier or 1)
	end
	if not stat.cullingPart then return getFromOutput(output, stat, ...) end
	local skills = output.SkillDPS or {}
	-- Without a skill in it, Full DPS reads as CombinedDPS (GetFromOutput), so its part does too.
	if #skills == 0 then return getFromOutput(output, CULLING_STATS.CullingDPS) end
	for _, skill in ipairs(skills) do
		if skill.name == "Full Culling DPS" then return skill.dps end
	end
	return 0
end

local function countsFullDPS(out)
	return out.SkillDPS ~= nil and #out.SkillDPS > 0
end

-- `useFullDPS`: whether FullDPS counts, when that was decided on another output (R-08-full-dps); else on `out`.
local function sidebarPowerValue(out, stat, useFullDPS)
	if useFullDPS == nil then useFullDPS = countsFullDPS(out) end
	-- calcs.buildOutput sets mainOutput.FullDPS = 0 even with no FullDPS skills, whereas
	-- getMiscCalculator leaves calcBase.FullDPS nil so GetFromOutput falls back to CombinedDPS.
	if stat.stat == "FullDPS" and not useFullDPS then
		if stat.cullingPart then return getFromOutput(out, CULLING_STATS.CullingDPS) end
		return (out.CombinedDPS or 0) + (out.Minion and out.Minion.CombinedDPS or 0)
	end
	if stat.cullingPart and not countsFullDPS(out) then return 0 end
	return data.powerStatList.GetFromOutput(out, stat)
end

-- A PoB2 power stat by name, or one of CULLING_STATS.
local function powerStat(name)
	if CULLING_STATS[name] then return CULLING_STATS[name] end
	for _, s in ipairs(data.powerStatList) do
		if s.stat == name then return s end
	end
end

-- The named power stats as the ranked rows read them, and the ones whose value is not finite: JSON has no
-- such number, so they read 0 here (as in mainSkill) and are listed (R-17t).
local function sidebarValues(out, names)
	local values, infinite = {}, {}
	for _, name in ipairs(names) do
		local stat = powerStat(name)
		assert(stat, "unknown power stat " .. tostring(name))
		local v = sidebarPowerValue(out, stat)
		values[name] = finite(v) and v or 0
		if not finite(v) then infinite[#infinite + 1] = name end
	end
	return values, setmetatable(infinite, { __jsontype = "array" })
end

-- `sidebar` (R-17p): DPS power stats to return as the ranked rows read them, so the profiles use the
-- same function; `infinite` lists the ones that are not finite. No recalculation.
function methods.calc(p)
	local b = currentBuild()
	local out = b.calcsTab.mainOutput
	local res = { output = numericOutput(out, p and p.nested) }
	if p and p.keys then
		res.output = {}
		for _, k in ipairs(p.keys) do res.output[k] = outputKey(out, k) end
	end
	if p and p.sidebar then
		res.sidebar, res.infinite = sidebarValues(out, p.sidebar)
	end
	return res
end

-- Mutate / restore (R-06): implemented atomically with LIFO tokens in lua/mutate.lua.
function methods.mutate(p) return mutateEngine.mutate(p) end
function methods.restore(p) return mutateEngine.restore(p) end

-- Lists candidate targets for R-06 so tests need no hard-coded ids.
function methods.targets()
	local b = currentBuild()
	local res = {}
	local main = b.skillsTab.socketGroupList[b.mainSocketGroup]
	if main and #main.gemList >= 2 then res.gem = { group = b.mainSocketGroup, gem = 2 } end
	local leaf
	for id, node in pairs(b.spec.allocNodes) do
		if #node.depends == 1 and not node.ascendancyName and (node.type == "Normal" or node.type == "Notable")
			and (node.allocMode or 0) == 0 and not b.spec.jewels[id] then
			if not leaf or id < leaf then leaf = id end
		end
	end
	res.node = leaf and { nodeId = leaf } or nil
	for _, name in ipairs({ "Gloves", "Boots", "Helmet", "Amulet", "Ring 1" }) do
		local slot = b.itemsTab.slots[name]
		if slot and slot.selItemId and slot.selItemId ~= 0 then
			res.item = { slot = name }
			break
		end
	end
	-- Boss tier always moves enemy stats, so the mutation is never a no-op (default is Pinnacle).
	res.config = { key = "enemyIsBoss", value = b.configTab.input.enemyIsBoss == "None" and "Uber" or "None" }
	return res
end

-- R-05: sidebar strings formatted by PoB2's own FormatStat (separators follow PoB's main settings).
function methods.display(p)
	local b = currentBuild()
	local out = b.calcsTab.mainOutput
	local res = {}
	for _, key in ipairs(p.keys) do
		for _, sd in ipairs(b.displayStats) do
			if sd.stat == key and out[key] ~= nil then
				res[key] = StripEscapes(b:FormatStat(sd, out[key]))
				break
			end
		end
	end
	return { strings = res, thousandsSeparator = mainObj.thousandsSeparator, decimalSeparator = mainObj.decimalSeparator }
end

local function assertBaselineMatches(label, expected, actual)
	if expected == actual then return end
	local denom = math.max(math.abs(expected), math.abs(actual))
	if not (denom > 0 and math.abs(actual - expected) <= 1e-9 * denom) then
		error(string.format("comparePower baseline mismatch for %s: expected=%s actual=%s", label, tostring(expected), tostring(actual)))
	end
end

local function assertWithinRel(label, expected, actual, relTol)
	if expected == actual then return end
	local denom = math.max(math.abs(expected), math.abs(actual))
	if not (denom > 0 and math.abs(actual - expected) <= relTol * denom) then
		error(string.format("loopMeasure restore mismatch for %s: expected=%s actual=%s", label, tostring(expected), tostring(actual)))
	end
end

-- `read(set)` for the loaded build in each weapon set its main skill can use, under its current config. The first
-- result is of the set PoB computes with now (mainEnv.weaponSet), returned as `saved`; the other set is reached the
-- way PoB2's swap buttons do (mutate kind "weaponSet"). A main group usable in one set only cannot leave it, so the
-- flip lands on the saved set again and only that set is read.
local function readEachWeaponSet(b, read)
	local function set()
		local env = b.calcsTab.mainEnv
		return env and env.weaponSet or 1
	end
	local saved = set()
	local allow3 = b.itemsTab and b.itemsTab.GetWeaponSetCount and b.itemsTab:GetWeaponSetCount() == 3
	assert(saved == 1 or saved == 2 or (saved == 3 and allow3), "unsupported weapon set " .. tostring(saved))
	local ehpStat = { stat = "TotalEHP" }
	local savedEhp = sidebarPowerValue(b.calcsTab.mainOutput, ehpStat)
	local results = { read(saved) }
	local flip = b.itemsTab.activeItemSet.weaponSet == 2 and 1 or 2
	local t = mutateEngine.mutate({ kind = "weaponSet", set = flip })
	local ok, err = pcall(function()
		local other = set()
		if other ~= saved and (other == 1 or other == 2) then results[2] = read(other) end
	end)
	mutateEngine.restore({ token = t.token })
	if not ok then error(err, 0) end
	assert(set() == saved, "the weapon set did not come back")
	assertWithinRel("TotalEHP", savedEhp, sidebarPowerValue(b.calcsTab.mainOutput, ehpStat), 1e-9)
	return saved, setmetatable(results, { __jsontype = "array" })
end

-- R-17k: TotalEHP of the loaded build in each weapon set.
function methods.weaponSetEhp()
	local b = currentBuild()
	local saved, ehp = readEachWeaponSet(b, function(set)
		return { set = set, TotalEHP = sidebarPowerValue(b.calcsTab.mainOutput, { stat = "TotalEHP" }) }
	end)
	return { saved = saved, ehp = ehp }
end

local function loopPct(impact, base)
	if impact == 0 or base == 0 then return 0 end
	return (impact / math.abs(base)) * 100
end

local function snapshotBuildState(b)
	local itemIds = {}
	for id in pairs(b.itemsTab.items or {}) do
		itemIds[id] = true
	end
	local slots = {}
	for name, slot in pairs(b.itemsTab.slots or {}) do
		slots[name] = slot.selItemId
	end
	local groups = {}
	for i, g in ipairs(b.skillsTab.socketGroupList or {}) do
		local gems = {}
		for j, gem in ipairs(g.gemList or {}) do
			gems[j] = {
				nameSpec = gem.nameSpec,
				skillId = gem.skillId,
				level = gem.level,
				corruptLevel = gem.corruptLevel,
				quality = gem.quality,
				enabled = gem.enabled,
			}
		end
		groups[i] = {
			enabled = g.enabled,
			slot = g.slot,
			set1 = g.set1,
			set2 = g.set2,
			set3 = g.set3,
			gems = gems,
		}
	end
	return { itemIds = itemIds, slots = slots, groups = groups }
end

local function assertItemsAndGroupsUnchanged(b, expected)
	local actualItems = b.itemsTab.items or {}
	local count = 0
	for id in pairs(actualItems) do
		if not expected.itemIds[id] then
			error("loopMeasure leaked item id " .. tostring(id))
		end
		count = count + 1
	end
	local expectedCount = 0
	for id in pairs(expected.itemIds) do
		if actualItems[id] == nil then
			error("loopMeasure removed item id " .. tostring(id))
		end
		expectedCount = expectedCount + 1
	end
	if count ~= expectedCount then
		error(string.format("loopMeasure changed item count: expected=%d actual=%d", expectedCount, count))
	end

	local actualSlots = b.itemsTab.slots or {}
	local slotNames = {}
	for name in pairs(expected.slots) do slotNames[#slotNames + 1] = name end
	for name in pairs(actualSlots) do
		if expected.slots[name] == nil then slotNames[#slotNames + 1] = name end
	end
	table.sort(slotNames)
	for _, name in ipairs(slotNames) do
		local expId = expected.slots[name]
		local actSlot = actualSlots[name]
		local actId = actSlot and actSlot.selItemId or nil
		if actId ~= expId then
			error(string.format("loopMeasure changed slot %s selItemId: expected=%s actual=%s",
				tostring(name), tostring(expId), tostring(actId)))
		end
	end

	local actualGroups = b.skillsTab.socketGroupList or {}
	if #actualGroups ~= #expected.groups then
		error(string.format("loopMeasure changed socket group count: expected=%d actual=%d",
			#expected.groups, #actualGroups))
	end
	local groupFields = { "enabled", "slot", "set1", "set2", "set3" }
	local gemFields = { "nameSpec", "skillId", "level", "corruptLevel", "quality", "enabled" }
	for i, expG in ipairs(expected.groups) do
		local actG = actualGroups[i]
		for _, f in ipairs(groupFields) do
			if actG[f] ~= expG[f] then
				error(string.format("loopMeasure changed group %d %s: expected=%s actual=%s",
					i, f, tostring(expG[f]), tostring(actG[f])))
			end
		end
		local actGems = actG.gemList or {}
		if #actGems ~= #expG.gems then
			error(string.format("loopMeasure changed group %d gem count: expected=%d actual=%d",
				i, #expG.gems, #actGems))
		end
		for j, expGem in ipairs(expG.gems) do
			local actGem = actGems[j]
			for _, f in ipairs(gemFields) do
				if actGem[f] ~= expGem[f] then
					error(string.format("loopMeasure changed group %d gem %d %s: expected=%s actual=%s",
						i, j, f, tostring(expGem[f]), tostring(actGem[f])))
				end
			end
		end
	end
end

-- R-08-choice: the allocated nodes (with weapon set), saved choices, main group and remembered granted
-- groups as one sorted text, to prove a choice switch left nothing behind.
local function choiceStateText(b)
	local out = { "main " .. tostring(b.mainSocketGroup) }
	for id, node in pairs(b.spec.allocNodes) do
		out[#out + 1] = "node " .. tostring(id) .. " " .. tostring(node.allocMode or 0) .. " " .. tostring(node.dn)
	end
	for id, o in pairs(b.spec.hashOverrides) do
		out[#out + 1] = "override " .. tostring(id) .. " " .. tostring(o.variantEffectId or o.dn)
	end
	for key, g in pairs(b.skillsTab.skillSets[b.skillsTab.activeSkillSetId].removedSocketGroupList) do
		out[#out + 1] = "removed " .. key .. " " .. #g.gemList
	end
	table.sort(out)
	return table.concat(out, "\n")
end

-- R-09c2: apply realistic config to a freshly-imported compare entry (no Rebuild needed:
-- ComparePowerBuilder reads entry.configTab.input directly). R-09q: the guide's realistic profile
-- also holds the fixed quest nodes of a 1_0 tree, allocated on entry.spec (the builders read
-- entry.spec.allocNodes), as the user build gets them from configBatch questNodes.
local function applyGuideConfig(entry, guideConfig)
	if guideConfig == nil or guideConfig == json.null then return end
	assert(type(guideConfig) == "table", "guideConfig must be a table")
	local entries = {}
	for k, v in pairs(guideConfig) do
		assert(type(k) == "string", "guideConfig key must be a string")
		local val = v
		if val == json.null then val = nil end
		entries[#entries + 1] = { key = k, val = val }
	end
	table.sort(entries, function(a, c) return a.key < c.key end)
	mutateMod.applyConfigState(entry, {
		entries = entries,
		reset = true,
		questNodes = true,
		customMods = {},
		toggleAll = true,
	})
end

-- R-07: puts each guide charm and jewel where TypeScript compares it (`moves`, src/diff/placement.ts: { from, to };
-- without `to` it is left out). Only the picks ComparePowerBuilder reads change; the entry is never recalculated.
local function movePicks(moves, read, write)
	local picks = {}
	for i, m in ipairs(moves or {}) do
		picks[i] = read(m.from)
		write(m.from, nil)
	end
	for i, m in ipairs(moves or {}) do
		if m.to ~= nil and m.to ~= json.null then write(m.to, picks[i]) end
	end
end

local function placeGuideItems(entry, place)
	if place == nil or place == json.null then return end
	local slots, jewels = entry.itemsTab.slots, entry.spec.jewels
	movePicks(place.slots, function(name) return slots[name].selItemId end,
		function(name, id) slots[name].selItemId = id or 0 end)
	movePicks(place.sockets, function(nodeId) return jewels[nodeId] end,
		function(nodeId, id) jewels[nodeId] = id end)
end

-- R-07, R-10: readies both builds for ComparePowerBuilder and our candidate list. The guide entry (thrown
-- away afterwards) loses the jewels stored for unallocated sockets. On the user's build the same jewels
-- are hidden and empty flask/charm slots ticked; the returned function undoes both. No total depends
-- on either.
local function readyForCompare(b, entry, place)
	for nodeId in pairs(entry.spec.jewels) do
		if not facts.socketAllocated(entry, nodeId) then entry.spec.jewels[nodeId] = nil end
	end
	placeGuideItems(entry, place)
	local jewels, stored = b.spec.jewels, {}
	for nodeId, itemId in pairs(jewels) do
		if not facts.socketAllocated(b, nodeId) then stored[nodeId] = itemId end
	end
	for nodeId in pairs(stored) do jewels[nodeId] = nil end
	local untick = mutateMod.tickEmptyFlaskAndCharmSlots(b)
	return function()
		untick()
		for nodeId, itemId in pairs(stored) do jewels[nodeId] = itemId end
	end
end

local function mainSkillIdentity(b)
	local ms = readMainSkill(b)
	local minion = ms.minion ~= json.null and ms.minion.name or ""
	return { gem = ms.gem, minion = minion ~= "" and minion or json.null }
end

-- R-08-recover: the error of one loop unit. `rollbackFailed` makes the host load the build again before its next
-- call (R-06), whatever the unit left behind; the caller goes on with the units after it.
local unitFailedMt = { __tostring = function(self) return self.message end }

local function unitFailed(unit, err, results, baseline)
	if results[#results] and results[#results].id == unit.id then results[#results] = nil end
	error(setmetatable({
		message = tostring(err),
		data = {
			rollbackFailed = true,
			unit = unit.id,
			units = setmetatable(results, { __jsontype = "array" }),
			baseline = baseline,
		},
	}, unitFailedMt), 0)
end

-- R-08-recover: an error after which the host must load the build again, not tied to one change (R-10d's second look).
local function readFailed(err)
	error(setmetatable({ message = tostring(err), data = { rollbackFailed = true } }, unitFailedMt), 0)
end

-- R-08-recover: the sidebar numbers a method starts from. `before`: the ones it had when a change failed; the build
-- loaded again since then must have the same.
local function sidebarBaseline(b, dpsStat, before, useFullDPS)
	local out = b.calcsTab.mainOutput
	local now = { dps = dpsStat and sidebarPowerValue(out, dpsStat, useFullDPS) or nil, ehp = sidebarPowerValue(out, { stat = "TotalEHP" }) }
	if before then
		if dpsStat then assertWithinRel(dpsStat.stat .. " after loading the build again", before.dps, now.dps, 1e-6) end
		assertWithinRel("TotalEHP after loading the build again", before.ehp, now.ehp, 1e-6)
	end
	return now
end

local function grantsSkill(item)
	return item ~= nil and item.grantedSkills ~= nil and #item.grantedSkills > 0
end

-- Calls `fn(offSlot, fits)` for each weapon set with an off-hand: whether PoB2 allows it next to the set's main hand
-- with the keystones the build has now.
local function eachOffHand(b, fn)
	local tab, flags = b.itemsTab, pobPatches.pairFlags(b)
	for set = 1, 3 do
		local mainSlot, offSlot = tab.slots[weaponSetSlotName("Weapon 1", set)], tab.slots[weaponSetSlotName("Weapon 2", set)]
		local offItem = mainSlot and offSlot and tab.items[offSlot.selItemId]
		if offItem then
			fn(offSlot, pobPatches.pairFits(tab, mainSlot.slotName, tab.items[mainSlot.selItemId], offSlot.slotName, offItem, flags))
		end
	end
end

-- R-08-weapon-pair items 6 and 7: call it before a change; the function it returns, called after the change, empties with
-- `empty(slotName)` each off-hand that no longer fits, and returns the keystones the change took if one left for lack
-- of them. The set whose main hand (`slot`) is replaced is always checked; the others only if their pair fitted, so
-- that a build saved with a pair PoB2 refuses is compared as saved.
local function watchOffHands(b, slot)
	local flagsBefore, checked = pobPatches.pairFlags(b), {}
	eachOffHand(b, function(offSlot, fits)
		checked[offSlot] = offSlot ~= slot and (fits or slot ~= nil and offSlot.weaponSet == slot.weaponSet)
	end)
	return function(empty)
		local leaving, lost = {}, {}
		eachOffHand(b, function(offSlot, fits)
			if checked[offSlot] and not fits then leaving[#leaving + 1] = offSlot.slotName end
		end)
		local flagsAfter = pobPatches.pairFlags(b)
		for _, k in ipairs(pobPatches.PAIR_KEYSTONES) do
			if flagsBefore[k.key] and not flagsAfter[k.key] then lost[#lost + 1] = k.name end
		end
		for _, name in ipairs(leaving) do empty(name) end
		return #leaving > 0 and #lost > 0 and table.concat(lost, " or ") or nil
	end
end

-- PoB2 numbers the jewel sockets (ItemsTab:UpdateSockets, "Socket #1") when a calculation changes a granted passive,
-- and never takes the numbers off; jewel rows carry that label. Returns the function that puts it back.
local function snapshotSocketLabels(b)
	local tab, saved = b.itemsTab, {}
	for _, socket in pairs(tab.sockets) do saved[socket] = { label = socket.label, inactive = socket.inactive } end
	local active, last, init = tab.activeSocketList, tab.lastSlot, tab.initSockets
	return function()
		for socket, was in pairs(saved) do socket.label, socket.inactive = was.label, was.inactive end
		tab.activeSocketList, tab.lastSlot, tab.initSockets = active, last, init
	end
end

-- R-11l: how much of a change's EHP loss is resistances, against the build as it is now: `read(out, again)` with PoB2's
-- output with the change and what calculates it once more (without `again`, the change is on the build).
local function resistReader(b)
	local ehpStat = { stat = "TotalEHP" }
	local before, ehp = resistLoss.shown(b.calcsTab.mainOutput), sidebarPowerValue(b.calcsTab.mainOutput, ehpStat)
	local function pctOf(out) return loopPct(sidebarPowerValue(out, ehpStat) - ehp, ehp) end
	return function(out, again)
		return resistLoss.read(b, before, out, pctOf(out), again or function()
			recalc()
			return b.calcsTab.mainOutput
		end, pctOf)
	end
end

-- R-08-granted: PoB2's output with `item` really equipped in `slot`, as its calculator would return it (`calcBase` is
-- that calculator's base output); the build is put back. An off-hand that no longer fits leaves too (R-08-weapon-pair
-- items 6 and 7). Second value: what else the swap does, `mainSkill` (before and after, if it changed),
-- `offHandNeeds` (the keystones the item took, if an off-hand left for lack of them) and, with `resistOf`
-- (resistReader), `resist`: read while the item is worn, false when no resistance is lost. When PoB2 fails on the swap,
-- only a third value: its error. Any other error (an undo that does not bring the build back) is raised.
local function outputWithItem(b, slot, item, calcBase, resistOf)
	local ehpStat = { stat = "TotalEHP" }
	local ehpBefore, mainBefore = sidebarPowerValue(b.calcsTab.mainOutput, ehpStat), mainSkillIdentity(b)
	local stateBefore = snapshotBuildState(b)
	local emptyOffHands, restoreLabels = watchOffHands(b, slot), snapshotSocketLabels(b)
	local tokens, out, effects = {}, {}, {}
	local ok, err = pcall(function()
		local function equip(name, text)
			tokens[#tokens + 1] = mutateEngine.mutate({ kind = "itemEquip", slot = name, text = text }).token
		end
		equip(slot.slotName, item.raw)
		effects.offHandNeeds = emptyOffHands(equip)
		for k, v in pairs(b.calcsTab.mainOutput) do out[k] = v end
		-- The calculator leaves FullDPS unset when the build counts no skill in it.
		if calcBase.FullDPS == nil then out.FullDPS = nil end
		local after = mainSkillIdentity(b)
		if after.gem ~= mainBefore.gem or after.minion ~= mainBefore.minion then
			effects.mainSkill = { before = mainBefore, after = after }
		end
		if resistOf then effects.resist = resistOf(out) or false end
	end)
	for i = #tokens, 1, -1 do mutateEngine.restore({ token = tokens[i] }) end
	restoreLabels()
	if not ok and type(err) == "table" then error(err, 0) end -- the change itself could not be rolled back
	assertWithinRel("TotalEHP", ehpBefore, sidebarPowerValue(b.calcsTab.mainOutput, ehpStat), 1e-6)
	if not ok then
		assertItemsAndGroupsUnchanged(b, stateBefore)
		return nil, nil, err
	end
	return out, effects
end

-- Whether swapping `old` for `new` does more than PoB2's calculator counts (withRealSwaps).
local function needsRealSwap(old, new)
	return grantsSkill(old) or grantsSkill(new) or pobPatches.givesPairKeystone(old)
end

-- R-08-granted: PoB2's calculator never adds or removes the skill groups that items grant (CalcSetup.lua does it only
-- `if env.mode == "MAIN"`), nor empties an off-hand whose keystone leaves with an item. Wraps it so that a swap where
-- either item grants a skill, or the old one gives such a keystone, equips the item for real.
-- Its second value is what else a swap does (outputWithItem). When PoB2 fails on one, `onFail(override, err)` hears it
-- and the swap returns the base output; without `onFail` the error is raised.
local function withRealSwaps(b, calcFunc, calcBase, onFail, resistOf)
	return function(override, ...)
		local slot = override and override.repSlotName and b.itemsTab.slots[override.repSlotName]
		local old = slot and b.itemsTab.items[slot.selItemId]
		if not slot or override.addNodes or not needsRealSwap(old, override.repItem) then
			return calcFunc(override, ...), {}
		end
		local out, effects, err = outputWithItem(b, slot, override.repItem, calcBase, resistOf)
		if not out then
			if not onFail then error(err, 0) end
			onFail(override, err)
			return calcBase, {}
		end
		return out, effects
	end
end

-- R-08: in-process blind-spot measurement loop for same-name items, Kalandra slotsets, and gems. `also`: a second DPS
-- stat (R-11i), read as `alsoPct` from the calculation that gives the first.
function methods.loopMeasure(p)
	local b = currentBuild()
	local tab = b.compareTab
	local wanted = p.stat
	local dpsStat
	if wanted and wanted ~= "none" then
		dpsStat = powerStat(wanted)
		assert(dpsStat, "unknown power stat " .. tostring(wanted))
	end
	local alsoStat = p.also and assert(powerStat(p.also), "unknown power stat " .. tostring(p.also))
	local ehpStat = { stat = "TotalEHP" }
	local useFullDPS = dpsStat ~= nil and dpsStat.stat == "FullDPS"

	local expectedDps = dpsStat and sidebarPowerValue(b.calcsTab.mainOutput, dpsStat) or nil
	local expectedAlso = alsoStat and sidebarPowerValue(b.calcsTab.mainOutput, alsoStat)
	local expectedEhp = sidebarPowerValue(b.calcsTab.mainOutput, ehpStat)
	local expectedState = snapshotBuildState(b)
	-- R-08-recover: a build loaded again after a failed unit must be the one the loop started from.
	if p.baseline then
		if dpsStat then assertWithinRel(dpsStat.stat .. " after loading the build again", p.baseline.dps, expectedDps, 1e-6) end
		if alsoStat then assertWithinRel(p.also .. " after loading the build again", p.baseline.also, expectedAlso, 1e-6) end
		assertWithinRel("TotalEHP after loading the build again", p.baseline.ehp, expectedEhp, 1e-6)
	end
	-- [R-08-full-dps] Decided on the build before the change, as getMiscCalculator does (Calcs.lua:99): a change
	-- that leaves no counted skill reads FullDPS 0, never the main skill's DPS.
	local fullDPSCounts = countsFullDPS(b.calcsTab.mainOutput)
	local function afterValue(out, stat)
		return sidebarPowerValue(out, stat, fullDPSCounts)
	end
	local function alsoPct(out)
		return alsoStat and loopPct(afterValue(out, alsoStat) - expectedAlso, expectedAlso)
	end
	local function assertRestored()
		local out = b.calcsTab.mainOutput
		if dpsStat then assertWithinRel(dpsStat.stat, expectedDps, sidebarPowerValue(out, dpsStat), 1e-6) end
		if alsoStat then assertWithinRel(p.also, expectedAlso, sidebarPowerValue(out, alsoStat), 1e-6) end
		assertWithinRel("TotalEHP", expectedEhp, sidebarPowerValue(out, ehpStat), 1e-6)
		assertItemsAndGroupsUnchanged(b, expectedState)
	end
	local resistOf = p.resist and resistReader(b) or function() end

	assert(tab:ImportBuild(p.xml, p.name or "guide"), "compare import failed")
	if GlobalCache and GlobalCache.cachedData then wipeGlobalCache() end
	local entry = tab.compareEntries[#tab.compareEntries]

	local results = {}
	local current -- the unit being measured
	local ok, err = pcall(function()
		applyGuideConfig(entry, p.guideConfig)
		local plainCalcFunc, calcBase = tab.calcs.getMiscCalculator(b)
		local calcFunc = withRealSwaps(b, plainCalcFunc, calcBase, nil, p.resist and resistOf)
		if dpsStat then
			assertBaselineMatches(dpsStat.stat, expectedDps, data.powerStatList.GetFromOutput(calcBase, dpsStat))
		end
		if alsoStat then
			assertBaselineMatches(p.also, expectedAlso, data.powerStatList.GetFromOutput(calcBase, alsoStat))
		end
		assertBaselineMatches("TotalEHP", expectedEhp, data.powerStatList.GetFromOutput(calcBase, ehpStat))

		local baseDps = dpsStat and data.powerStatList.GetFromOutput(calcBase, dpsStat) or 0
		local baseEhp = data.powerStatList.GetFromOutput(calcBase, ehpStat)
		local function alsoPctOfCalc(out)
			return alsoStat and loopPct(b.calcsTab:CalculatePowerStat(alsoStat, out, calcBase),
				data.powerStatList.GetFromOutput(calcBase, alsoStat))
		end

		for _, u in ipairs(p.units or {}) do
			current = u
			if u.kind == "item" then
				assert(type(u.slot) == "string" and u.slot ~= "", "loopMeasure item unit missing slot")
				assert(type(u.guideText) == "string" and u.guideText ~= "", "loopMeasure item unit missing guideText")
				local newItem = new("Item"):Item(u.guideText)
				newItem:NormaliseQuality()
				local output, effects = calcFunc({ repSlotName = u.slot, repItem = newItem }, useFullDPS)
				local dpsPct = 0
				if dpsStat then
					local impact = b.calcsTab:CalculatePowerStat(dpsStat, output, calcBase)
					dpsPct = loopPct(impact, baseDps)
				end
				local ehpImpact = b.calcsTab:CalculatePowerStat(ehpStat, output, calcBase)
				local ehpPct = loopPct(ehpImpact, baseEhp)
				results[#results + 1] = {
					id = u.id,
					dpsPct = dpsPct,
					ehpPct = ehpPct,
					alsoPct = alsoPctOfCalc(output),
					mainSkillBefore = effects.mainSkill and effects.mainSkill.before,
					mainSkillAfter = effects.mainSkill and effects.mainSkill.after,
					offHandNeeds = effects.offHandNeeds,
				}
				if effects.resist == nil then
					effects.resist = resistOf(output, function() return (plainCalcFunc({ repSlotName = u.slot, repItem = newItem }, false)) end)
				end
				results[#results].resist = effects.resist or nil
			elseif u.kind == "path" then
				local add = pathNodes(b, entry, u.nodes)
				local output = calcFunc({ addNodes = add }, useFullDPS)
				local function pct(stat, base) return loopPct(b.calcsTab:CalculatePowerStat(stat, output, calcBase), base) end
				results[#results + 1] = {
					id = u.id,
					dpsPct = dpsStat and pct(dpsStat, baseDps) or 0,
					ehpPct = pct(ehpStat, baseEhp),
					alsoPct = alsoPctOfCalc(output),
				}
				results[#results].resist = resistOf(output, function() return (calcFunc({ addNodes = add }, false)) end)
			elseif u.kind == "slotset" then
				assert(type(u.slots) == "table" and #u.slots > 0, "loopMeasure slotset missing slots")
				assert(type(u.guideTexts) == "table" and #u.guideTexts == #u.slots, "loopMeasure slotset guideTexts length mismatch")
				-- R-08-swap: with explicitEmpty every entry is a string or `false` (an empty guide slot),
				-- so the list has no holes: a missing, extra or null entry throws.
				if u.explicitEmpty == true then
					local n = 0
					for k, v in pairs(u.guideTexts) do
						assert(type(k) == "number" and k >= 1 and k <= #u.slots and (type(v) == "string" or v == false),
							"loopMeasure slotset explicitEmpty guideTexts must hold one string or false per slot")
						n = n + 1
					end
					assert(n == #u.slots, "loopMeasure slotset explicitEmpty guideTexts length mismatch")
				end
				local tokens = {}
				local wantMain = u.mainSkill == true
				local mainBefore = wantMain and mainSkillIdentity(b) or nil
				local okSet, errSet = pcall(function()
					for i = 1, #u.slots do
						local t = mutateEngine.mutate({
							kind = "itemEquip",
							slot = u.slots[i],
							text = u.guideTexts[i] ~= false and u.guideTexts[i] or nil,
						})
						tokens[#tokens + 1] = t.token
					end
					local mainOut = b.calcsTab.mainOutput
					local dpsPct = 0
					if dpsStat then
						local afterDps = afterValue(mainOut, dpsStat)
						dpsPct = loopPct(afterDps - expectedDps, expectedDps)
					end
					local afterEhp = sidebarPowerValue(mainOut, ehpStat)
					local ehpPct = loopPct(afterEhp - expectedEhp, expectedEhp)
					local res = { id = u.id, dpsPct = dpsPct, ehpPct = ehpPct, alsoPct = alsoPct(mainOut) }
					if wantMain then
						res.mainSkillBefore = mainBefore
						res.mainSkillAfter = mainSkillIdentity(b)
					end
					results[#results + 1] = res
					res.resist = resistOf(mainOut)
				end)
				local restoreErr
				for i = #tokens, 1, -1 do
					local rok, rerr = pcall(mutateEngine.restore, { token = tokens[i] })
					if not rok and not restoreErr then restoreErr = rerr end
				end
				if not okSet then error(errSet, 0) end
				if restoreErr then error(restoreErr, 0) end
				assertRestored()
			elseif u.kind == "gem" then
				assert(type(u.ops) == "table" and #u.ops > 0, "loopMeasure gem unit missing ops")
				local spiritBefore = b.calcsTab.mainOutput.SpiritUnreserved or 0
				local function assertGemMatches(gem, expectedSkillId, expectedNameSpec, label)
					local expSkill = (expectedSkillId ~= nil and expectedSkillId ~= json.null and expectedSkillId ~= "") and expectedSkillId or nil
					local expName = (expectedNameSpec ~= nil and expectedNameSpec ~= json.null) and expectedNameSpec or nil
					assert(expSkill ~= nil or expName ~= nil, label .. ": expected skillId or nameSpec required")
					local foundSkill = (gem.skillId and gem.skillId ~= "") and gem.skillId or nil
					local foundName = gem.nameSpec or ""
					if expSkill ~= nil then
						if foundSkill ~= expSkill then
							error(string.format("%s gem mismatch: expected skillId=%s, found skillId=%s (nameSpec=%s)",
								label, tostring(expSkill), tostring(foundSkill), tostring(foundName)), 0)
						end
					elseif foundSkill ~= nil or foundName ~= expName then
						error(string.format("%s gem mismatch: expected nameSpec=%s (skillId=nil), found skillId=%s (nameSpec=%s)",
							label, tostring(expName), tostring(foundSkill), tostring(foundName)), 0)
					end
				end
				local tokens = {}
				local okGem, errGem = pcall(function()
					for _, op in ipairs(u.ops) do
						local t
						if op.kind == "gemAdd" then
							local gGroup = assert(entry.skillsTab.socketGroupList[op.guideGroup],
								"loopMeasure gemAdd missing guideGroup " .. tostring(op.guideGroup))
							local gGem = assert(gGroup.gemList[op.guideGem],
								"loopMeasure gemAdd missing guideGem " .. tostring(op.guideGem))
							assertGemMatches(gGem, op.guideSkillId, op.guideNameSpec,
								string.format("loopMeasure gemAdd guide[%s][%s]", tostring(op.guideGroup), tostring(op.guideGem)))
							t = mutateEngine.mutate({
								kind = "gemAdd",
								group = op.group,
								index = op.index,
								gem = gGem,
								expectedSkillId = op.guideSkillId,
								expectedNameSpec = op.guideNameSpec,
							})
						elseif op.kind == "gemReplace" then
							local gGroup = assert(entry.skillsTab.socketGroupList[op.guideGroup],
								"loopMeasure gemReplace missing guideGroup " .. tostring(op.guideGroup))
							local gGem = assert(gGroup.gemList[op.guideGem],
								"loopMeasure gemReplace missing guideGem " .. tostring(op.guideGem))
							assertGemMatches(gGem, op.guideSkillId, op.guideNameSpec,
								string.format("loopMeasure gemReplace guide[%s][%s]", tostring(op.guideGroup), tostring(op.guideGem)))
							local uGroup = assert(b.skillsTab.socketGroupList[op.group],
								"loopMeasure gemReplace missing user group " .. tostring(op.group))
							local uGem = assert(uGroup.gemList[op.index],
								"loopMeasure gemReplace missing user gem " .. tostring(op.index) .. " in group " .. tostring(op.group))
							assertGemMatches(uGem, op.userSkillId, op.userNameSpec,
								string.format("loopMeasure gemReplace user[%s][%s]", tostring(op.group), tostring(op.index)))
							t = mutateEngine.mutate({
								kind = "gemReplace",
								group = op.group,
								index = op.index,
								gem = gGem,
								expectedUserSkillId = op.userSkillId,
								expectedUserNameSpec = op.userNameSpec,
								expectedGuideSkillId = op.guideSkillId,
								expectedGuideNameSpec = op.guideNameSpec,
							})
						elseif op.kind == "gemLevel" then
							local uGroup = assert(b.skillsTab.socketGroupList[op.group],
								"loopMeasure gemLevel missing user group " .. tostring(op.group))
							local uGem = assert(uGroup.gemList[op.index],
								"loopMeasure gemLevel missing user gem " .. tostring(op.index) .. " in group " .. tostring(op.group))
							assertGemMatches(uGem, op.userSkillId, op.userNameSpec,
								string.format("loopMeasure gemLevel user[%s][%s]", tostring(op.group), tostring(op.index)))
							t = mutateEngine.mutate({
								kind = "gemLevel",
								group = op.group,
								index = op.index,
								level = op.level,
								quality = op.quality,
								corruptLevel = op.corruptLevel,
								expectedSkillId = op.userSkillId,
								expectedNameSpec = op.userNameSpec,
							})
						elseif op.kind == "groupEnable" then
							local uGroup = assert(b.skillsTab.socketGroupList[op.group],
								"loopMeasure groupEnable missing user group " .. tostring(op.group))
							assert(not uGroup.enabled, "loopMeasure groupEnable: group is already on: " .. tostring(op.group))
							t = mutateEngine.mutate({ kind = "socketGroupToggle", group = op.group, enabled = true })
						elseif op.kind == "gemSupportSetSwap" then
							local uGroup = assert(b.skillsTab.socketGroupList[op.group],
								"loopMeasure gemSupportSetSwap missing user group " .. tostring(op.group))
							local function userGems(refs)
								local out = {}
								for _, r in ipairs(refs or {}) do
									local uGem = assert(uGroup.gemList[r.index],
										"loopMeasure gemSupportSetSwap missing user gem " .. tostring(r.index) .. " in group " .. tostring(op.group))
									assertGemMatches(uGem, r.userSkillId, r.userNameSpec,
										string.format("loopMeasure gemSupportSetSwap user[%s][%s]", tostring(op.group), tostring(r.index)))
									out[#out + 1] = {
										index = r.index,
										expectedSkillId = r.userSkillId,
										expectedNameSpec = r.userNameSpec,
									}
								end
								return out
							end
							local adds = {}
							for _, a in ipairs(op.adds or {}) do
								local gGroup = assert(entry.skillsTab.socketGroupList[a.guideGroup],
									"loopMeasure gemSupportSetSwap missing guideGroup " .. tostring(a.guideGroup))
								local gGem = assert(gGroup.gemList[a.guideGem],
									"loopMeasure gemSupportSetSwap missing guideGem " .. tostring(a.guideGem))
								assertGemMatches(gGem, a.guideSkillId, a.guideNameSpec,
									string.format("loopMeasure gemSupportSetSwap guide[%s][%s]", tostring(a.guideGroup), tostring(a.guideGem)))
								adds[#adds + 1] = {
									gem = gGem,
									expectedSkillId = a.guideSkillId,
									expectedNameSpec = a.guideNameSpec,
								}
							end
							t = mutateEngine.mutate({
								kind = "gemSupportSetSwap",
								group = op.group,
								removes = userGems(op.removes),
								adds = adds,
								enables = userGems(op.enables),
							})
						else
							error("unknown gem op kind: " .. tostring(op.kind))
						end
						tokens[#tokens + 1] = t.token
					end
					local mainOut = b.calcsTab.mainOutput
					local dpsPct = 0
					if dpsStat then
						local afterDps = afterValue(mainOut, dpsStat)
						dpsPct = loopPct(afterDps - expectedDps, expectedDps)
					end
					local afterEhp = sidebarPowerValue(mainOut, ehpStat)
					local ehpPct = loopPct(afterEhp - expectedEhp, expectedEhp)
					local spirit = mainOut.SpiritUnreserved or 0
					results[#results + 1] = {
						id = u.id,
						dpsPct = dpsPct,
						ehpPct = ehpPct,
						alsoPct = alsoPct(mainOut),
						spiritOver = u.spirit and spirit < 0 and spirit < spiritBefore and -spirit or nil,
					}
					results[#results].resist = resistOf(mainOut)
				end)
				local restoreErr
				for i = #tokens, 1, -1 do
					local rok, rerr = pcall(mutateEngine.restore, { token = tokens[i] })
					if not rok and not restoreErr then restoreErr = rerr end
				end
				if not okGem then error(errGem, 0) end
				if restoreErr then error(restoreErr, 0) end
				assertRestored()
			elseif u.kind == "group-disable" then
				assert(type(u.group) == "number", "loopMeasure group-disable missing group")
				local group = assert(b.skillsTab.socketGroupList[u.group],
					"loopMeasure group-disable missing user group " .. tostring(u.group))
				if u.group == (b.mainSocketGroup or 1) then
					error("loopMeasure group-disable cannot disable mainSocketGroup " .. tostring(u.group))
				end
				if not group.enabled then
					results[#results + 1] = { id = u.id, dpsPct = 0, ehpPct = 0, alsoPct = alsoStat and 0 }
				else
					local t = mutateEngine.mutate({
						kind = "socketGroupToggle",
						group = u.group,
						enabled = false,
					})
					local okGrp, errGrp = pcall(function()
						local mainOut = b.calcsTab.mainOutput
						local dpsPct = 0
						if dpsStat then
							local afterDps = afterValue(mainOut, dpsStat)
							dpsPct = loopPct(afterDps - expectedDps, expectedDps)
						end
						local afterEhp = sidebarPowerValue(mainOut, ehpStat)
						local ehpPct = loopPct(afterEhp - expectedEhp, expectedEhp)
						results[#results + 1] = { id = u.id, dpsPct = dpsPct, ehpPct = ehpPct, alsoPct = alsoPct(mainOut) }
						results[#results].resist = resistOf(mainOut)
					end)
					local rok, rerr = pcall(mutateEngine.restore, { token = t.token })
					if not okGrp then error(errGrp, 0) end
					if not rok then error(rerr, 0) end
					assertRestored()
				end
			elseif u.kind == "jewelset" then
				assert(type(u.entries) == "table" and #u.entries > 0, "loopMeasure jewelset missing entries")
				local passives = mutateMod.ownPassives(b.spec)
				local emptyOffHands = watchOffHands(b)
				local t = mutateEngine.mutate({
					kind = "jewelWithGrantedSockets",
					entries = u.entries,
				})
				local lost = mutateMod.lostPassives(b.spec, passives)
				local emptied = {}
				local okJ, errJ = pcall(function()
					local offHandNeeds = emptyOffHands(function(name)
						emptied[#emptied + 1] = mutateEngine.mutate({ kind = "itemEquip", slot = name }).token
					end)
					local mainOut = b.calcsTab.mainOutput
					local dpsPct = 0
					if dpsStat then
						local afterDps = afterValue(mainOut, dpsStat)
						dpsPct = loopPct(afterDps - expectedDps, expectedDps)
					end
					local afterEhp = sidebarPowerValue(mainOut, ehpStat)
					local ehpPct = loopPct(afterEhp - expectedEhp, expectedEhp)
					results[#results + 1] = { id = u.id, dpsPct = dpsPct, ehpPct = ehpPct, alsoPct = alsoPct(mainOut),
						lostPassives = lost > 0 and lost or nil, offHandNeeds = offHandNeeds }
					results[#results].resist = resistOf(mainOut)
				end)
				local rok, rerr = pcall(function()
					for i = #emptied, 1, -1 do mutateEngine.restore({ token = emptied[i] }) end
					mutateEngine.restore({ token = t.token })
				end)
				if not okJ then error(errJ, 0) end
				if not rok then error(rerr, 0) end
				assertRestored()
			elseif u.kind == "choice" then
				assert(type(u.nodeId) == "number" and type(u.effectId) == "number", "loopMeasure choice missing nodeId or effectId")
				local stateBefore = choiceStateText(b)
				local mainBefore = mainSkillIdentity(b)
				local groupBefore = b.skillsTab.socketGroupList[b.mainSocketGroup]
				local grantedBefore = mutateMod.grantedMainGroup(b, u.nodeId)
				local t = mutateEngine.mutate({ kind = "choice", nodeId = u.nodeId, effectId = u.effectId })
				local okC, errC = pcall(function()
					local mainOut = b.calcsTab.mainOutput
					local mainAfter = mainSkillIdentity(b)
					-- The main skill may change only from the old option's skill to the new option's.
					local comparable
					if grantedBefore then
						comparable = mutateMod.grantedMainGroup(b, u.nodeId) == grantedBefore
					else
						comparable = b.skillsTab.socketGroupList[b.mainSocketGroup] == groupBefore
							and mainAfter.gem == mainBefore.gem and mainAfter.minion == mainBefore.minion
					end
					results[#results + 1] = {
						id = u.id,
						mainSkillLost = not comparable or nil,
						dpsPct = dpsStat and loopPct(afterValue(mainOut, dpsStat) - expectedDps, expectedDps) or 0,
						ehpPct = loopPct(sidebarPowerValue(mainOut, ehpStat) - expectedEhp, expectedEhp),
						alsoPct = alsoPct(mainOut),
						mainSkillBefore = mainBefore,
						mainSkillAfter = mainAfter,
					}
					results[#results].resist = resistOf(mainOut)
				end)
				local rok, rerr = pcall(mutateEngine.restore, { token = t.token })
				if not okC then error(errC, 0) end
				if not rok then error(rerr, 0) end
				assertRestored()
				if choiceStateText(b) ~= stateBefore then
					error("loopMeasure choice on node " .. u.nodeId .. " changed the passive tree or the granted skills")
				end
			else
				error("unknown loopMeasure unit kind: " .. tostring(u.kind))
			end
		end
		current = nil
	end)
	if current then
		unitFailed(current, err, results, { dps = expectedDps, ehp = expectedEhp, also = expectedAlso })
	end

	tab:RemoveBuild(#tab.compareEntries)
	recalc()
	if not ok then error(err, 0) end
	assertRestored()

	return { units = setmetatable(results, { __jsontype = "array" }) }
end

-- R-08-weapon-pair: does PoB2 allow each main hand + off-hand pair on the loaded build? Asked of PoB2's own
-- ItemsTab:IsItemValidForSlot with the keystones the build has, so a new item type or a new exception upstream
-- needs no change here. `set` is the pair's weapon set (1, 2 or 3); `main` and `off` are item texts or false (empty
-- hand). `needs` names the keystones that would make a refused pair fit. An item whose base PoB2 does not know
-- counts as fitting. Nothing stays on the build.
function methods.weaponPairs(p)
	local b = currentBuild()
	local tab = b.itemsTab
	local own = pobPatches.pairFlags(b)
	local function read(text)
		local item = text and new("Item"):Item(text) or nil
		return item, item == nil or item.base ~= nil
	end
	local out = {}
	for i, pair in ipairs(p.pairs) do
		local mainSlot = weaponSetSlotName("Weapon 1", pair.set)
		local offSlot = weaponSetSlotName("Weapon 2", pair.set)
		assert(tab.slots[mainSlot] and tab.slots[offSlot], "weaponPairs: no weapon set " .. tostring(pair.set))
		local main, mainKnown = read(pair.main)
		local off, offKnown = read(pair.off)
		local res = { fits = true, needs = setmetatable({}, { __jsontype = "array" }) }
		if off and mainKnown and offKnown then
			local function fits(flags) return pobPatches.pairFits(tab, mainSlot, main, offSlot, off, flags) end
			res.fits = fits(own)
			for _, k in ipairs(res.fits and {} or pobPatches.PAIR_KEYSTONES) do
				if not own[k.key] then
					local with = {}
					for key, on in pairs(own) do with[key] = on end
					with[k.key] = true
					if fits(with) then res.needs[#res.needs + 1] = k.name end
				end
			end
		end
		out[i] = res
	end
	return { pairs = setmetatable(out, { __jsontype = "array" }) }
end

-- R-17q: ComparePowerBuilder tests the loaded build's own unallocated nodes, whose allocMode is 0, so a
-- guide passive of one weapon set reads as always active. While `fn` runs, each node in `nodeSets`
-- (id -> 1, 2 or 3, the loaded build's numbering) has that allocMode, and its own modKey so that the
-- builder's per-modKey cache never mixes sets. `false` (R-33f) blanks the modKey: the builder skips it.
local function withNodeSets(b, nodeSets, fn)
	local saved = {}
	local ok, err = pcall(function()
		for id, mode in pairs(nodeSets or {}) do
			assert(mode == false or mode == 1 or mode == 2 or mode == 3,
				"nodeSets values must be 1, 2, 3 or false")
			local node = b.spec.nodes[assert(tonumber(id), "nodeSets keys must be node ids")]
			if node and not node.alloc then
				-- Raw values: an unset field falls through to the shared tree node.
				saved[node] = { allocMode = rawget(node, "allocMode"), modKey = rawget(node, "modKey") }
				if mode == false then
					node.modKey = ""
				else
					node.allocMode = mode
					if node.modKey ~= "" then node.modKey = node.modKey .. "|WeaponSet" .. mode end
				end
			end
		end
		fn()
	end)
	for node, v in pairs(saved) do
		rawset(node, "allocMode", v.allocMode)
		rawset(node, "modKey", v.modKey)
	end
	if not ok then error(err, 0) end
end

-- [R-17s] PoB's builder and its candidates read the support gems of the compared build's main group (CompareTab.lua
-- "Support Gems"). That build is dropped right after, so nothing is restored.
local function setSupportGroup(entry, group)
	if group == nil then return end
	assert(entry.skillsTab.socketGroupList[group], "no guide socket group " .. tostring(group))
	entry.mainSocketGroup = group
end

-- R-16: PoB2's own ComparePowerBuilder, run headless as a cross-check. The loaded build is the
-- primary (user); params.xml is the compared build (guide). Called outside a coroutine, so its
-- coroutine.yield() points are skipped and it runs to completion. `also`: a second stat, whose rows come from the same
-- calculations (power-rows.lua). `placed`: the row keys of the guide jewels that get their number in one socket
-- (R-08-jewel-place); here it only counts whether such a jewel does anything. `shown`: those known to do something.
function methods.comparePower(p)
	local b = currentBuild()
	local tab = b.compareTab
	local ehpStat = { stat = "TotalEHP" }
	-- `best`: what else each row's swap does, by the item PoB2 tried: a jewel row has no slot. PoB2 tries a jewel whose
	-- socket the player has not allocated in every socket and keeps the best one, so the effects kept are that one's.
	local function reading(name)
		local stat = assert(powerStat(name), "unknown power stat " .. tostring(name))
		return { stat = stat, isEhp = stat.stat == "TotalEHP", expected = sidebarPowerValue(b.calcsTab.mainOutput, stat), best = {}, resist = {} }
	end
	local wanted = p.stat or "FullDPS"
	local readings = { reading(wanted), p.also and reading(p.also) }
	local expectedEhp = sidebarPowerValue(b.calcsTab.mainOutput, ehpStat)
	assert(tab:ImportBuild(p.xml, p.name or "guide"), "compare import failed")
	if GlobalCache and GlobalCache.cachedData then wipeGlobalCache() end
	local entry = tab.compareEntries[#tab.compareEntries]
	local failed = {}
	local function bestEffects(calcFunc, calcBase)
		return function(override, ...)
			-- A calculation leaves its own notes in the override it is given.
			local asGiven = {}
			for k, v in pairs(override) do asGiven[k] = v end
			local output, effects = calcFunc(override, ...)
			local item = override.repItem
			for _, of in ipairs(item and readings or {}) do
				local impact = b.calcsTab:CalculatePowerStat(of.stat, output, calcBase)
				if not of.best[item] or impact > of.best[item].impact then
					of.best[item] = { impact = impact, effects = effects, override = asGiven, output = of.isEhp and output }
				end
			end
			return output
		end
	end
	-- A failed swap has no number, so the row of its slot, or of each guide jewel it tried, is not one.
	local function onFail(override, message)
		local function fail(key) failed[#failed + 1] = { key = key, error = tostring(message) } end
		if not b.itemsTab.slots[override.repSlotName].nodeId then return fail("slot:" .. override.repSlotName) end
		for _, j in ipairs(tab:GetJewelComparisonSlots(entry)) do
			if j.cItem and j.cItem.raw == override.repItem.raw then fail("jewel:" .. j.nodeId) end
		end
	end
	-- The texts of the guide jewels in `keys`, by which the builder's calls tell them apart; not one that another jewel has.
	local function jewelTexts(keys)
		local want, texts, others = {}, {}, {}
		for _, key in ipairs(keys or {}) do want[key] = true end
		for _, j in ipairs(next(want) and tab:GetJewelComparisonSlots(entry) or {}) do
			if j.cItem and j.cItem.raw then
				(want["jewel:" .. j.nodeId] and not j.pNodeAllocated and texts or others)[j.cItem.raw] = true
			end
		end
		for raw in pairs(others) do texts[raw] = nil end
		return texts
	end
	-- PoB2 tries a jewel of `placed` in every socket of the tree and keeps the best. Once one gives a point of a stat, no
	-- other can make the row 0, so the rest are not calculated: they count as no change. An item equipped for real
	-- (withRealSwaps) still is: it can fail.
	local function untilItCounts(calcFunc, base)
		local placed, shown = jewelTexts(p.placed), jewelTexts(p.shown)
		return function(override, ...)
			local item = override.repItem
			if item and placed[item.raw] then
				if shown[item.raw] then return base end
				for _, of in ipairs(readings) do
					if of.best[item] and of.best[item].impact >= 1 then return base end
				end
			end
			return calcFunc(override, ...)
		end
	end
	-- R-11l: what of an item's or a jewel's EHP loss is resistances, for each row of the EHP reading.
	local plainCalcFunc
	local resistOf = (readings[1].isEhp or readings[2] and readings[2].isEhp) and resistReader(b) or nil
	local function readResists(of)
		for i, r in ipairs(of.isEhp and of.rows or {}) do
			local at = r.itemObj and of.best[r.itemObj]
			if at and at.effects.resist ~= nil then
				of.resist[i] = at.effects.resist or nil
			elseif at then
				of.resist[i] = resistOf(at.output, function() return (plainCalcFunc(at.override, false)) end)
			end
		end
	end
	local function start(fn, base)
		for _, of in ipairs(readings) do
			assertBaselineMatches(of.stat.stat, of.expected, data.powerStatList.GetFromOutput(base, of.stat))
		end
		assertBaselineMatches("TotalEHP", expectedEhp, data.powerStatList.GetFromOutput(base, ehpStat))
		plainCalcFunc = fn
		return bestEffects(withRealSwaps(b, untilItCounts(fn, base), base, onFail, resistOf), base)
	end
	local undoReady = readyForCompare(b, entry, p.place)
	local ok, err = pcall(function()
		applyGuideConfig(entry, p.guideConfig)
		setSupportGroup(entry, p.supportGroup)
		usable.setGroupLevels(entry, p.groupLevels)
		-- R-10d: `only` = Compare row keys; the builder then measures just those rows.
		local categories = p.only and conditionCheck.keepOnly(entry, p.only) or tab.comparePowerCategories
		withNodeSets(b, p.nodeSets, function()
			local rows, alsoRows = powerRows.read(b, entry, categories, readings[1].stat, readings[2] and readings[2].stat, start)
			readings[1].rows = rows
			if alsoRows then readings[2].rows = alsoRows end
			for _, of in ipairs(readings) do readResists(of) end
		end)
	end)
	undoReady()
	tab:RemoveBuild(#tab.compareEntries)
	recalc() -- the builder edits the primary build temporarily and leaves buildFlag set
	if not ok then readFailed(err) end
	local function results(of)
		local out = {}
		for i, r in ipairs(of.rows) do
			local effects = r.itemObj and of.best[r.itemObj] and of.best[r.itemObj].effects or {}
			out[i] = {
				category = r.category, name = r.name and StripEscapes(r.name) or r.name, impact = r.impact,
				impactPercent = r.impactPercent, nodeId = r.nodeId, pathDist = r.pathDist, perPoint = r.perPoint,
				slotName = r.slotName,
				mainSkillChange = effects.mainSkill,
				offHandNeeds = effects.offHandNeeds,
				resist = of.resist[i],
			}
		end
		-- dkjson encodes an empty table as {} unless it is marked as an array (no nonzero rows).
		return setmetatable(out, { __jsontype = "array" })
	end
	return {
		stat = wanted,
		results = results(readings[1]),
		alsoResults = readings[2] and results(readings[2]) or nil,
		failed = #failed > 0 and failed or nil,
	}
end

-- R-10d: the config checkboxes each change's own modifiers depend on (condition-check.lua).
function methods.changeConditions(p)
	local b = currentBuild()
	local tab = b.compareTab
	assert(tab:ImportBuild(p.xml, p.name or "guide"), "compare import failed")
	if GlobalCache and GlobalCache.cachedData then wipeGlobalCache() end
	local entry = tab.compareEntries[#tab.compareEntries]
	local undoReady = readyForCompare(b, entry, p.place)
	local ok, res = pcall(conditionCheck.read, b, entry, p.changes, tab.configOptions)
	undoReady()
	tab:RemoveBuild(#tab.compareEntries)
	recalc()
	if not ok then readFailed(res) end
	return { changes = res }
end

-- R-17n: average-damage gate inputs for the build's main skill (showAverage, not disabled,
-- and positive AverageDamage from GetFromOutput, which adds Minion.AverageDamage).
local function averageModeInfo(target)
	local ms = target.calcsTab and target.calcsTab.mainEnv and target.calcsTab.mainEnv.player and target.calcsTab.mainEnv.player.mainSkill
	local sf = ms and ms.activeEffect and ms.activeEffect.statSet and ms.activeEffect.statSet.skillFlags
	local showAverage = not not (sf and sf.showAverage)
	local disabled = not not (sf and sf.disable)
	local out = target.calcsTab and target.calcsTab.mainOutput
	local avg = out and sidebarPowerValue(out, { stat = "AverageDamage" }) or 0
	local averageDamage = finite(avg) and avg or 0
	return {
		showAverage = showAverage,
		disabled = disabled,
		averageDamage = averageDamage,
		active = showAverage and not disabled and avg > 0,
	}
end

-- R-17w: the skills the main one can be picked from, by group and index in PoB's skill dropdown (activeSkillList has
-- each group's in that order, also of groups in the other weapon set, whose displaySkillList can be out of date).
-- PoB has computed them all by now; `dps` is Combined DPS with the minion's, the stat its sidebar shows. The cache key
-- has the skill's name, not its id, so a gem that grants two skills of one name (a trap: throw and explosion) has one
-- entry for both: `dps` is absent when the entry is not of this very skill, or its value not finite.
local function selectableSkills(b)
	local env = b.calcsTab.mainEnv
	local groupIndex, count, seen = {}, {}, {}
	for i, group in ipairs(b.skillsTab.socketGroupList) do groupIndex[group] = i end
	local out = setmetatable({}, { __jsontype = "array" })
	for _, skill in ipairs(env.player.activeSkillList) do
		local group, effect = skill.socketGroup, skill.activeEffect.grantedEffect
		local index = group and groupIndex[group]
		if index then
			count[group] = (count[group] or 0) + 1
			local name = StripEscapes(skillName(skill))
			local key = index .. ":" .. name
			if name ~= "" and not seen[key] then
				seen[key] = true
				local cached = GlobalCache.cachedData.MAIN[cacheSkillUUID(skill, env)]
				if cached and cached.ActiveSkill.activeEffect.grantedEffect.id ~= effect.id then cached = nil end
				local dps = cached and sidebarPowerValue(cached.Env.player.output, { stat = "CombinedDPS" })
				-- As PoB computed it: a trigger is found while calculating.
				local done = cached and cached.ActiveSkill or skill
				local types = done.skillTypes or {}
				local flags = done.activeEffect.statSet.skillFlags or {}
				local supports = 0
				for _, gem in ipairs(group.gemList) do
					local granted = gem.grantedEffect or (gem.gemData and gem.gemData.grantedEffect)
					if gem.enabled and granted and granted.support then supports = supports + 1 end
				end
				local source = group.source or ""
				-- Traps carry Triggered too, but they are thrown by hand.
				local triggered = done.triggeredBy or (done.skillData and done.skillData.triggered)
					or (types[SkillType.Triggered] and not types[SkillType.Trapped])
				out[#out + 1] = {
					group = index,
					skill = count[group],
					name = name,
					dps = finite(dps) and dps or nil,
					basic = source == "Default Attack" or source == "Thorns" or source:match("^Explode") ~= nil,
					usable = supports > 0 and not triggered and not types[SkillType.SkillGrantedBySupport] and not flags.disable,
				}
			end
		end
	end
	return out
end

-- R-17t: the gems whose skills give Full DPS its damage, sorted, once per socket group: PoB adds every ticked group. A skill a support grants goes by the gem it supports.
-- PoB lists the hits by skill, an ailment with the skill it comes from, and other damage over time without a name.
local function countedSkills(b, out)
	local listed, overTime = {}, false
	for _, s in ipairs(out.SkillDPS or {}) do
		listed[s.name] = true
		if s.source then listed[s.source] = true end
		if s.name == "Full DoT DPS" or s.name == "Full Decay DPS" then overTime = true end
	end
	local seen, names = {}, {} -- seen: names by group
	for _, skill in ipairs(b.calcsTab.mainEnv.player.activeSkillList) do
		local group, effect = skill.socketGroup, skill.activeEffect
		if group and group.includeInFullDPS and (listed[b.calcsTab.calcs.getActiveSkillDisplayName(skill)]
			or overTime and skill.skillTypes[SkillType.DamageOverTime]) then
			local function isSupport(gem)
				return gem.gemData and gem.gemData.grantedEffect and gem.gemData.grantedEffect.support
			end
			local gem = effect.srcInstance
			if gem and isSupport(gem) then
				for _, g in ipairs(group.gemList) do
					if g.enabled and not isSupport(g) then gem = g break end
				end
			end
			local name = gem and gem.gemData and gem.gemData.name or effect.grantedEffect.name
			seen[group] = seen[group] or {}
			if not seen[group][name] then
				seen[group][name] = true
				names[#names + 1] = name
			end
		end
	end
	table.sort(names)
	return setmetatable(names, { __jsontype = "array" })
end

-- R-17x: the poison, bleed and ignite DPS the sidebar shows (the minion's added), and the line with Combined DPS's value:
-- PoB hides "Combined DPS" beside an equal "Total DPS inc. ..." (BuildDisplayStats.lua).
local function sidebarAilments(b)
	local out, shown, dps, line = b.calcsTab.mainOutput, {}, setmetatable({}, { __jsontype = "object" }), "CombinedDPS"
	for _, key in ipairs(compareCandidates.sidebarStats(b, { "PoisonDPS", "BleedDPS", "IgniteDPS", "WithPoisonDPS",
		"WithBleedDPS", "WithIgniteDPS", "CombinedDPS" })) do shown[key] = true end
	for _, name in ipairs({ "Poison", "Bleed", "Ignite" }) do
		local key, with = name .. "DPS", "With" .. name .. "DPS"
		if shown[key] then
			local v = (out[key] or 0) + (out.Minion and out.Minion[key] or 0)
			dps[name:lower()] = finite(v) and v or 0
			if shown[with] and not shown.CombinedDPS then line = with end
		end
	end
	return dps, line
end

-- R-17t, R-17u: the sidebar's DPS lines in each weapon set the main skill can use: the lines shown, whether it
-- shows the average hit instead (R-17n), which skills count in Full DPS, and every DPS stat's value.
-- A set where PoB computes another main skill is left out. `skills`: R-17w.
function methods.weaponSetDps()
	local b = currentBuild()
	local gem = readMainSkill(b).gem
	local saved, sets = readEachWeaponSet(b, function(set)
		if readMainSkill(b).gem ~= gem then return nil end
		local out = b.calcsTab.mainOutput
		local values, infinite = sidebarValues(out, { "FullDPS", "CombinedDPS", "TotalDPS", "AverageDamage" })
		local shown = compareCandidates.sidebarStats(b, { "FullDPS", "CombinedDPS", "TotalDPS" })
		local ailments, combinedLine = sidebarAilments(b)
		return {
			set = set,
			ailments = ailments,
			combinedLine = combinedLine,
			shown = setmetatable(shown, { __jsontype = "array" }),
			average = averageModeInfo(b).active,
			countsFull = countsFullDPS(out),
			countedSkills = countedSkills(b, out),
			sidebar = values,
			infinite = infinite,
			skills = selectableSkills(b),
		}
	end)
	return { saved = saved, sets = sets }
end

-- R-17: every candidate ComparePowerBuilder considers (vendor/compare-candidates.lua), so rows it
-- drops as zero can be kept; plus the DPS/EHP stat keys the user's sidebar shows (as imported).
function methods.compareCandidates(p)
	local b = currentBuild()
	local tab = b.compareTab
	local sidebar = compareCandidates.sidebarStats(b, { "FullDPS", "CombinedDPS", "TotalDPS", "PoisonDPS", "BleedDPS",
		"IgniteDPS", "TotalEHP" })
	local avgInfo = averageModeInfo(b)
	assert(tab:ImportBuild(p.xml, p.name or "guide"), "compare import failed")
	if GlobalCache and GlobalCache.cachedData then wipeGlobalCache() end
	local entry = tab.compareEntries[#tab.compareEntries]
	local undoReady = readyForCompare(b, entry, p.place)
	local ok, res = pcall(function()
		applyGuideConfig(entry, p.guideConfig)
		setSupportGroup(entry, p.supportGroup)
		return compareCandidates.candidates(b, entry, tab.comparePowerCategories)
	end)
	undoReady()
	tab:RemoveBuild(#tab.compareEntries)
	recalc()
	if not ok then error(res, 0) end
	for _, c in ipairs(res) do c.name = c.name and StripEscapes(c.name) or nil end
	-- dkjson encodes an empty table as {} unless it is marked as an array.
	local asArray = { __jsontype = "array" }
	return {
		candidates = setmetatable(res, asArray),
		sidebar = setmetatable(sidebar, asArray),
		averageMode = avgInfo.active,
		averageGate = {
			showAverage = avgInfo.showAverage,
			disabled = avgInfo.disabled,
			averageDamage = avgInfo.averageDamage,
		},
	}
end

function methods.facts()
	return facts.read(currentBuild(), json)
end

-- R-11h: see facts.lua
function methods.missingQuestSpirit()
	return facts.missingQuestSpirit(currentBuild())
end

function methods.configSignals(p)
	return configSignals.read(currentBuild(), p, {
		recalc = recalc,
		jsonNull = json.null,
		snapshotConfig = mutateMod.snapshotConfig,
		snapshotFlasksAndCharms = mutateMod.snapshotFlasksAndCharms,
		applyConfigState = mutateMod.applyConfigState,
	})
end

-- R-17: main socket group index, active gem name, and DPS totals for the loaded build (or a
-- compare entry when params.side == "guide").
function readMainSkill(target)
	local groupIdx = target.mainSocketGroup or 1
	local gem = ""
	local ms = target.calcsTab and target.calcsTab.mainEnv and target.calcsTab.mainEnv.player and target.calcsTab.mainEnv.player.mainSkill
	if ms then
		local ae = ms.activeEffect
		if ae then
			gem = skillName(ms)
				or (ae.gemData and ae.gemData.name)
				or (ae.srcInstance and ae.srcInstance.nameSpec)
				or ""
		end
	else
		local sg = target.skillsTab and target.skillsTab.socketGroupList and target.skillsTab.socketGroupList[groupIdx]
		if sg and sg.gemList then
			for _, g in ipairs(sg.gemList) do
				local ge = g.grantedEffect or (g.gemData and g.gemData.grantedEffect)
				if g.enabled ~= false and (not ge or not ge.support) then
					gem = (ge and ge.name) or (g.gemData and g.gemData.name) or g.nameSpec or ""
					break
				end
			end
		end
	end
	local out = target.calcsTab and target.calcsTab.mainOutput or {}
	local minionOut = out.Minion
	local minion = json.null
	if type(minionOut) == "table" then
		local envMinion = (ms and ms.minion)
			or (target.calcsTab and target.calcsTab.mainEnv and target.calcsTab.mainEnv.minion)
		local minionName = (envMinion and envMinion.minionData and envMinion.minionData.name)
			or (envMinion and envMinion.type)
			or ""
		minion = {
			name = StripEscapes(minionName),
			CombinedDPS = finite(minionOut.CombinedDPS) and minionOut.CombinedDPS or 0,
			TotalDPS = finite(minionOut.TotalDPS) and minionOut.TotalDPS or 0,
			AverageDamage = finite(minionOut.AverageDamage) and minionOut.AverageDamage or 0,
		}
	end
	-- R-09k: a multi-stage main skill (Multiplier:<Name>MaxStages BASE > 0, CalcActiveSkill.lua:890)
	-- reports its saved stage (gem.skillStageCount, nil = stage 1), the stage PoB uses and the cap.
	local stage, stageGem = nil, nil
	if ms and ms.skillModList and ms.activeEffect and ms.activeEffect.grantedEffect
		and ms.activeEffect.grantedEffect.name then
		local nm = ms.activeEffect.grantedEffect.name:gsub("%s+", "")
		local maxStages = ms.skillModList:Sum("BASE", ms.skillCfg, "Multiplier:" .. nm .. "MaxStages")
		if maxStages > 0 then
			local src = ms.activeEffect.srcInstance
			stage = {
				saved = (src and src.skillStageCount) or json.null,
				effective = ms.skillModList:Sum("BASE", ms.skillCfg, "Multiplier:" .. nm .. "Stage"),
				max = maxStages,
			}
			-- The gem PoB uses (gemList index, so a duplicate-name gem is never picked by mistake) and
			-- whether its group counts in FullDPS (Calcs.lua:314); skillId is the main skill's granted
			-- effect id, which the skillStage mutate checks the gem against.
			local sg = ms.socketGroup
			if sg and sg.gemList and src then
				for i, g in ipairs(sg.gemList) do
					if g == src then
						stageGem = {
							index = i,
							inFullDPS = sg.includeInFullDPS == true,
							skillId = ms.activeEffect.grantedEffect.id,
						}
						break
					end
				end
			end
		end
	end
	-- R-09l: a main skill with more than one stat set ("hit") reports the saved set
	-- (gem.statSet[skillId], nil = set 1, SkillsTab.lua:370), the set PoB uses (CalcSetup.lua:2303)
	-- and each set's label; statSetGem locates the gem by identity, as stageGem.
	local statSet, statSetGem = nil, nil
	local ae = ms and ms.activeEffect
	local ge = ae and ae.grantedEffect
	if ge and ge.statSets and #ge.statSets > 1 and ae.statSet and ae.statSet.index then
		local src = ae.srcInstance
		local labels = {}
		for i, set in ipairs(ge.statSets) do labels[i] = set.label or "" end
		statSet = {
			skillId = ge.id,
			saved = (src and src.statSet and src.statSet[ge.id]) or json.null,
			effective = ae.statSet.index,
			labels = labels,
		}
		local sg = ms.socketGroup
		if sg and sg.gemList and src then
			for i, g in ipairs(sg.gemList) do
				if g == src then
					statSetGem = { index = i, inFullDPS = sg.includeInFullDPS == true }
					break
				end
			end
		end
	end
	-- R-17v: the attack PoB adds for the weapon type, the first gem of its own group.
	local defaultAttack
	local mainGroup = ms and ms.socketGroup
	if mainGroup and mainGroup.source == "Default Attack" and ae and ae.srcInstance == mainGroup.gemList[1] then
		defaultAttack = true
	end
	local avgDmg = sidebarPowerValue(out, { stat = "AverageDamage" })
	local dpsNotMeasured, unmodeledMinion
	if target.displayStats and target.calcsTab and target.calcsTab.mainEnv then
		local sidebarDps = compareCandidates.sidebarStats(target, { "FullDPS", "CombinedDPS", "TotalDPS", "PoisonDPS",
			"BleedDPS", "IgniteDPS" })
		local avgInfo = averageModeInfo(target)
		if #sidebarDps == 0 and not avgInfo.active then
			dpsNotMeasured = true
			local createsMinion = not not (
				SkillType and SkillType.CreatesMinion and ms and ms.skillTypes and ms.skillTypes[SkillType.CreatesMinion]
			)
			local hasMinionActor = (type(minionOut) == "table")
				or (ms and ms.minion ~= nil)
				or (target.calcsTab.mainEnv.minion ~= nil)
			if createsMinion and not hasMinionActor then
				unmodeledMinion = true
			end
		end
	end
	return {
		group = groupIdx,
		gem = StripEscapes(gem),
		CombinedDPS = finite(out.CombinedDPS) and out.CombinedDPS or 0,
		FullDPS = finite(out.FullDPS) and out.FullDPS or 0,
		TotalDPS = finite(out.TotalDPS) and out.TotalDPS or 0,
		AverageDamage = finite(avgDmg) and avgDmg or 0,
		minion = minion,
		dpsNotMeasured = dpsNotMeasured,
		unmodeledMinion = unmodeledMinion,
		defaultAttack = defaultAttack,
		stage = stage,
		stageGem = stageGem,
		statSet = statSet,
		statSetGem = statSetGem,
	}
end

function methods.mainSkill(p)
	local b = currentBuild()
	if p and p.side == "guide" then
		local tab = b.compareTab
		assert(p.xml, "mainSkill with side=guide requires xml")
		assert(tab:ImportBuild(p.xml, p.name or "guide"), "compare import failed")
		local entry = tab.compareEntries[#tab.compareEntries]
		local ok, res = pcall(readMainSkill, entry)
		tab:RemoveBuild(#tab.compareEntries)
		recalc()
		if not ok then error(res, 0) end
		return res
	end
	return readMainSkill(b)
end

-- R-32a: GGG `.build` file export (PoB's own exporter) and rebuild.
function methods.exportBuildFile()
	return buildFile.export(currentBuild())
end

function methods.fromBuildFile(p)
	-- The rebuild reads its own CompareEntry; the loaded build is only recalculated, as mainSkill does.
	return buildFile.fromBuildFile(p, { after = recalc })
end

-- R-08-usable, R-08-jewel-place: requirements of a change, and jewels where the user can place them.
for name, fn in pairs(usable.new({
	pathNodes = pathNodes,
	currentBuild = currentBuild,
	newMutateEngine = newMutateEngine,
	json = json,
	loopPct = loopPct,
	resistLoss = resistLoss,
	recalc = recalc,
	sidebarBaseline = sidebarBaseline,
	countsFullDPS = countsFullDPS,
	unitFailed = unitFailed,
	mutateMod = mutateMod,
	doubledSpirit = facts.doubledSpirit,
	mutateEngine = mutateEngine,
	powerStat = powerStat,
	needsRealSwap = needsRealSwap,
	watchOffHands = watchOffHands,
	mainSkillIdentity = mainSkillIdentity,
})) do
	methods[name] = fn
end

-- 7. Loop.
local function errHandler(e)
	if type(e) == "table" and e.message ~= nil and e.data ~= nil then
		return { message = debug.traceback(tostring(e), 2), data = e.data }
	end
	return debug.traceback(e, 2)
end

for line in io.stdin:lines() do
	local req, _, err = json.decode(line)
	if not req then
		send({ jsonrpc = "2.0", id = json.null, error = { code = -32700, message = "parse error: " .. tostring(err) } })
	else
		local fn = methods[req.method]
		if req.method == "shutdown" then
			send({ jsonrpc = "2.0", id = req.id, result = { ok = true } })
			break
		elseif not fn then
			send({ jsonrpc = "2.0", id = req.id, error = { code = -32601, message = "unknown method " .. tostring(req.method) } })
		else
			local ok, res = xpcall(fn, errHandler, req.params or {})
			if ok then
				send({ jsonrpc = "2.0", id = req.id, result = res })
			elseif type(res) == "table" and res.data ~= nil then
				send({ jsonrpc = "2.0", id = req.id, error = { code = -32000, message = tostring(res.message), data = res.data } })
			else
				send({ jsonrpc = "2.0", id = req.id, error = { code = -32000, message = tostring(res) } })
			end
		end
	end
end
os.exit(0)
