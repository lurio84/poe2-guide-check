-- Lua 5.2 WASM prelude for poe2-guide-check.
-- Loaded before lua/bridge.lua to provide LuaJIT-compatible globals, bit32 wrapper,
-- setfenv/getfenv for atty303/lua's (luajit-env), and coroutine-based stdin/stdout framing.

unpack = table.unpack
loadstring = load

local function tobit(value)
	local normalized = value % 0x100000000
	return normalized >= 0x80000000 and normalized - 0x100000000 or normalized
end

bit = {
	lshift = bit32.lshift,
	rshift = bit32.rshift,
	arshift = bit32.arshift,
	band = bit32.band,
	bor = bit32.bor,
	bxor = bit32.bxor,
	bnot = bit32.bnot,
	rol = bit32.lrotate,
	ror = bit32.rrotate,
	tobit = tobit,
	tohex = function(x, n)
		n = n or 8
		local fmt = n < 0 and ("%0" .. (-n) .. "X") or ("%0" .. n .. "x")
		return string.format(fmt, bit32.band(x, 0xFFFFFFFF))
	end,
	bswap = function(x)
		local a = bit32.band(x, 0xFF)
		local b = bit32.band(bit32.rshift(x, 8), 0xFF)
		local c = bit32.band(bit32.rshift(x, 16), 0xFF)
		local d = bit32.band(bit32.rshift(x, 24), 0xFF)
		return tobit(bit32.bor(bit32.lshift(a, 24), bit32.lshift(b, 16), bit32.lshift(c, 8), d))
	end,
}

if not setfenv then
	local function findenv(f)
		local level = 1
		repeat
			local name, value = debug.getupvalue(f, level)
			if name == "(luajit-env)" then
				return level, value
			end
			level = level + 1
		until name == nil
		return nil
	end
	getfenv = function(f)
		if type(f) == "number" then
			f = debug.getinfo(f + 1, "f").func
		end
		return (select(2, findenv(f)) or _G)
	end
	setfenv = function(f, t)
		if type(f) == "number" then
			f = debug.getinfo(f + 1, "f").func
		end
		local level = findenv(f)
		if level then
			debug.setupvalue(f, level, t)
		end
		return f
	end
end

jit = {
	opt = {
		start = function() end,
		stop = function() end,
	},
}

-- Emulate protocol stdout (bridge.lua captures protoOut = io.stdout, then replaces io.stdout with stderr).
io.stdout = {
	write = function(self, ...)
		local n = select("#", ...)
		if n == 1 then
			_wasm_stdout_write(tostring((...)))
		elseif n > 1 then
			local parts = {}
			for i = 1, n do
				parts[i] = tostring((select(i, ...)))
			end
			_wasm_stdout_write(table.concat(parts))
		end
		return self
	end,
	flush = function()
		return true
	end,
}

-- LuaJIT's coroutine.running() returns nil on the main thread (Lua 5.2 returns thread, true).
-- Also treat the bridge's own stdin-pump coroutine as the main thread so PoB2's
-- `if coroutine.running() then coroutine.yield() end` skips yielding during headless RPC calls.
local origCoroRunning = coroutine.running
local origCoroYield = coroutine.yield
local bridgeCo = nil

coroutine.running = function()
	local co, isMain = origCoroRunning()
	if co == bridgeCo and _wasm_measure_tick then
		_wasm_measure_tick()
	end
	if isMain or co == bridgeCo then
		return nil
	end
	return co
end

-- Emulate stdin:lines() via coroutine.yield(); C host resumes with each incoming JSON-RPC line.
io.stdin = {
	lines = function()
		bridgeCo = origCoroRunning()
		return function()
			return origCoroYield()
		end
	end,
}

-- Avoid aborting the WASM runtime on os.exit(0); simply return from the bridge coroutine.
local origExit = os.exit
os.exit = function(code)
	if code == nil or code == 0 then
		return
	end
	origExit(code)
end
