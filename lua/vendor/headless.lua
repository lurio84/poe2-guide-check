-- Adapted from Path of Building PoE2, src/HeadlessWrapper.lua at 601768b
-- (https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2).
-- Changes: split into functions so bridge.lua can install its own stdout/clock/zlib overrides
-- between steps; startup failure is returned instead of blocking on io.read.
--
-- Copyright (c) 2016 David Gowor
--
-- Permission is hereby granted, free of charge, to any person obtaining a copy
-- of this software and associated documentation files (the "Software"), to deal
-- in the Software without restriction, including without limitation the rights
-- to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
-- copies of the Software, and to permit persons to whom the Software is
-- furnished to do so, subject to the following conditions:
--
-- The above copyright notice and this permission notice shall be included in all
-- copies or substantial portions of the Software.
--
-- THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
-- IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
-- FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
-- AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
-- LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
-- OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
-- SOFTWARE.

local M = {}

-- SimpleGraphic API stubs. Callers override individual functions after this.
function M.loadApi()
	dofile("_SimpleGraphic.def.lua")
	function GetVirtualScreenSize() return 1920, 1080 end
end

-- Callback dispatch and the lcurl require shim.
function M.installCallbacks()
	__callbackTable__ = {}
	function runCallback(name, ...)
		if __callbackTable__[name] then
			return __callbackTable__[name](...)
		elseif __mainObject__ and __mainObject__[name] then
			return __mainObject__[name](__mainObject__, ...)
		end
	end
	local l_require = require
	function require(name)
		if name == "lcurl.safe" then return end
		return l_require(name)
	end
end

-- Launch PoB and run one frame. Returns the startup error message, or nil.
function M.start()
	dofile("Launch.lua")
	__mainObject__.continuousIntegrationMode = os.getenv("CI")
	-- Never read/write Settings.xml (Main.lua:548,710,765,887-888) or dev-autosave
	-- Builds/~~temp~~.xml on mode switch (Build.lua:1113-1123); concurrent hosts race on them.
	local origPLoadModule = PLoadModule
	function PLoadModule(modName, ...)
		local err, mod = origPLoadModule(modName, ...)
		if modName == "Modules/Main" then
			PLoadModule = origPLoadModule
			if not err and mod then
				mod.LoadSettings = function() end
				mod.LoadSharedItems = function() end
				mod.SaveSettings = function() end
			end
		end
		return err, mod
	end
	runCallback("OnInit")
	PLoadModule = origPLoadModule
	if __mainObject__.main then
		__mainObject__.main.disableDevAutoSave = true
		__mainObject__.main:SetMode("BUILD", false, "Unnamed build")
	end
	runCallback("OnFrame")
	-- Drain Main.lua's background LoadItems coroutine (20 ms/frame pairsYield) so
	-- main.uniqueDB is complete before any build loads; otherwise Item:GetUniqueDBItem()
	-- races wall-clock CPU speed and changes LevelReq in BuildRaw().
	-- Stop on any startup error (PoB's PCall sets promptMsg, which bridge.lua turns into "fatal") and
	-- cap the frames so an error that recurs every frame cannot spin forever (review of 3e926d2).
	if __mainObject__.main and __mainObject__.main.onFrameFuncs then
		local frames = 0
		while __mainObject__.main.onFrameFuncs["LoadItems"] and not __mainObject__.promptMsg do
			frames = frames + 1
			if frames > 20000 then
				return "headless start: PoB's LoadItems did not finish within 20000 frames"
			end
			runCallback("OnFrame")
		end
	end
	return __mainObject__.promptMsg
end

return M
