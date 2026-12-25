-- poe2-guide-check: read-only build facts for R-07 diffing.
-- Own code; returns plain tables ready for dkjson (arrays tagged, nulls as json.null).

local ownDir = arg[0]:match("^(.*)[/\\]") or "."
local skillName = dofile(ownDir .. "/skill-name.lua")
local uncounted = dofile(ownDir .. "/uncounted.lua")
local socketable = dofile(ownDir .. "/socketable.lua")

local M = {}

local function asArray(t)
	return setmetatable(t, { __jsontype = "array" })
end

-- R-07-choice: the option saved on a multiple-choice node, or nil (not a choice node, or none saved).
-- The label is the one of PoB's popup (TreeTab.lua ModifyVariantPopup): options that share a name
-- also carry their stats.
local function readChoice(spec, id, override)
	local treeNode = spec.tree and spec.tree.nodes and spec.tree.nodes[id]
	local effectId = override and override.variantEffectId
	if not (treeNode and treeNode.isMultipleChoiceVariant and effectId) then return nil end
	local chosen, sameName = nil, 0
	for _, option in ipairs(treeNode.options or {}) do
		if option.effectId == effectId then chosen = option end
	end
	if not chosen then return nil end
	for _, option in ipairs(treeNode.options) do
		if option.name == chosen.name then sameName = sameName + 1 end
	end
	local label = chosen.name or ""
	if sameName > 1 then label = label .. ": " .. table.concat(chosen.stats or {}, "; ") end
	return { node = treeNode.name or treeNode.dn or "", effectId = effectId, name = label }
end

