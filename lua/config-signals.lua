-- poe2-guide-check: neutral-baseline config signals (R-09a).
-- Own code; loaded by bridge.lua via dofile.

local ownName = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/skill-name.lua")

local M = {}

local AS_ARRAY = { __jsontype = "array" }

local function finite(v)
	return type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge
end

local function num(v)
	return finite(v) and v or 0
end

-- Every name of each SkillType id. PoB2 868135a gives some ids two names (Data/Global.lua:632-636:
-- Hit = 7 next to Damage = 7, ShieldSkill = 10, Strike = 21, TriggersOtherSkill = 32,
-- TriggeredByTrap = 33). Keeping one name per id let pairs() order, which varies per process
-- (string hash seed), decide which one a skill reported. A spell then sometimes lost "Damage" and
-- stopped counting as a hit skill (R-09i Daze/Blind uptime). So all names are listed, sorted.
local skillTypeNamesCache
local function getSkillTypeNames()
	if not skillTypeNamesCache then
		skillTypeNamesCache = {}
		if SkillType then
			for name, id in pairs(SkillType) do
				if type(id) == "number" and type(name) == "string" then
					local names = skillTypeNamesCache[id] or {}
					names[#names + 1] = name
					skillTypeNamesCache[id] = names
				end
			end
			for _, names in pairs(skillTypeNamesCache) do table.sort(names) end
		end
	end
	return skillTypeNamesCache
end

local function effectName(eff)
	if not eff then return "" end
	local raw = (eff.grantedEffect and eff.grantedEffect.name)
		or (eff.gemData and eff.gemData.name)
		or (eff.srcInstance and eff.srcInstance.nameSpec)
		or ""
	return StripEscapes(raw)
end

local function skillName(sk)
	if not sk then return "" end
	return StripEscapes(ownName(sk) or effectName(sk.activeEffect)) -- a spectre's or a companion's own
end

local function skillSupports(sk)
	local out = {}
	local list = sk and sk.effectList or {}
	for i = 2, #list do
		local name = effectName(list[i])
		if name ~= "" then
			out[#out + 1] = name
		end
	end
	table.sort(out)
	return setmetatable(out, AS_ARRAY)
end

local function skillTypeList(sk)
	local out = {}
	if sk and sk.skillTypes then
		local names = getSkillTypeNames()
		for id, present in pairs(sk.skillTypes) do
			if present and names[id] then
				for _, name in ipairs(names[id]) do out[#out + 1] = name end
			end
		end
		table.sort(out)
	end
	return setmetatable(out, AS_ARRAY)
end

local function statSource(out)
	if type(out.MainHand) == "table" and finite(out.MainHand.HitChance) then
		return out.MainHand
	end
	if type(out.OffHand) == "table" and finite(out.OffHand.HitChance) then
		return out.OffHand
	end
	return out
end

local function readHitChance(out)
	local src = statSource(out)
	if finite(src.HitChance) then return src.HitChance end
	return num(out.HitChance)
end

local function readHitRate(out)
	local src = statSource(out)
	if finite(src.HitSpeed) then return src.HitSpeed end
	if finite(out.HitSpeed) then return out.HitSpeed end
	if finite(src.Speed) then return src.Speed end
	return num(out.Speed)
end

local function critWeightedChance(src, out, ailment)
	local onHit = num(src[ailment .. "ChanceOnHit"])
	local onCrit = num(src[ailment .. "ChanceOnCrit"])
	local critPct = finite(src.CritChance) and src.CritChance or num(out.CritChance)
	local crit = math.max(0, math.min(1, critPct / 100))
	return (1 - crit) * onHit + crit * onCrit
end

local function readAilments(out)
	local src = statSource(out)
	return {
		Bleed = critWeightedChance(src, out, "Bleed"),
		Poison = critWeightedChance(src, out, "Poison"),
		Ignite = critWeightedChance(src, out, "Ignite"),
		Shock = critWeightedChance(src, out, "Shock"),
		Chill = num(src.ChillChanceOnHit),
		Freeze = num(out.FreezeBuildupAvg),
		Electrocute = num(out.ElectrocuteBuildupAvg),
		Pin = num(out.PinBuildupAvg),
	}
end

local function readDuration(src, out, ailment)
	local k = ailment .. "Duration"
	if finite(src[k]) and src[k] > 0 then return src[k] end
	if finite(out[k]) and out[k] > 0 then return out[k] end
	return 0
end

local function readAilmentDurations(out)
	local src = statSource(out)
	return {
		Shock = readDuration(src, out, "Shock"),
		Ignite = readDuration(src, out, "Ignite"),
		Chill = readDuration(src, out, "Chill"),
		Bleed = readDuration(src, out, "Bleed"),
		Poison = readDuration(src, out, "Poison"),
	}
end

local function readChances(skillOut, sk)
	local modList = sk and sk.skillModList
	local cfg = sk and sk.skillCfg
	local blind = modList and modList:Sum("BASE", cfg, "BlindChance") or 0
	local daze = modList and modList:Sum("BASE", cfg, "DazeChance") or 0
	local impaleMod = modList and modList:Sum("BASE", cfg, "ImpaleChance") or 0
	local impaleOut = num(skillOut.ImpaleChance)
	local inflictExposure = modList and modList:Flag(cfg, "InflictExposure") or false
	local fireExp = inflictExposure and 100 or (modList and modList:Sum("BASE", cfg, "FireExposureChance") or 0)
	local coldExp = inflictExposure and 100 or (modList and modList:Sum("BASE", cfg, "ColdExposureChance") or 0)
	local lightningExp = inflictExposure and 100 or (modList and modList:Sum("BASE", cfg, "LightningExposureChance") or 0)
	return {
		Blind = num(blind),
		Daze = num(daze),
		Impale = math.max(num(impaleMod), impaleOut),
		FireExposure = num(fireExp),
		ColdExposure = num(coldExp),
		LightningExposure = num(lightningExp),
	}
end

local function findMatchingSkill(skillList, target)
	local targetEffect = target and target.activeEffect
	local targetSrc = targetEffect and targetEffect.srcInstance
	local targetId = targetEffect and targetEffect.grantedEffect and targetEffect.grantedEffect.id
	local fallback
	for _, cand in ipairs(skillList or {}) do
		if cand.socketGroup == target.socketGroup then
			local eff = cand.activeEffect
			local id = eff and eff.grantedEffect and eff.grantedEffect.id
			if id == targetId then
				if targetSrc and eff.srcInstance == targetSrc then
					return cand
				end
				if not fallback then fallback = cand end
			end
		end
	end
	return fallback
end

local function resolveSkillEnv(b, env, player, baseOut, sk, groupIndexByRef)
	if sk == player.mainSkill then
		return baseOut, sk
	end
	local calcs = b.calcsTab.calcs
	local uuid = cacheSkillUUID(sk, env)
	local cache = GlobalCache and GlobalCache.cachedData and GlobalCache.cachedData.MAIN
	local cached = cache and cache[uuid]
	local limited = cached and cached.Env and cached.Env.limitedSkills and next(cached.Env.limitedSkills) ~= nil
	if not (cached and cached.Env and cached.Env.player and cached.Env.player.output) or limited then
		calcs.buildActiveSkill(env, "MAIN", sk, uuid)
		cache = GlobalCache and GlobalCache.cachedData and GlobalCache.cachedData.MAIN
		cached = cache and cache[uuid]
	end
	if cached and cached.Env and cached.Env.player and cached.Env.player.output and cached.Env.player.mainSkill then
		return cached.Env.player.output, cached.Env.player.mainSkill
	end
	-- Fallback: build a dedicated per-skill CALCULATOR env (Calcs.lua:254-268, 489-513)
	-- so chances/crit/speed/ailments never fall back to main-env values.
	local skillOverride = {}
	if sk.socketGroup then
		skillOverride.weaponSet = sk.socketGroup.usingSkillSet
		skillOverride.mainSocketGroup = groupIndexByRef[sk.socketGroup]
	end
	local fullEnv = calcs.initEnv(b, "CALCULATOR", skillOverride)
	if fullEnv and fullEnv.player then
		local matched = findMatchingSkill(fullEnv.player.activeSkillList, sk)
		if matched then
			fullEnv.player.mainSkill = matched
			calcs.perform(fullEnv, true)
			return fullEnv.player.output or {}, fullEnv.player.mainSkill
		end
	end
	return {}, nil
end

-- R-09j: the skill's own Multiplier:ComboStacksMax, read on its own env (resolveSkillEnv) like the
-- other per-skill reads; 0 when that env could not be built.
local function readComboStacksMax(skillObj)
	if not (skillObj and skillObj.skillModList) then return 0 end
	return num(skillObj.skillModList:Sum("BASE", skillObj.skillCfg, "Multiplier:ComboStacksMax"))
end

-- R-09u: the supports of a skill that break Armour with its Physical hits and give an Endurance Charge when they
-- break it fully (Armour Break II and III). PoB2 has no number for the break and raises no CanArmourBreak for them:
-- the charge is a stat of the gem, the break is only in its text. None on a skill without Physical hit damage or
-- that cannot break Armour (Leap Slam, a support such as Exploit Weakness).
local BREAK_CHARGE_STAT = "surpassing_chance_%_to_gain_endurance_charge_per_monster_power_on_full_armour_break"

local function hasStat(ge, stat)
	for _, set in ipairs(ge.statSets or {}) do
		for _, s in ipairs(set.constantStats or {}) do
			if s[1] == stat then return true end
		end
	end
	return false
end

-- With two weapons PoB2 keeps each hand's hit apart: either one is enough.
local function dealsPhysicalHit(out)
	for _, hand in ipairs({ "MainHand", "OffHand" }) do
		local src = out[hand]
		if type(src) == "table" and finite(src.HitChance) and num(src.PhysicalHitAverage) > 0 then
			return true
		end
	end
	return num(statSource(out).PhysicalHitAverage) > 0
end

local function readBreakChargeSupports(sk, skillOut, skillObj)
	local out = {}
	local modList = skillObj and skillObj.skillModList
	if modList and dealsPhysicalHit(skillOut)
		and not modList:Flag(skillObj.skillCfg, "CannotArmourBreak") then
		for i, eff in ipairs(sk.effectList or {}) do
			local ge = i > 1 and eff.grantedEffect
			if ge and hasStat(ge, BREAK_CHARGE_STAT)
				and (ge.description or ""):find("causing those Hits to Break Armour", 1, true) then
				out[#out + 1] = effectName(eff)
			end
		end
		table.sort(out)
	end
	return setmetatable(out, AS_ARRAY)
end

local function readPassives(b, env)
	local keystones, notables = {}, {}
	local seenK, seenN = {}, {}
	local allocNodes = (b.spec and b.spec.allocNodes) or {}
	for _, node in pairs(allocNodes) do
		if type(node) == "table" and type(node.dn) == "string" and node.dn ~= "" then
			local name = StripEscapes(node.dn)
			if node.type == "Keystone" and not seenK[name] then
				seenK[name] = true
				keystones[#keystones + 1] = name
			elseif node.type == "Notable" then
				-- PoB gates weapon-set-point passives on Condition:WeaponSet{1,2,3} (CalcSetup.lua:348-361).
				local ws = (node.allocMode == 1 or node.allocMode == 2 or node.allocMode == 3) and node.allocMode or 0
				local key = name .. "\0" .. tostring(ws)
				if not seenN[key] then
					seenN[key] = true
					notables[#notables + 1] = { name = name, weaponSet = ws }
				end
			end
		end
	end
	-- Include all keystones PoB actually applied, including item-granted keystones
	-- (e.g. Crown of Thorns -> Pain Attunement), populated by mergeKeystones (CalcPerform.lua:147-156,1200-1201).
	for kName, applied in pairs((env and env.keystonesAdded) or {}) do
		if applied and type(kName) == "string" and kName ~= "" then
			local name = StripEscapes(kName)
			if not seenK[name] then
				seenK[name] = true
				keystones[#keystones + 1] = name
			end
		end
	end
	table.sort(keystones)
	table.sort(notables, function(a, c)
		if a.name ~= c.name then return a.name < c.name end
		return a.weaponSet < c.weaponSet
	end)
	return {
		keystones = setmetatable(keystones, AS_ARRAY),
		notables = setmetatable(notables, AS_ARRAY),
	}
end

local function isSlotApplied(slot, item, items, env)
	local slotName = slot.slotName or ""
	local modDB = env and env.modDB
	local hasExtraRing = modDB and modDB:Flag(nil, "AdditionalRingSlot")
	-- CalcSetup.lua:1217-1219: Ring 3 is ignored without AdditionalRingSlot.
	if slotName == "Ring 3" and not hasExtraRing then
		return false
	end
	-- CalcSetup.lua:1361-1363: Helmet is disabled under CanNotUseHelm.
	if slotName == "Helmet" and modDB and modDB:Flag(nil, "CanNotUseHelm") then
		return false
	end
	-- CalcSetup.lua:1446-1455: equipment jewel sockets require a valid parent item with enough jewel sockets.
	if slot.parentSlot then
		if slot.parentSlot.slotName == "Ring 3" and not hasExtraRing then
			return false
		end
		local parentId = slot.parentSlot.selItemId
		local parentItem = (parentId and parentId ~= 0) and items[parentId] or nil
		if not parentItem or (parentItem.jewelSocketCount or 0) < (slot.slotNum or 1) then
			return false
		end
	end
	local ws = slot.weaponSet or 0
	if ws == 0 then
		if item.type == "Flask" then
			-- CalcSetup.lua:1426-1429 (after DisablesItem at CalcSetup.lua:1358-1410).
			return env and env.flasks and env.flasks[item] == true
		elseif item.type == "Charm" then
			-- CalcSetup.lua:1438-1441.
			return env and env.charms and env.charms[item] == true
		elseif slotName == "Amulet" and env and env.talismanModList then
			-- CalcSetup.lua:1549-1555, CalcPerform.lua:1230-1233 (Necromantic Talisman).
			return true
		end
		-- CalcSetup.lua:1472: applied items are recorded in env.player.itemList[slotName].
		return env and env.player and env.player.itemList and env.player.itemList[slotName] == item
	end
	-- Weapon slots (weaponSet 1, 2 or 3, ItemsTab.lua:222,235,241; CalcSetup.lua:1255-1260).
	local appliedName = (ws == 2) and slotName:gsub(" Swap", "")
		or (ws == 3) and slotName:gsub(" Set 3", "")
		or slotName
	if env and ws == env.weaponSet then
		return env.player and env.player.itemList and env.player.itemList[appliedName] == item
	end
	local altEnv = env and env.weaponSetEnvs and env.weaponSetEnvs[ws]
	if altEnv and altEnv.player and altEnv.player.itemList then
		return altEnv.player.itemList[appliedName] == item
	end
	return true
end

local function readUniques(b, env)
	local out = {}
	local itemsTab = b.itemsTab or {}
	local items = itemsTab.items or {}
	for _, slot in ipairs(itemsTab.orderedSlots or {}) do
		if not slot.nodeId then
			local id = slot.selItemId
			local item = (id and id ~= 0) and items[id] or nil
			if item and (item.rarity == "UNIQUE" or item.rarity == "RELIC") and isSlotApplied(slot, item, items, env) then
				local ws = (slot.weaponSet == 1 or slot.weaponSet == 2 or slot.weaponSet == 3) and slot.weaponSet or 0
				out[#out + 1] = {
					name = StripEscapes(item.title or item.name or ""),
					slot = slot.slotName or "",
					weaponSet = ws,
				}
			end
		end
	end
	local spec = b.spec or {}
	local allocNodes = spec.allocNodes or {}
	local itemList = env and env.player and env.player.itemList or {}
	local nodeIds = {}
	for nodeId, itemId in pairs(spec.jewels or {}) do
		if type(nodeId) == "number" and type(itemId) == "number" and itemId > 0 and allocNodes[nodeId] and items[itemId] then
			nodeIds[#nodeIds + 1] = nodeId
		end
	end
	table.sort(nodeIds)
	for _, nodeId in ipairs(nodeIds) do
		local item = items[spec.jewels[nodeId]]
		local slotName = "Jewel " .. tostring(nodeId)
		-- CalcSetup.lua:1262-1292,1472: only jewels that pass allocation, slot validity, and jewel limits enter itemList.
		if item and (item.rarity == "UNIQUE" or item.rarity == "RELIC") and itemList[slotName] == item then
			local node = allocNodes[nodeId]
			local ws = (node and (node.allocMode == 1 or node.allocMode == 2 or node.allocMode == 3)) and node.allocMode or 0
			out[#out + 1] = {
				name = StripEscapes(item.title or item.name or ""),
				slot = slotName,
				weaponSet = ws,
			}
		end
	end
	return setmetatable(out, AS_ARRAY)
end

local function indexGroups(b)
	local groupIndexByRef = {}
	for i, g in ipairs(b.skillsTab.socketGroupList or {}) do
		groupIndexByRef[g] = i
	end
	return groupIndexByRef
end

-- R-09x: the Poison chance of each named skill, in the order of readCurrentSignals' `skills`.
local function readPoisonChances(b)
	local env = b.calcsTab.mainEnv
	local groupIndexByRef = indexGroups(b)
	local chances = {}
	for _, sk in ipairs(env.player.activeSkillList or {}) do
		if skillName(sk) ~= "" then
			local skillOut = resolveSkillEnv(b, env, env.player, b.calcsTab.mainOutput, sk, groupIndexByRef)
			chances[#chances + 1] = readAilments(skillOut).Poison
		end
	end
	return chances
end

local function readCurrentSignals(b)
	local env = b.calcsTab.mainEnv
	local player = env.player
	local modDB = player.modDB
	local out = b.calcsTab.mainOutput
	local ms = player.mainSkill

	local maxRage = out.MaximumRage
	if not finite(maxRage) then
		local skillCfg = ms and ms.skillCfg or nil
		maxRage = modDB:Sum("BASE", skillCfg, "MaximumRage") * calcLib.mod(modDB, nil, "MaximumRage")
	end

	local comboMax = 0
	if ms and ms.skillModList then
		local v = ms.skillModList:Sum("BASE", ms.skillCfg, "Multiplier:ComboStacksMax")
		if finite(v) and v > comboMax then comboMax = v end
	end
	if comboMax == 0 then
		for _, sk in ipairs(player.activeSkillList or {}) do
			if sk.skillModList then
				local v = sk.skillModList:Sum("BASE", sk.skillCfg, "Multiplier:ComboStacksMax")
				if finite(v) and v > comboMax then comboMax = v end
			end
		end
	end

	local mainSkill = {
		name = skillName(ms),
		skillTypes = skillTypeList(ms),
	}
	local flags = {
		CanGainRage = not not modDB:Flag(nil, "Condition:CanGainRage"),
		CanWither = not not (modDB:Flag(nil, "Condition:CanWither") or (modDB:Max(nil, "WitherEffectStack") or 0) > 0),
		ApplyCriticalWeakness = not not modDB:Flag(nil, "ApplyCriticalWeakness"),
		CanHaveTailwind = not not modDB:Flag(nil, "Condition:CanHaveTailwind"),
		CanArmourBreak = not not modDB:GetCondition("CanArmourBreak"),
		CanApplyFireExposure = not not modDB:GetCondition("CanApplyFireExposure"),
		CanApplyColdExposure = not not modDB:GetCondition("CanApplyColdExposure"),
		CanApplyLightningExposure = not not modDB:GetCondition("CanApplyLightningExposure"),
		Onslaught = not not (modDB:GetCondition("Onslaught") or modDB:Flag(nil, "Onslaught")),
		ArcaneSurge = not not (modDB:GetCondition("ArcaneSurge") or modDB:GetCondition("AffectedByArcaneSurge")),
		UnholyMight = not not (modDB:Flag(nil, "UnholyMight") or modDB:GetCondition("UnholyMight")),
		EldritchEmpowerment = not not modDB:Flag(nil, "EldritchEmpowerment"),
		Unravelling = not not modDB:Flag(nil, "Unravelling"),
		HaveMaximumPowerCharges = not not modDB:Flag(nil, "HaveMaximumPowerCharges"),
		HaveMaximumFrenzyCharges = not not modDB:Flag(nil, "HaveMaximumFrenzyCharges"),
		HaveMaximumEnduranceCharges = not not modDB:Flag(nil, "HaveMaximumEnduranceCharges"),
		LowLife = not not modDB:GetCondition("LowLife"),
		FullLife = not not modDB:GetCondition("FullLife"),
	}
	local maxima = {
		PowerChargesMax = num(out.PowerChargesMax),
		FrenzyChargesMax = num(out.FrenzyChargesMax),
		EnduranceChargesMax = num(out.EnduranceChargesMax),
		MaximumRage = num(maxRage),
		ComboStacksMax = num(comboMax),
		WindDancerStacksLimit = num(modDB:Sum("BASE", nil, "Multiplier:WindDancerStacksLimit")),
		ScavengedPlatingStacksLimit = num(modDB:Sum("BASE", nil, "Multiplier:ScavengedPlatingStacksLimit")),
		EnergyShield = num(out.EnergyShield),
		Life = num(out.Life),
		MaximumValour = num(modDB:Sum("BASE", nil, "MaximumValour")),
	}

	local groupIndexByRef = indexGroups(b)

	local skills = {}
	-- R-17m: each skill's 1-based index within its group, counted over activeSkillList as PoB does
	-- to find a group's selected skill (SkillsTab.lua:1427-1429); unnamed skills count too.
	local groupSkillIndex = {}
	for _, sk in ipairs(player.activeSkillList or {}) do
		local name = skillName(sk)
		local skillIdx
		if sk.socketGroup then
			groupSkillIndex[sk.socketGroup] = (groupSkillIndex[sk.socketGroup] or 0) + 1
			skillIdx = groupSkillIndex[sk.socketGroup]
		end
		if name ~= "" then
			local groupIdx = (sk.socketGroup and groupIndexByRef[sk.socketGroup]) or 0
			local weaponSet = (sk.socketGroup and sk.socketGroup.usingSkillSet) or env.weaponSet or 1
			local skillOut, skillObj = resolveSkillEnv(b, env, player, out, sk, groupIndexByRef)
			skills[#skills + 1] = {
				name = name,
				group = groupIdx,
				weaponSet = weaponSet,
				skillTypes = skillTypeList(sk),
				supports = skillSupports(sk),
				breakChargeSupports = readBreakChargeSupports(sk, skillOut, skillObj),
				ailments = readAilments(skillOut),
				ailmentDurations = readAilmentDurations(skillOut),
				chances = readChances(skillOut, skillObj),
				critChance = num(skillOut.CritChance),
				speed = num(skillOut.Speed),
				hitChance = readHitChance(skillOut),
				hitRate = readHitRate(skillOut),
				comboStacksMax = readComboStacksMax(skillObj),
				skill = skillIdx,
			}
		end
	end

	return {
		mainSkill = mainSkill,
		passives = readPassives(b, env),
		uniques = readUniques(b, env),
		flags = flags,
		maxima = maxima,
		skills = setmetatable(skills, AS_ARRAY),
	}
end

function M.read(b, p, deps)
	local values = (p and p.values) or {}
	assert(type(values) == "table", "configSignals values must be a table")
	local entries = {}
	for k, v in pairs(values) do
		assert(type(k) == "string", "configSignals key must be a string")
		local val = v
		if val == deps.jsonNull then val = nil end
		entries[#entries + 1] = { key = k, val = val }
	end
	table.sort(entries, function(a, c) return a.key < c.key end)

	local _, undoConfig = deps.snapshotConfig(b)
	local restoreFlasks = deps.snapshotFlasksAndCharms(b)

	local function apply(list)
		deps.applyConfigState(b, {
			entries = list,
			reset = true,
			customMods = {},
			toggleAll = true,
		})
		deps.recalc()
	end

	local ok, signals = pcall(function()
		apply(entries)
		local read = readCurrentSignals(b)
		-- R-09x: read again with the enemy Poisoned: "against Enemies that are not Poisoned" then gives nothing.
		local poisons = false
		for _, skill in ipairs(read.skills) do
			poisons = poisons or skill.ailments.Poison > 0
		end
		if poisons then
			local ticked = { { key = "conditionEnemyPoisoned", val = true } }
			for _, entry in ipairs(entries) do
				if entry.key ~= "conditionEnemyPoisoned" then ticked[#ticked + 1] = entry end
			end
			apply(ticked)
			for i, chance in ipairs(readPoisonChances(b)) do
				read.skills[i].poisonChanceWhenPoisoned = chance
			end
		end
		return read
	end)

	local restoreOk, restoreErr = pcall(function()
		restoreFlasks()
		undoConfig()
		deps.recalc()
	end)

	if not ok then
		if not restoreOk then
			error(tostring(signals) .. " (restore failed: " .. tostring(restoreErr) .. ")", 0)
		end
		error(signals, 0)
	end
	if not restoreOk then error(restoreErr, 0) end

	return { signals = signals }
end

return M
