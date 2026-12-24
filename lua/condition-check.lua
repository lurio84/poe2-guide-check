-- poe2-guide-check: the PoB2 config conditions a change depends on (R-10d).
-- Own code; loaded by bridge.lua via dofile.
--
-- PoB2 tags a conditional modifier with the condition it needs ({ type = "Condition", var = "FullMana" }).
-- So what a gem, item or passive depends on is read from its own modifiers, never from its text.

local M = {}

local AS_ARRAY = { __jsontype = "array" }

local function names(field, var)
	if type(field) ~= "table" then return field == var end
	for _, v in ipairs(field) do
		if v == var then return true end
	end
	return false
end

-- PoB2 config checkboxes by the condition they set: apply() run on empty mod lists says which. Several can set
-- one condition ("Are you on Shocked Ground?" implies Shocked, "Whirlwind gained Lightning Element" sets the
-- enemy's), so the condition's own is taken: the one PoB2 shows for it (ifCond, ifEnemyCond), then one that is not
-- about a single skill, then the one that sets the fewest; on a tie, PoB2's order.
-- Returned as { player = { var = option }, enemy = { ... } }.
local optionsCache
local function conditionOptions(configOptions)
	if optionsCache then return optionsCache end
	local out, best = { player = {}, enemy = {} }, { player = {}, enemy = {} }
	for _, varData in ipairs(configOptions) do
		if varData.var and varData.apply and varData.type == "check" then
			local lists = { player = new("ModList"):ModList(), enemy = new("ModList"):ModList() }
			if pcall(varData.apply, true, lists.player, lists.enemy) then
				local shownFor = { player = varData.ifCond, enemy = varData.ifEnemyCond }
				local size = #lists.player + #lists.enemy + (varData.ifSkill and 100 or 0)
				for actor, list in pairs(lists) do
					for _, mod in ipairs(list) do
						local var = type(mod.name) == "string" and mod.name:match("^Condition:(.+)$")
						if var then
							local rank = names(shownFor[actor], var) and 0 or size
							if not best[actor][var] or rank < best[actor][var] then
								out[actor][var], best[actor][var] = varData, rank
							end
						end
					end
				end
			end
		end
	end
	optionsCache = out
	return out
end

local function tagVars(tag)
	return tag.varList or { tag.var }
end

local function record(found, actor, var, neg)
	local key = actor .. "\0" .. var
	local seen = found[key]
	if not seen then
		seen = { actor = actor, var = var }
		found[key] = seen
	end
	if neg then seen.without = true else seen.with = true end
end

-- The conditions one modifier needs. `actor` is whose modifier it is: a plain Condition tag reads that actor,
-- an ActorCondition the one it names. Modifiers wrapped in another (EnemyModifier, auras) are read too.
local function scanMod(found, mod, actor)
	for _, tag in ipairs(mod) do
		if tag.type == "IgnoreCond" then break end
		local target
		if tag.type == "Condition" then
			target = actor
		elseif tag.type == "ActorCondition" and (tag.var or tag.varList) then
			target = tag.actor == "enemy" and (actor == "enemy" and "player" or "enemy") or "player"
		end
		if target then
			for _, var in ipairs(tagVars(tag)) do record(found, target, var, tag.neg) end
		end
	end
	local inner = type(mod.value) == "table" and mod.value.mod
	if type(inner) == "table" then
		scanMod(found, inner, mod.name == "EnemyModifier" and "enemy" or mod.name == "MinionModifier" and "minion" or actor)
	end
end

local function scanList(found, list)
	for _, mod in ipairs(list or {}) do scanMod(found, mod, "player") end
end

-- A gem's modifiers exist only once PoB2 has built its skill, so they are read from the build's own calculation:
-- it lists every conditional modifier in use by condition (Calcs.lua, conditionsUsed). PoB2 also puts each fire
-- and cold modifier under Ignited and Frozen there, so a modifier counts only when its own tag names the condition.
local function scanSkill(found, env, skillId)
	local source = "Skill:" .. skillId
	for actor, used in pairs({ player = env.conditionsUsed, enemy = env.enemyConditionsUsed }) do
		for var, mods in pairs(used or {}) do
			for _, mod in ipairs(mods) do
				if mod.source == source then
					for _, tag in ipairs(mod) do
						if tag.type == "Condition" or tag.type == "ActorCondition" then
							for _, v in ipairs(tagVars(tag)) do
								if v == var then record(found, actor, var, tag.neg) end
							end
						end
					end
				end
			end
		end
	end
end

local function scanNode(found, node)
	if node then scanList(found, node.modList) end
end

local function scanItem(found, spec, item)
	if not item then return end
	local list = item.modList or (item.slotModList and item.slotModList[1])
	scanList(found, list)
	for _, mod in ipairs(list or {}) do
		if mod.name == "GrantedPassive" then
			for _, node in ipairs(spec:ResolveGrantedPassiveNodes(mod.value)) do scanNode(found, node) end
		end
	end
end

local function slotItem(b, slotName)
	local slot = b.itemsTab.slots[slotName]
	return slot and b.itemsTab.items[slot.selItemId]
end

local function gemEffect(gem)
	return (gem.gemData and gem.gemData.grantedEffect) or gem.grantedEffect
end

-- Every enabled gem of a socket group, or only the support called `name`.
local function scanGroup(found, b, index, name)
	local group = b.skillsTab.socketGroupList[index]
	for _, gem in ipairs(group and group.gemList or {}) do
		local effect = gem.enabled and gemEffect(gem)
		if effect and (name == nil or (effect.support and (effect.name or gem.nameSpec) == name)) then
			scanSkill(found, b.calcsTab.mainEnv, effect.id)
		end
	end
end

-- One part of a change: { kind = "skill", id } | { kind = "slot", slot } | { kind = "text", text } |
-- { kind = "jewel", nodeId } | { kind = "node", nodeId } | { kind = "group", group } |
-- { kind = "support", group, name } | { kind = "own-group", group }: the user's group `group`, which is off there and so
-- read by its gems on the guide's build. `b` is the build that has the part.
local PARTS = {
	skill = function(found, b, part) scanSkill(found, b.calcsTab.mainEnv, part.id) end,
	slot = function(found, b, part) scanItem(found, b.spec, slotItem(b, part.slot)) end,
	text = function(found, b, part) scanItem(found, b.spec, new("Item"):Item(part.text)) end,
	jewel = function(found, b, part) scanItem(found, b.spec, b.itemsTab.items[b.spec.jewels[part.nodeId]]) end,
	node = function(found, b, part) scanNode(found, b.spec.nodes[part.nodeId]) end,
	group = function(found, b, part) scanGroup(found, b, part.group) end,
	support = function(found, b, part) scanGroup(found, b, part.group, part.name) end,
	["own-group"] = function(found, b, part, user)
		local group = user.skillsTab.socketGroupList[part.group]
		for _, gem in ipairs(group and group.gemList or {}) do
			local effect = gemEffect(gem)
			if effect then scanSkill(found, b.calcsTab.mainEnv, effect.id) end
		end
	end,
}

-- For each change (`changes[i] = { gains = parts, losses = parts }`, seen from the user's build): the config
-- checkboxes its modifiers depend on, whether each is on in the user's config now, and which side names it.
function M.read(user, guide, changes, configOptions)
	local options = conditionOptions(configOptions)
	local input = user.configTab.input
	local out = {}
	for i, change in ipairs(changes) do
		local byOption, list = {}, {}
		for side, b in pairs({ gains = guide, losses = user }) do
			local found = {}
			for _, part in ipairs(change[side] or {}) do
				local scan = assert(PARTS[part.kind], "unknown change part " .. tostring(part.kind))
				scan(found, b, part, user)
			end
			for _, cond in pairs(found) do
				local option = (options[cond.actor] or {})[cond.var]
				if option then
					local entry = byOption[option.var]
					if not entry then
						local on = input[option.var]
						if on == nil then on = option.defaultState end
						entry = { key = option.var, label = StripEscapes(option.label), on = on == true }
						byOption[option.var] = entry
						list[#list + 1] = entry
					end
					entry[side] = entry[side] or {}
					if cond.with then entry[side].with = true end
					if cond.without then entry[side].without = true end
				end
			end
		end
		table.sort(list, function(a, c) return a.key < c.key end)
		out[i] = setmetatable(list, AS_ARRAY)
	end
	return setmetatable(out, AS_ARRAY)
end

local COMPARED_NODES = { Normal = true, Notable = true, Keystone = true }

-- Leaves in the guide entry only the rows named by `keys` (Compare row keys), so ComparePowerBuilder measures
-- just those: same calculation, fewer candidates. The entry is thrown away afterwards and never recalculated.
-- Returns the builder categories to run.
function M.keepOnly(entry, keys)
	local want = {}
	for _, key in ipairs(keys) do want[key] = true end
	local supports = {}
	for key in pairs(want) do
		local name = key:match("^support:%d+:(.+)$")
		if name then supports[name:gsub("#%d+$", "")] = true end
	end

	local nodes = {}
	for id, node in pairs(entry.spec.allocNodes) do
		if not COMPARED_NODES[node.type] or want["node:" .. id] then nodes[id] = node end
	end
	entry.spec.allocNodes = nodes
	for name, slot in pairs(entry.itemsTab.slots) do
		if not slot.nodeId and not want["slot:" .. name] then slot.selItemId = 0 end
	end
	for nodeId in pairs(entry.spec.jewels) do
		if not want["jewel:" .. nodeId] then entry.spec.jewels[nodeId] = nil end
	end
	local groups, main = entry.skillsTab.socketGroupList, entry.mainSocketGroup
	local anyGroup = false
	for i, group in ipairs(groups) do
		if want["group:" .. i] then
			anyGroup = true
		elseif i ~= main then
			groups[i] = { gemList = {} }
		end
	end
	if groups[main] and not want["group:" .. main] then
		local gems = {}
		for _, gem in ipairs(groups[main].gemList) do
			local effect = gemEffect(gem)
			if effect and effect.support and supports[effect.name or gem.nameSpec] then gems[#gems + 1] = gem end
		end
		groups[main] = setmetatable({ gemList = gems }, { __index = groups[main] })
	end
	return { treeNodes = true, items = true, skillGems = anyGroup, supportGems = next(supports) ~= nil, config = false }
end

return M