-- R-08-path: the passives this build may take with no path to them (PassiveSpec.lua BuildAllDependsAndPaths fills
-- `intuitiveLeapLikesAffecting`), and the other classes' starts it may also start from, read as that function does.
-- Each is nil when empty.
local function freePassives(spec)
	local free, starts = {}, {}
	for id, node in pairs(spec.nodes or {}) do
		if type(id) == "number" and id < 65536 and next(node.intuitiveLeapLikesAffecting or {}) then free[#free + 1] = id end
	end
	local function addStart(className)
		local id = className and spec.tree.classStartNodeNameMap and spec.tree.classStartNodeNameMap[className]
		if id then starts[#starts + 1] = id end
	end
	for socketId, itemId in pairs(spec.jewels or {}) do
		local item = spec.allocNodes[socketId] and spec:GetJewel(itemId)
		addStart(item and item.jewelData and item.jewelData.alternateClassStart)
	end
	for _, node in pairs(spec.allocNodes or {}) do
		for _, className in ipairs(node.modList and node.modList:List(nil, "AlternateClassStart") or {}) do addStart(className) end
	end
	table.sort(free)
	table.sort(starts)
	return free[1] and asArray(free) or nil, starts[1] and asArray(starts) or nil
end

-- R-08-path: the passives a node is locked behind (tree data), nil when it is not.
local function neededFor(spec, node)
	local needs = {}
	for i, id in ipairs(node.unlockConstraint and node.unlockConstraint.nodes or {}) do
		needs[i] = { id = id, name = spec.nodes[id] and spec.nodes[id].dn or "" }
	end
	return needs[1] and asArray(needs) or nil
end

local function readTree(spec, json)
	local ids = {}
	for id, node in pairs(spec.allocNodes or {}) do
		if type(id) == "number" and id < 65536 and not (node.isGrantedPassive and node.isFreeAllocate) then
			ids[#ids + 1] = id
		end
	end
	table.sort(ids)

	local overrides = spec.hashOverrides or {}
	local nodes = asArray({})
	for i, id in ipairs(ids) do
		local node = spec.allocNodes[id]
		local override = overrides[id]
		local attribute = (override and override.isAttribute and override.dn) or json.null

		local linked = asArray({})
		local seen = {}
		for _, other in ipairs(node.linked or {}) do
			local otherId = other and other.id
			if type(otherId) == "number" and not seen[otherId] then
				seen[otherId] = true
				linked[#linked + 1] = otherId
			end
		end
		table.sort(linked)

		nodes[i] = {
			id = id,
			name = node.dn or "",
			type = node.type or "",
			ascendancy = node.ascendancyName or json.null,
			attribute = attribute,
			allocMode = node.allocMode or 0,
			linked = linked,
			-- R-09q: 1_0 quest-reward nodes (free, PoB2 CountAllocNodes skips isFreeAllocate): "fixed",
			-- or "choice" for an isMultipleChoiceVariant node; absent (nil) on every other node.
			questReward = node.isQuestReward and (node.isMultipleChoiceVariant and "choice" or "fixed") or nil,
			choice = readChoice(spec, id, override),
			needs = neededFor(spec, node),
			uncounted = uncounted.ofNode(node),
		}
	end

	local freeNodes, otherStarts = freePassives(spec)
	return {
		treeVersion = spec.treeVersion or "",
		className = spec.curClassName or "",
		ascendClassName = spec.curAscendClassName or "",
		nodes = nodes,
		freeNodes = freeNodes,
		otherStarts = otherStarts,
	}
end

-- R-11-item-lines: an item's readable text. Same layout as Item:BuildRaw, with only the mod lines PoB
-- applies (Item:GetModLineVariantCount, i.e. CheckModLineVariant), their rolls instead of ranges, and no
-- variant or crafting metadata.
-- Tags the tooltips turn into colours; every other tag is left out.
local KEPT_LINE_FLAGS = { "rune", "enchant", "fractured", "desecrated", "crafted", "mutated" }
-- Item fields BuildRaw prints as choices or crafting data; `base` is only read for "Base Type Id:".
local HIDDEN_ITEM_FIELDS = {
	variantList = true, variantGroups = true, versionList = true, baseList = true, baseLines = true,
	base = true, crafted = true,
}

-- The line as PoB prints it (itemLib.formatModLine), without its colour. A catalyst's bonus is not added
-- (spec R-11-item-lines); a rune line carries its scaling, as in BuildRaw.
local function shownModLine(modLine)
	local line = modLine.line
	local scalar = (modLine.augmentType or modLine.rune) and modLine.displayValueScalar
		and (modLine.valueScalar or 1) * modLine.displayValueScalar
	if scalar or modLine.range or modLine.corruptedRange then
		line = itemLib.applyRange(line, modLine.range or main.defaultItemAffixQuality, scalar or 1, modLine.corruptedRange)
	end
	return line
end

local function shownModLines(item, modLines)
	local out = {}
	for _, modLine in ipairs(modLines or {}) do
		if modLine.line and modLine.line ~= "" and not modLine.disabled then
			local line = shownModLine(modLine)
			-- PoB hides a mod whose roll is 0 (formatModLine).
			if not itemLib.isZeroValueLine(line) then
				local shown = { line = line, modLine = modLine }
				for _, flag in ipairs(KEPT_LINE_FLAGS) do shown[flag] = modLine[flag] end
				for _ = 1, item:GetModLineVariantCount(modLine) do out[#out + 1] = shown end
			end
		end
	end
	return out
end

-- BuildRaw run on a read-only view of the item, so the layout stays PoB's. Call after item:BuildRaw(),
-- which sets the rune lines' display scaling.
local function shownItemText(item)
	local view = {
		-- The rune lines below already carry their scaling.
		ApplySocketedRuneDisplayScalars = function() end,
	}
	for _, list in ipairs({ "runeModLines", "enchantModLines", "classRequirementModLines", "implicitModLines", "explicitModLines" }) do
		view[list] = shownModLines(item, item[list])
	end
	setmetatable(view, { __index = function(_, k)
		if HIDDEN_ITEM_FIELDS[k] then return nil end
		return item[k]
	end })
	return view:BuildRaw()
end

-- R-07-base-order: BuildRaw writes the `{base:N}` lines of a unique with several bases in pairs() order,
-- which changes from one engine to the next. PoB reads them by their tag, so each run is put in order of N.
local function sortBaseLines(text)
	local out, run = {}, {}
	local function flush()
		table.sort(run, function(a, b)
			if a.base ~= b.base then return a.base < b.base end
			return a.line < b.line
		end)
		for _, l in ipairs(run) do out[#out + 1] = l.line end
		run = {}
	end
	for line in (text .. "\n"):gmatch("(.-)\n") do
		local base = line:match("^{base:(%d+)}")
		if base then
			run[#run + 1] = { base = tonumber(base), line = line }
		else
			flush()
			out[#out + 1] = line
		end
	end
	flush()
	return table.concat(out, "\n")
end

local function makeItemFact(item)
	local raw = sortBaseLines(item:BuildRaw() or "")
	local text = sortBaseLines(shownItemText(item))
	return {
		name = item.title or item.name or "",
		rarity = item.rarity or "",
		text = text,
		-- PoB's own full text, when it is another one: what equips, rebuilds or compares an item reads it.
		raw = raw ~= text and raw or nil,
		uncounted = uncounted.ofItem(item, function(modLines) return shownModLines(item, modLines) end),
	}
end

-- R-07: PoB keeps the jewel stored for a socket the tree does not allocate, but only calculates the
-- allocated ones (CalcSetup.lua, env.allocNodes[slot.nodeId]); sockets granted by an item count.
function M.socketAllocated(build, nodeId)
	local spec = build.spec
	local env = build.calcsTab and build.calcsTab.mainEnv
	return ((spec and spec.allocNodes and spec.allocNodes[nodeId])
		or (env and env.allocNodes and env.allocNodes[nodeId])) ~= nil
end

-- R-07: the socket classes a jewel can move within; PoB counts some jewels in normal sockets only.
local function socketClass(spec, nodeId)
	local node = spec.nodes and spec.nodes[nodeId] or {}
	return node.sinister and "sinister" or node.containJewelSocket and "phylactery"
		or node.charmSocket and "charm" or "normal"
end

-- R-07: every charm worn, in slot order, and whether PoB counts it: ticked and within the charm limit
-- (CalcPerform.lua mergeCharms; one item in two slots counts once).
local function readCharms(build, limit)
	local itemsTab = build.itemsTab
	local charms, seen = asArray({}), {}
	for n = 1, 6 do
		local slot = itemsTab.slots and itemsTab.slots["Charm " .. n]
		local item = slot and itemsTab.items[slot.selItemId]
		if item and item.type == "Charm" then
			local counts = slot.active and not seen[item] and limit > 0
			if counts then
				seen[item] = true
				limit = limit - 1
			end
			charms[#charms + 1] = {
				slot = slot.slotName,
				base = item.baseName or "",
				counts = counts and true or false,
				unticked = not slot.active and true or nil,
			}
		end
	end
	return charms
end

local function readItems(build, json)
	local itemsTab = build.itemsTab or {}
	local items = itemsTab.items or {}

	local slots = asArray({})
	for _, slot in ipairs(itemsTab.orderedSlots or {}) do
		if not slot.nodeId then
			local id = slot.selItemId
			local item = (id and id ~= 0) and items[id] or nil
			slots[#slots + 1] = {
				slot = slot.slotName or "",
				item = item and makeItemFact(item) or json.null,
			}
		end
	end

	local spec = build.spec or {}
	local nodeIds = {}
	for nodeId, itemId in pairs(spec.jewels or {}) do
		if type(nodeId) == "number" and type(itemId) == "number" and itemId > 0 and items[itemId]
			and M.socketAllocated(build, nodeId) then
			nodeIds[#nodeIds + 1] = nodeId
		end
	end
	table.sort(nodeIds)

	local jewels = asArray({})
	for i, nodeId in ipairs(nodeIds) do
		local item = items[spec.jewels[nodeId]]
		local entry = {
			nodeId = nodeId,
			item = makeItemFact(item),
			base = item.baseName or "",
			socketClass = socketClass(spec, nodeId),
			-- Its position changes what PoB counts, so R-07 compares it per socket.
			perSocket = (item.jewelRadiusIndex or item.jewelRadiusLabel
				or (item.jewelData and item.jewelData.jewelIncEffectFromClassStart)) and true or nil,
		}
		if spec.ResolveGrantedPassiveNodes and item.modList then
			local granted, seen = {}, {}
			for _, mod in ipairs(item.modList) do
				if mod.name == "GrantedPassive" then
					for _, node in ipairs(spec:ResolveGrantedPassiveNodes(mod.value)) do
						if node.type == "Socket" and type(node.id) == "number" and not seen[node.id] then
							seen[node.id] = true
							granted[#granted + 1] = node.id
						end
					end
				end
			end
			if #granted > 0 then
				table.sort(granted)
				entry.grantedSockets = asArray(granted)
			end
		end
		jewels[i] = entry
	end

	local sockets = asArray({})
	for nodeId in pairs(itemsTab.sockets or {}) do
		if M.socketAllocated(build, nodeId) then
			sockets[#sockets + 1] = { nodeId = nodeId, socketClass = socketClass(spec, nodeId) }
		end
	end
	table.sort(sockets, function(a, b) return a.nodeId < b.nodeId end)

	local mainOutput = build.calcsTab and build.calcsTab.mainOutput
	local charmLimit = mainOutput and mainOutput.CharmLimit or 0
	local out = {
		slots = slots,
		jewels = jewels,
		sockets = sockets,
		charmLimit = charmLimit,
		charms = readCharms(build, charmLimit),
	}
	-- R-33c: PoB2 weapon-set count (Classes/ItemsTab.lua:1607-1611), read after calcs so AdditionalWeaponSet counts.
	if itemsTab.GetWeaponSetCount then
		local count = itemsTab:GetWeaponSetCount()
		if count == 2 or count == 3 then
			out.weaponSetCount = count
		end
	end
	return out
end

local function readSkills(build, json, tree, items)
	local skillsTab = build.skillsTab or {}
	local itemsTab = build.itemsTab or {}
	local hasSet3 = (items and items.weaponSetCount == 3)
		or (itemsTab.GetWeaponSetCount and itemsTab:GetWeaponSetCount() == 3)
	if not hasSet3 and tree and tree.nodes then
		for _, node in ipairs(tree.nodes) do
			if node.ascendancy == json.null and node.allocMode == 3 then
				hasSet3 = true
				break
			end
		end
	end
	local groups = asArray({})
	for _, group in ipairs(skillsTab.socketGroupList or {}) do
		local gems = asArray({})
		for _, gem in ipairs(group.gemList or {}) do
			local effect = gem.grantedEffect or (gem.gemData and gem.gemData.grantedEffect)
			local skillId = (gem.skillId and gem.skillId ~= "") and gem.skillId or json.null
			gems[#gems + 1] = {
				skillId = skillId,
				name = gem.nameSpec or "",
				support = effect ~= nil and effect.support == true,
				enabled = gem.enabled ~= false,
				level = gem.level or 0,
				corruptLevel = gem.corruptLevel or 0,
				quality = gem.quality or 0,
				uncounted = uncounted.ofGem(build, gem),
				grantedOnly = gem.fromTree and not socketable(gem) or nil,
			}
		end
		local label = (group.label and group.label ~= "") and group.label or json.null
		-- R-17m: the group's selected-skill list (group.displaySkillList, CalcSetup.lua:2426-2431: every
		-- non-support granted skill of its enabled gems, in gem order; refreshed only for groups in
		-- the calculated weapon set) and the index PoB selects in it (CalcSetup.lua:2396-2400).
		-- An empty name (a support-granted skill) keeps its slot so indices match PoB's.
		local skillNames = asArray({})
		for _, sk in ipairs(group.displaySkillList or {}) do
			skillNames[#skillNames + 1] = skillName(sk) or ""
		end
		local selectedSkill = 0
		if #skillNames > 0 then selectedSkill = math.min(#skillNames, group.mainActiveSkill or 1) end
		local entry = {
			label = label,
			source = group.source or json.null,
			-- In weapon set N when group.setN ~= false (SkillsTab.lua:302-303).
			set1 = group.set1 ~= false,
			set2 = group.set2 ~= false,
			enabled = group.enabled == true,
			gems = gems,
			skillNames = skillNames,
			selectedSkill = selectedSkill,
		}
		if hasSet3 then
			-- R-33d rule 3: emitted only on three-set builds (SkillsTab.lua:507-509).
			entry.set3 = group.set3 ~= false
		end
		groups[#groups + 1] = entry
	end
	local mainEnv = build.calcsTab and build.calcsTab.mainEnv
	local ws = mainEnv and mainEnv.weaponSet
	local mainSkillWeaponSet = (ws == 1 or ws == 2 or ws == 3) and ws or 1
	local dealsNo = {}
	local ms = mainEnv and mainEnv.player and mainEnv.player.mainSkill
	local sml = ms and ms.skillModList
	if sml and sml.Flag then
		local cfg = ms.skillCfg
		if sml:Flag(cfg, "DealNoPhysical") then dealsNo[#dealsNo + 1] = "Physical" end
		local fire = sml:Flag(cfg, "DealNoFire")
		local cold = sml:Flag(cfg, "DealNoCold")
		local lightning = sml:Flag(cfg, "DealNoLightning")
		if sml:Flag(cfg, "DealNoElemental") or (fire and cold and lightning) then
			dealsNo[#dealsNo + 1] = "Elemental"
		else
			if fire then dealsNo[#dealsNo + 1] = "Fire" end
			if cold then dealsNo[#dealsNo + 1] = "Cold" end
			if lightning then dealsNo[#dealsNo + 1] = "Lightning" end
		end
		if sml:Flag(cfg, "DealNoChaos") then dealsNo[#dealsNo + 1] = "Chaos" end
	end
	local out = {
		groups = groups,
		mainSkillWeaponSet = mainSkillWeaponSet,
	}
	if #dealsNo > 0 then
		out.mainSkillDealsNo = asArray(dealsNo)
	end
	return out
end

-- R-20: what PoB2 failed to load. A gem is unrecognised when no granted effect resolved for it
-- (SkillsTab.lua:1330-1349 leaves gemData and grantedEffect nil, errMsg "Unrecognised gem name");
-- an item with an unknown base is never registered (ItemsTab.lua:1275-1281), so Node compares
-- the XML's <Item id> list with itemIds.
-- R-35b: what a build saved before PoB2 v0.27.0 keeps of its quest rewards: the old config inputs, which PoB no
-- longer reads, with the loaded Spirit and the number of quest nodes allocated.
local function readQuestLoad(build)
	local inputs, nodes = {}, 0
	for key, value in pairs((build.configTab or {}).input or {}) do
		if type(key) == "string" and key:sub(1, 5) == "quest"
			and (type(value) == "string" or type(value) == "boolean") then
			inputs[key] = value
		end
	end
	for _, node in pairs(build.spec.allocNodes) do
		if node.isQuestReward then nodes = nodes + 1 end
	end
	return {
		inputs = setmetatable(inputs, { __jsontype = "object" }),
		nodes = nodes,
		spirit = build.calcsTab.mainOutput.Spirit or 0,
	}
end

local function readLoadCheck(build)
	local gems = asArray({})
	for _, group in ipairs((build.skillsTab or {}).socketGroupList or {}) do
		for _, gem in ipairs(group.gemList or {}) do
			local effect = gem.grantedEffect or (gem.gemData and gem.gemData.grantedEffect)
			if effect == nil then
				local name = (gem.nameSpec and gem.nameSpec ~= "" and gem.nameSpec)
					or (gem.skillId and gem.skillId ~= "" and gem.skillId)
					or gem.gemId
				if type(name) == "string" and name ~= "" then
					gems[#gems + 1] = name
				end
			end
		end
	end
	local itemIds = {}
	for id in pairs((build.itemsTab or {}).items or {}) do
		if type(id) == "number" then
			itemIds[#itemIds + 1] = id
		end
	end
	table.sort(itemIds)
	return {
		unrecognisedGems = gems,
		itemIds = asArray(itemIds),
		unallocatedPassives = asArray(build.poe2gcUnallocatedPassives or {}),
		questLoad = readQuestLoad(build),
	}
end

-- R-35: the passives the selected Spec of the loaded XML lists that PoB left unallocated after load
-- (e.g. PoB2 868135a unallocates nodes it cannot reach on its edited 0_5 tree). Spec order is
-- TreeTab's specList order, so treeTab.activeSpec (after any set switch) names the XML Spec. An id
-- the tree does not have (a build from another state of the same tree version) is listed too: PoB drops it
-- without a word (PassiveSpec.lua:484-496). Left out by design: ids from 65536 up (subgraph nodes PoB makes
-- up, kept as allocSubgraphNodes) and masteries without a saved selection (PassiveSpec.lua:487-488). Names
-- from spec.nodes, id as fallback.
function M.unallocatedPassives(build, xmlText)
	local out = {}
	local spec = build and build.spec
	if not (spec and type(xmlText) == "string" and common and common.xml) then return out end
	local ok, parsed = pcall(common.xml.ParseXML, xmlText)
	if not ok or type(parsed) ~= "table" then return out end
	local root = parsed[1]
	local specs = {}
	for _, section in ipairs(type(root) == "table" and root or {}) do
		if type(section) == "table" and section.elem == "Tree" then
			for _, child in ipairs(section) do
				if type(child) == "table" and child.elem == "Spec" then specs[#specs + 1] = child end
			end
		end
	end
	local specXml = specs[(build.treeTab and build.treeTab.activeSpec) or 1]
	local nodesAttr = specXml and specXml.attrib and specXml.attrib.nodes
	if type(nodesAttr) ~= "string" then return out end
	local seen = {}
	for hash in nodesAttr:gmatch("%d+") do
		local id = tonumber(hash)
		local node = spec.nodes and spec.nodes[id]
		if id and not node and id < 65536 and spec.nodes and not seen[id] then
			seen[id] = true
			out[#out + 1] = { id = id, name = "passive " .. id .. " (not in its passive tree)" }
		elseif id and node and not seen[id] and not spec.allocNodes[id]
			and not (node.type == "Mastery" and not (spec.masterySelections or {})[id]) then
			seen[id] = true
			out[#out + 1] = { id = id, name = (node.dn and node.dn ~= "" and node.dn) or tostring(id) }
		end
	end
	table.sort(out, function(a, c) return a.id < c.id end)
	return out
end

local function byteLess(a, b)
	return a < b
end

local function readConfig(build, json)
	local configTab = build.configTab or {}
	local setId = configTab.activeConfigSetId
	local configSet = (configTab.configSets or {})[setId] or {}
	local input = configTab.input or configSet.input or {}
	local varList = require("Modules.ConfigOptions")

	local seen = {}
	local options = {}
	for _, varData in ipairs(varList) do
		local key = varData.var
		if key and not seen[key] then
			seen[key] = true
			local v = input[key]
			local default = varData.defaultState
			if default == nil and varData.defaultIndex and varData.list then
				local entry = varData.list[varData.defaultIndex]
				default = entry and entry.val
			end
			local unset = v == nil
				or v == default
				or (varData.type == "check" and v == false and default ~= true)
				or (varData.type == "count" and v == 0)
				or (varData.type == "text" and v == "")
			if not unset then
				options[#options + 1] = {
					key = key,
					type = varData.type,
					value = v,
					default = default == nil and json.null or default,
				}
			end
		end
	end
	table.sort(options, function(a, b)
		return byteLess(a.key, b.key)
	end)

	local customMods = asArray({})
	for _, block in ipairs(configSet.customModsList or {}) do
		if block.enabled ~= false and type(block.text) == "string" and block.text ~= "" then
			customMods[#customMods + 1] = { title = block.title or "Default", text = block.text }
		end
	end
	if #customMods == 0 and type(input.customMods) == "string" and input.customMods ~= "" then
		customMods[1] = { title = "Default", text = input.customMods }
	end

	return {
		configSetId = tostring(setId),
		options = asArray(options),
		customMods = customMods,
	}
end

local function finite(v)
	return type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge
end

-- The Spirit counted twice because several skill groups have the same buff, which works once, and the skills it is
-- of. The copy that counts: the one in `added` (a group a change puts in), else the one an item or passive grants (of
-- two, the cheaper), and the player's own gem is off. Two minion or trigger gems both work and both count.
function M.doubledSpirit(env, added)
	local copies, doubled, notCounted = {}, 0, {}
	for _, skill in ipairs(env.player.activeSkillList) do
		local types, gem = skill.skillTypes, skill.activeEffect.srcInstance
		if skill.actor == env.player and skill.socketGroup and types[SkillType.Buff] and not skill.minion
			and not types[SkillType.Meta] then
			local id = skill.activeEffect.grantedEffect.id
			local buff = copies[id] or {}
			copies[id] = buff
			buff[#buff + 1] = skill
			if skill.socketGroup == added then
				buff.added = true
			elseif gem and (gem.fromItem or gem.fromTree) then
				local spirit = skill.skillData.SpiritReservedBase or 0
				if not buff.granted or spirit < (buff.granted.skillData.SpiritReservedBase or 0) then buff.granted = skill end
			end
		end
	end
	for _, buff in pairs(copies) do
		for _, skill in ipairs(buff) do
			local counts = not buff.granted
			if buff.added then counts = skill.socketGroup == added
			elseif buff.granted then counts = skill == buff.granted end
			if not counts then
				doubled = doubled + (skill.skillData.SpiritReservedBase or 0)
				notCounted[skill] = true
			end
		end
	end
	return doubled, notCounted
end

local function readSpirit(build)
	local out = (build.calcsTab and build.calcsTab.mainOutput) or {}
	local total = finite(out.Spirit) and out.Spirit or 0
	local unreserved = finite(out.SpiritUnreserved) and out.SpiritUnreserved or total
	local actor = build.calcsTab and build.calcsTab.mainEnv and build.calcsTab.mainEnv.player
	local notCounted = {}
	if actor and actor.activeSkillList then
		local doubled
		doubled, notCounted = M.doubledSpirit(build.calcsTab.mainEnv)
		unreserved = unreserved + doubled
	end
	local reserved = total - unreserved

	local skillsTab = build.skillsTab or {}
	local groupIndexByRef = {}
	for i, group in ipairs(skillsTab.socketGroupList or {}) do
		groupIndexByRef[group] = i
	end

	local groups = asArray({})
	if actor and actor.activeSkillList then
		for _, activeSkill in ipairs(actor.activeSkillList) do
			local sg = activeSkill.socketGroup
			if sg and sg.enabled == true then
				local sd = activeSkill.skillData or {}
				local base = finite(sd.SpiritReservedBase) and sd.SpiritReservedBase or 0
				local pct = finite(sd.SpiritReservedPercent) and sd.SpiritReservedPercent or 0
				if base > 0 or pct > 0 then
					local ae = activeSkill.activeEffect
					local rawName = skillName(activeSkill)
						or (ae and ae.gemData and ae.gemData.name)
						or (ae and ae.srcInstance and ae.srcInstance.nameSpec)
						or sg.label
						or ""
					local name = StripEscapes and StripEscapes(rawName) or rawName
					local entry = {
						group = groupIndexByRef[sg] or 0,
						name = name,
						reserved = base,
						notCounted = notCounted[activeSkill],
					}
					if pct > 0 then
						entry.reservedPercent = pct
					end
					groups[#groups + 1] = entry
				end
			end
		end
	end

	return {
		total = total,
		reserved = reserved,
		unreserved = unreserved,
		groups = groups,
	}
end

-- R-11h: the fixed quest rewards whose own modifiers give Spirit and that the loaded build does not have: names,
-- flat sum. Not all the Spirit the missing rewards give: more Life is more Spirit in some builds.
function M.missingQuestSpirit(build)
	local names, flat = asArray({}), 0
	for _, node in pairs(build.spec.nodes) do
		if node.isQuestReward and not node.isMultipleChoiceVariant and not node.alloc then
			local spirit = 0
			for _, mod in ipairs(node.modList or {}) do
				if mod.name == "Spirit" and mod.type == "BASE" then spirit = spirit + mod.value end
			end
			if spirit ~= 0 then
				names[#names + 1] = node.dn
				flat = flat + spirit
			end
		end
	end
	table.sort(names)
	return { names = names, flat = flat }
end

function M.read(build, json)
	assert(build and build.spec, "no build loaded")
	json = json or require("dkjson")
	local tree = readTree(build.spec, json)
	local items = readItems(build, json)
	return {
		tree = tree,
		items = items,
		skills = readSkills(build, json, tree, items),
		config = readConfig(build, json),
		spirit = readSpirit(build),
		loadCheck = readLoadCheck(build),
	}
end

return M
