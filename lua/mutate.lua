-- poe2-guide-check: atomic mutate / restore with LIFO undo tokens (R-06).
-- Own code; loaded by bridge.lua via dofile.

local M = {}

local function copyShallow(t)
	local out = {}
	for k, v in pairs(t) do out[k] = v end
	return out
end

local function restoreTable(dst, src)
	for k in pairs(dst) do dst[k] = nil end
	for k, v in pairs(src) do dst[k] = v end
end

-- Skill state that PoB rewrites during a calc pass and that undoing a gem/item change does not
-- bring back: CalcSetup clamps group.mainActiveSkill when a group's skill list shrinks, and
-- item-granted groups are removed and re-appended (moving indices and mainSocketGroup). A support in a
-- group "socketed in" a slot is copied to the skill that slot's item grants, and the group loses its slot
-- (migrateLegacySlotSupports, CalcSetup.lua:790).
local function snapshotSkills(b)
	local list = b.skillsTab.socketGroupList
	local snap = { main = b.mainSocketGroup, order = {}, groups = {} }
	for i, g in ipairs(list) do
		snap.order[i] = g
		snap.groups[g] = {
			main = g.mainActiveSkill,
			mainCalcs = g.mainActiveSkillCalcs,
			slot = g.slot,
			grantedGems = g.source and copyShallow(g.gemList),
		}
	end
	return function()
		for i = #list, 1, -1 do list[i] = nil end
		for i, g in ipairs(snap.order) do list[i] = g end
		for g, v in pairs(snap.groups) do
			g.mainActiveSkill, g.mainActiveSkillCalcs, g.slot = v.main, v.mainCalcs, v.slot
			if v.grantedGems then restoreTable(g.gemList, v.grantedGems) end
		end
		b.mainSocketGroup = snap.main
	end
end

-- Config state that BuildModList / varData.apply mutates as side effects:
-- - BuildModList only calls varData.apply for a list option when input[var] is truthy, so
--   restoring enemyIsBoss / enemySizePreset / presetBossSkills to nil skips apply completely
--   and leaves any side-effect writes to input, placeholder, or varControls dirty;
-- - when presetBossSkills is restored to "None", its apply("None") branch still checks
--   varControls.enemyDamageType.enabled == false (left disabled by a boss preset) and
--   overwrites a formerly-nil input.enemyDamageType with "Average".
-- Restoring controls, input, and placeholder before BuildModList handles both cases cleanly.
local function snapshotConfig(b)
	local ct = b.configTab
	local activeSet = ct.configSets and ct.configSets[ct.activeConfigSetId]
	local customModsListSnap = activeSet and activeSet.customModsList
	local inputSnap = copyShallow(ct.input)
	local placeholderSnap = copyShallow(ct.placeholder)
	local controlsSnap = {}
	for k, c in pairs(ct.varControls or {}) do
		controlsSnap[k] = {
			enabled = c.enabled,
			placeholder = c.placeholder,
			selIndex = c.selIndex,
			state = c.state,
			buf = c.buf,
		}
	end
	local enemyLevel = ct.enemyLevel
	local modList = ct.modList
	local enemyModList = ct.enemyModList

	local function restoreRaw()
		for k, s in pairs(controlsSnap) do
			local c = ct.varControls[k]
			if c then
				c.enabled = s.enabled
				c.placeholder = s.placeholder
				c.selIndex = s.selIndex
				c.state = s.state
				c.buf = s.buf
			end
		end
		restoreTable(ct.input, inputSnap)
		restoreTable(ct.placeholder, placeholderSnap)
		if activeSet then
			activeSet.customModsList = customModsListSnap
		end
		ct.enemyLevel = enemyLevel
		ct.modList = modList
		ct.enemyModList = enemyModList
	end

	return restoreRaw, function()
		restoreRaw()
		ct:BuildModList()
	end
end

local function snapshotGem(b, group)
	local gemSnaps = {}
	for i, g in ipairs(group.gemList) do
		gemSnaps[i] = copyShallow(g)
	end
	local set1, set2, set3 = group.set1, group.set2, group.set3
	local restoreSkills = snapshotSkills(b)

	local function restoreRaw()
		for i, g in ipairs(group.gemList) do
			if gemSnaps[i] then restoreTable(g, gemSnaps[i]) end
		end
		group.set1, group.set2, group.set3 = set1, set2, set3
		restoreSkills()
	end

	return restoreRaw, function()
		restoreRaw()
		b.skillsTab:ProcessSocketGroup(group)
		restoreSkills()
	end
end

local function snapshotNode(b)
	local spec = b.spec
	local state = spec:CreateUndoState()
	return function()
		spec:RestoreUndoState(state)
	end
end

-- R-08-choice, R-08-granted: everything of the active skill set that a calc can change when a granted skill goes
-- or comes. CalcSetup drops the group of a skill no longer granted, keeping a customised one's supports
-- in removedSocketGroupList, and takes a cached one back by inserting a gem into that same table; so the
-- groups of both lists are saved with their own fields, gem lists and gems.
local function snapshotSkillSet(b)
	local tab = b.skillsTab
	local list = tab.socketGroupList
	local removed = tab.skillSets[tab.activeSkillSetId].removedSocketGroupList
	local calcsInput = b.calcsTab.input
	local order, removedSnap, groups = copyShallow(list), copyShallow(removed), {}
	local function save(g)
		local gems = {}
		for i, gem in ipairs(g.gemList) do
			gems[i] = { ref = gem, fields = copyShallow(gem) }
		end
		groups[g] = { fields = copyShallow(g), gemList = g.gemList, gems = gems }
	end
	for _, g in ipairs(list) do save(g) end
	for _, g in pairs(removed) do save(g) end
	local main, calcsMain, display = b.mainSocketGroup, calcsInput.skill_number, tab.displayGroup
	return function()
		for g, s in pairs(groups) do
			restoreTable(g, s.fields)
			local refs = {}
			for i, gem in ipairs(s.gems) do
				restoreTable(gem.ref, gem.fields)
				refs[i] = gem.ref
			end
			restoreTable(s.gemList, refs)
		end
		restoreTable(list, order)
		restoreTable(removed, removedSnap)
		b.mainSocketGroup, calcsInput.skill_number, tab.displayGroup = main, calcsMain, display
	end
end

local function snapshotItem(b, slot)
	local old = slot.selItemId
	local activeSlot = not slot.nodeId and b.itemsTab.activeItemSet and b.itemsTab.activeItemSet[slot.slotName]
	local activeOld = activeSlot and activeSlot.selItemId
	local spec = slot.nodeId and b.spec or nil
	local jewelOld = spec and spec.jewels[slot.nodeId]
	local specState = spec and spec:CreateUndoState() or nil
	local restoreSkills = snapshotSkillSet(b)

	local function restoreRaw()
		slot.selItemId = old
		if activeSlot then
			activeSlot.selItemId = activeOld
		elseif spec then
			spec.jewels[slot.nodeId] = jewelOld
			spec:RestoreUndoState(specState)
			spec:BuildClusterJewelGraphs()
		end
		restoreSkills()
	end

	return restoreRaw, function()
		slot:SetSelItemId(old)
		if spec and jewelOld == nil and old == 0 then
			spec.jewels[slot.nodeId] = nil
		end
		restoreSkills()
	end
end

local mutators = {}

local FLASK_AND_CHARM_SLOTS = {
	"Flask 1", "Flask 2",
	"Charm 1", "Charm 2", "Charm 3", "Charm 4", "Charm 5", "Charm 6",
}

-- R-06: any recalc can change the charm limit (a "+1 Charm Slot" rune on one weapon), and PoB2 then
-- empties the slots over it (ItemsTab:ReconcileCharmSlots). Returns a function that puts back every
-- charm slot (item, active flag) and the limit PoB compares the next one with.
local function snapshotCharms(b)
	local itemsTab = b.itemsTab
	local itemSet = itemsTab and itemsTab.activeItemSet
	if not itemSet then return function() end end
	local limit, snap = itemSet.charmLimit, {}
	for n = 1, 6 do
		local name = "Charm " .. n
		local slot, setSlot = itemsTab.slots[name], itemSet[name]
		if slot and setSlot then
			snap[#snap + 1] = { slot, setSlot, slot.selItemId, slot.active, setSlot.active }
		end
	end
	return function()
		itemSet.charmLimit = limit
		for _, s in ipairs(snap) do
			local slot, setSlot = s[1], s[2]
			slot:SetSelItemId(s[3])
			slot.active = s[4]
			setSlot.active = s[5]
			if slot.controls and slot.controls.activate then slot.controls.activate.state = s[4] end
		end
	end
end

-- PoB2 keeps the first three charm slots when a build is loaded, but also empties those when the limit
-- drops from a known one. Forgetting the known limit makes a mutated build equal to one loaded that way.
local function forgetCharmLimit(b)
	local itemSet = b.itemsTab and b.itemsTab.activeItemSet
	if itemSet then itemSet.charmLimit = nil end
end

-- On every MAIN pass PoB2 turns off the weapon sets a skill group cannot be used in with the equipped weapons, and
-- turns all of them on when none is left (SkillsTab.lua:1538-1553 at fe64d19). Putting the old weapon back does not
-- return the player's own choice, so undo writes it back (R-08-swap item 9).
local function snapshotGroupSets(b)
	local snap = {}
	for _, g in ipairs(b.skillsTab and b.skillsTab.socketGroupList or {}) do
		snap[#snap + 1] = { g, g.set1, g.set2, g.set3 }
	end
	return function()
		for _, s in ipairs(snap) do
			s[1].set1, s[1].set2, s[1].set3 = s[2], s[3], s[4]
		end
	end
end

local function snapshotFlasksAndCharms(b)
	local itemsTab = b.itemsTab
	local slots = itemsTab and itemsTab.slots
	local activeSet = itemsTab and itemsTab.activeItemSet
	local snap = {}
	for _, name in ipairs(FLASK_AND_CHARM_SLOTS) do
		local slot = slots and slots[name]
		local setSlot = activeSet and activeSet[name]
		snap[name] = {
			slotActive = slot and slot.active,
			setActive = setSlot and setSlot.active,
		}
	end
	return function()
		local curSlots = b.itemsTab and b.itemsTab.slots
		local curSet = b.itemsTab and b.itemsTab.activeItemSet
		for _, name in ipairs(FLASK_AND_CHARM_SLOTS) do
			local s = snap[name]
			local slot = curSlots and curSlots[name]
			local setSlot = curSet and curSet[name]
			if slot then slot.active = s.slotActive end
			if setSlot then setSlot.active = s.setActive end
		end
	end
end

local function enableAllFlasksAndCharms(b)
	local itemsTab = b.itemsTab
	local slots = itemsTab and itemsTab.slots
	local activeSet = itemsTab and itemsTab.activeItemSet
	for _, name in ipairs(FLASK_AND_CHARM_SLOTS) do
		local slot = slots and slots[name]
		if slot and slot.selItemId and slot.selItemId ~= 0 then
			slot.active = true
			if activeSet and activeSet[name] then
				activeSet[name].active = true
			end
		end
	end
end

-- R-09q: PoB2 v0.27.0 (#2951/#2970) moved the campaign quest rewards to `isQuestReward` nodes of
-- tree 1_0. Allocates every fixed one (not `isMultipleChoiceVariant`: the choice nodes keep the
-- build's own allocation and option) read from the loaded tree; a 0_5 tree has none, so nothing.
-- Selected by isQuestReward, never isFreeAllocate (PoB also sets that on granted passives). The
-- nodes have no links, so AllocNode paths them alone (PassiveSpec BuildAllDependsAndPaths); the
-- alloc mode is forced to 0 so they never land in a weapon set. Callers own the undo (snapshotNode).
local function allocateFixedQuestNodes(spec)
	if not spec then return end
	local ids = {}
	for id, node in pairs(spec.nodes) do
		if node.isQuestReward and not node.isMultipleChoiceVariant and not node.alloc then
			ids[#ids + 1] = id
		end
	end
	if #ids == 0 then return end
	table.sort(ids)
	local prevMode = spec.allocMode
	spec.allocMode = 0
	local ok, err = pcall(function()
		for _, id in ipairs(ids) do
			spec:AllocNode(spec.nodes[id])
		end
	end)
	spec.allocMode = prevMode
	if not ok then error(err, 0) end
	for _, id in ipairs(ids) do
		assert(spec.nodes[id].alloc, "quest reward node " .. tostring(id) .. " did not allocate")
	end
end

local function applyConfigState(b, opts)
	local ct = b.configTab
	local activeSet = ct.configSets and ct.configSets[ct.activeConfigSetId]

	if opts.reset then
		local tmpKey = "__config_reset_tmp"
		local fresh = ct:CreateConfigSet(tmpKey, tmpKey)
		ct.configSets[tmpKey] = nil

		restoreTable(ct.input, fresh.input)
		restoreTable(ct.placeholder, fresh.placeholder)

		for k, ctrl in pairs(ct.varControls or {}) do
			ctrl.enabled = true
			if ctrl._className == "DropDownControl" then
				local selVal = ct.input[k]
				if selVal == nil then selVal = ct:GetDefaultState(k) end
				ctrl:SelByValue(selVal, "val")
			elseif ctrl._className == "CheckBoxControl" then
				ctrl.state = ct.input[k]
			end
		end
	end

	for _, e in ipairs(opts.entries or {}) do
		ct.input[e.key] = e.val
		local ctrl = ct.varControls and ct.varControls[e.key]
		if ctrl and ctrl._className == "DropDownControl" then
			local selVal = e.val
			if selVal == nil then selVal = ct:GetDefaultState(e.key) end
			ctrl:SelByValue(selVal, "val")
		elseif ctrl and ctrl._className == "CheckBoxControl" then
			ctrl.state = e.val
		end
	end

	if opts.customMods ~= nil then
		ct.input.customMods = nil
		if activeSet then
			local blocks = {}
			for i, blk in ipairs(opts.customMods) do
				blocks[i] = {
					title = blk.title or "Default",
					enabled = true,
					text = blk.text or "",
				}
			end
			activeSet.customModsList = blocks
		end
	elseif opts.reset then
		ct.input.customMods = nil
		if activeSet then
			activeSet.customModsList = {}
		end
	end

	if opts.questNodes then
		allocateFixedQuestNodes(b.spec)
	end

	ct:BuildModList()
	if opts.toggleAll then
		enableAllFlasksAndCharms(b)
	end
end

M.snapshotConfig = snapshotConfig
M.snapshotFlasksAndCharms = snapshotFlasksAndCharms
M.enableAllFlasksAndCharms = enableAllFlasksAndCharms
M.applyConfigState = applyConfigState

-- R-10: PoB2 ignores an item in an unticked flask or charm slot, and an empty slot can be saved unticked.
-- Ticks the empty ones (no effect while empty) so an item tried there counts; returns the undo.
function M.tickEmptyFlaskAndCharmSlots(b)
	local ticked = {}
	for _, name in ipairs(FLASK_AND_CHARM_SLOTS) do
		local slot = b.itemsTab.slots[name]
		if slot and (slot.selItemId or 0) == 0 and not slot.active then
			ticked[#ticked + 1] = { slot, slot.active }
			slot.active = true
		end
	end
	return function()
		for _, t in ipairs(ticked) do t[1].active = t[2] end
	end
end

function mutators.config(b, p, jsonNull)
	assert(type(p.key) == "string", "config key must be a string")
	local val = p.value
	if val == jsonNull then val = nil end
	local ct = b.configTab
	local rollback, undo = snapshotConfig(b)
	local function apply()
		ct.input[p.key] = val
		local ctrl = ct.varControls and ct.varControls[p.key]
		if ctrl and ctrl._className == "DropDownControl" then
			local selVal = val
			if selVal == nil then selVal = ct:GetDefaultState(p.key) end
			ctrl:SelByValue(selVal, "val")
		end
		ct:BuildModList()
	end
	local function snapshot()
		local rb = snapshotConfig(b)
		return rb
	end
	return apply, undo, rollback, snapshot
end

function mutators.configBatch(b, p, jsonNull)
	assert(type(p.values) == "table", "configBatch values must be a table")
	local entries = {}
	for k, v in pairs(p.values) do
		assert(type(k) == "string", "configBatch key must be a string")
		local val = v
		if val == jsonNull then val = nil end
		entries[#entries + 1] = { key = k, val = val }
	end
	table.sort(entries, function(a, c) return a.key < c.key end)
	local toggleAll = false
	if p.flasksAndCharms ~= nil and p.flasksAndCharms ~= false and p.flasksAndCharms ~= jsonNull then
		assert(p.flasksAndCharms == "all", "configBatch flasksAndCharms must be 'all'")
		toggleAll = true
	end
	local reset = false
	if p.reset ~= nil and p.reset ~= jsonNull then
		assert(type(p.reset) == "boolean", "configBatch reset must be a boolean")
		reset = p.reset
	end
	local questNodes = false
	if p.questNodes ~= nil and p.questNodes ~= jsonNull then
		assert(type(p.questNodes) == "boolean", "configBatch questNodes must be a boolean")
		questNodes = p.questNodes
	end
	local customMods = nil
	if p.customMods ~= nil and p.customMods ~= jsonNull then
		assert(type(p.customMods) == "table", "configBatch customMods must be a table")
		customMods = {}
		for i, blk in ipairs(p.customMods) do
			assert(type(blk) == "table", "configBatch customMods[" .. i .. "] must be a table")
			assert(type(blk.text) == "string", "configBatch customMods[" .. i .. "].text must be a string")
			local title = (blk.title ~= nil and blk.title ~= jsonNull) and blk.title or "Default"
			assert(type(title) == "string", "configBatch customMods[" .. i .. "].title must be a string")
			customMods[i] = { title = title, text = blk.text }
		end
	end
	local rollbackCfg, undoCfg = snapshotConfig(b)
	local restoreFlasks = toggleAll and snapshotFlasksAndCharms(b) or nil
	-- R-09q: PoB2's own undo state brings back allocations and hashOverrides in one step.
	local restoreNodes = questNodes and snapshotNode(b) or nil
	local function apply()
		applyConfigState(b, {
			entries = entries,
			reset = reset,
			questNodes = questNodes,
			customMods = customMods,
			toggleAll = toggleAll,
		})
	end
	local function undo()
		if restoreNodes then restoreNodes() end
		if restoreFlasks then restoreFlasks() end
		undoCfg()
	end
	local function rollback()
		if restoreNodes then restoreNodes() end
		if restoreFlasks then restoreFlasks() end
		rollbackCfg()
	end
	local function snapshot()
		local rbCfg = snapshotConfig(b)
		local rbFlasks = toggleAll and snapshotFlasksAndCharms(b) or nil
		local rbNodes = questNodes and snapshotNode(b) or nil
		return function()
			if rbNodes then rbNodes() end
			if rbFlasks then rbFlasks() end
			rbCfg()
		end
	end
	return apply, undo, rollback, snapshot
end

function mutators.gem(b, p)
	local group = assert(b.skillsTab.socketGroupList[p.group], "no socket group " .. tostring(p.group))
	local gem = assert(group.gemList[p.gem], "no gem " .. tostring(p.gem) .. " in group " .. p.group)
	local old = gem.enabled
	local rollback, undo = snapshotGem(b, group)
	local function apply()
		gem.enabled = not old
		b.skillsTab:ProcessSocketGroup(group)
	end
	local function snapshot()
		local rb = snapshotGem(b, group)
		return rb
	end
	return apply, undo, rollback, snapshot
end

function mutators.node(b, p)
	local spec = b.spec
	local node = assert(spec.nodes[p.nodeId], "no node " .. tostring(p.nodeId))
	assert(node.alloc, "node " .. p.nodeId .. " is not allocated")
	assert(#node.depends == 1, "node " .. p.nodeId .. " has dependants; pick a leaf")
	-- PoB2's own undo state (what the GUI's undo uses): restores allocation, attribute choices
	-- (hashOverrides), mastery effects and weapon sets in one step.
	local rollback = snapshotNode(b)
	local function apply()
		spec:DeallocNode(node)
	end
	local function snapshot()
		return snapshotNode(b)
	end
	return apply, rollback, rollback, snapshot
end

function mutators.item(b, p)
	local slot = assert(b.itemsTab.slots[p.slot], "no slot " .. tostring(p.slot))
	local rollback, undo = snapshotItem(b, slot)
	local function apply()
		slot:SetSelItemId(0)
	end
	local function snapshot()
		local rb = snapshotItem(b, slot)
		return rb
	end
	return apply, undo, rollback, snapshot
end

-- R-08-granted item 3: PoB2 knows a granted skill group by its item, so the group of a skill that both items grant
-- would go with the old item, supports and main-skill place included. It becomes the new item's group instead.
local function keepSharedSkills(b, slot, old, new)
	for _, group in ipairs(old and b.skillsTab.socketGroupList or {}) do
		local gem = group.gemList[1]
		if gem and group.source == old.modSource and group.slot == slot.slotName then
			for _, skill in ipairs(new.grantedSkills or {}) do
				if skill.skillId == gem.skillId then group.source = new.modSource end
			end
		end
	end
end

function mutators.itemEquip(b, p, jsonNull)
	local slot = assert(b.itemsTab.slots[p.slot], "no slot " .. tostring(p.slot))
	local text = p.text
	if text == jsonNull or text == "" then text = nil end
	local newItem
	if text ~= nil then
		assert(type(text) == "string", "itemEquip text must be a string")
		newItem = new("Item"):Item(text)
		newItem:NormaliseQuality()
	end
	local rollbackItem, undoItem = snapshotItem(b, slot)
	local addedId = nil
	local function removeAdded()
		if addedId == nil then return end
		local id = addedId
		addedId = nil
		b.itemsTab.items[id] = nil
		local order = b.itemsTab.itemOrderList
		for i = #order, 1, -1 do
			if order[i] == id then
				table.remove(order, i)
				break
			end
		end
	end
	local function apply()
		if newItem then
			b.itemsTab:AddItem(newItem, true)
			addedId = newItem.id
			keepSharedSkills(b, slot, b.itemsTab.items[slot.selItemId], newItem)
			slot:SetSelItemId(addedId)
		else
			slot:SetSelItemId(0)
		end
	end
	local function undo()
		undoItem()
		removeAdded()
	end
	local function rollback()
		rollbackItem()
		removeAdded()
	end
	local function snapshot()
		local rbItem = snapshotItem(b, slot)
		local savedId = addedId
		local savedItem = savedId and b.itemsTab.items[savedId] or nil
		return function()
			if savedId and savedItem and not b.itemsTab.items[savedId] then
				b.itemsTab.items[savedId] = savedItem
				table.insert(b.itemsTab.itemOrderList, savedId)
				addedId = savedId
			end
			rbItem()
		end
	end
	return apply, undo, rollback, snapshot
end

-- Exact fields of CompareTab.lua:2987-2997 tempGem.
local TEMP_GEM_FIELDS = {
	"nameSpec", "level", "quality", "enabled", "grantedEffect",
	"gemData", "count", "enableGlobal1", "enableGlobal2",
}

local function copyTempGem(src)
	local dst = {}
	for _, f in ipairs(TEMP_GEM_FIELDS) do
		dst[f] = src[f]
	end
	return dst
end

local function assertGemMatches(gem, expectedSkillId, expectedNameSpec, jsonNull, label)
	local expSkill = (expectedSkillId ~= nil and expectedSkillId ~= jsonNull and expectedSkillId ~= "") and expectedSkillId or nil
	local expName = (expectedNameSpec ~= nil and expectedNameSpec ~= jsonNull) and expectedNameSpec or nil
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

local function snapshotGemList(b, group)
	local gemRefs = {}
	local gemSnaps = {}
	for i, g in ipairs(group.gemList) do
		gemRefs[i] = g
		gemSnaps[i] = copyShallow(g)
	end
	local set1, set2, set3 = group.set1, group.set2, group.set3
	local restoreSkills = snapshotSkills(b)

	local function restoreRaw()
		for i = #group.gemList, 1, -1 do
			group.gemList[i] = nil
		end
		for i, g in ipairs(gemRefs) do
			restoreTable(g, gemSnaps[i])
			group.gemList[i] = g
		end
		group.set1, group.set2, group.set3 = set1, set2, set3
		restoreSkills()
	end

	return restoreRaw, function()
		restoreRaw()
		b.skillsTab:ProcessSocketGroup(group)
		restoreSkills()
	end
end

function mutators.gemAdd(b, p, jsonNull)
	local group = assert(b.skillsTab.socketGroupList[p.group], "no socket group " .. tostring(p.group))
	assert(type(p.gem) == "table", "gemAdd requires a gem table")
	assertGemMatches(p.gem, p.expectedSkillId, p.expectedNameSpec, jsonNull, "gemAdd guide")
	local idx = p.index or (#group.gemList + 1)
	assert(type(idx) == "number" and idx >= 1 and idx <= #group.gemList + 1,
		"gemAdd index out of range: " .. tostring(idx))
	local rollback, undo = snapshotGemList(b, group)
	local function apply()
		table.insert(group.gemList, idx, copyTempGem(p.gem))
	end
	local function snapshot()
		local rb = snapshotGemList(b, group)
		return rb
	end
	return apply, undo, rollback, snapshot
end

function mutators.gemReplace(b, p, jsonNull)
	local group = assert(b.skillsTab.socketGroupList[p.group], "no socket group " .. tostring(p.group))
	local tgt = assert(group.gemList[p.index], "no gem " .. tostring(p.index) .. " in group " .. tostring(p.group))
	assert(type(p.gem) == "table", "gemReplace requires a gem table")
	assertGemMatches(tgt, p.expectedUserSkillId, p.expectedUserNameSpec, jsonNull,
		string.format("gemReplace user[%s][%s]", tostring(p.group), tostring(p.index)))
	assertGemMatches(p.gem, p.expectedGuideSkillId, p.expectedGuideNameSpec, jsonNull, "gemReplace guide")
	local rollback, undo = snapshotGemList(b, group)
	local function apply()
		group.gemList[p.index] = copyTempGem(p.gem)
	end
	local function snapshot()
		local rb = snapshotGemList(b, group)
		return rb
	end
	return apply, undo, rollback, snapshot
end

function mutators.gemLevel(b, p, jsonNull)
	local group = assert(b.skillsTab.socketGroupList[p.group], "no socket group " .. tostring(p.group))
	local tgt = assert(group.gemList[p.index], "no gem " .. tostring(p.index) .. " in group " .. tostring(p.group))
	assertGemMatches(tgt, p.expectedSkillId, p.expectedNameSpec, jsonNull,
		string.format("gemLevel user[%s][%s]", tostring(p.group), tostring(p.index)))
	local rollback, undo = snapshotGemList(b, group)
	local function apply()
		if p.level ~= nil then tgt.level = p.level end
		if p.quality ~= nil then tgt.quality = p.quality end
		if p.corruptLevel ~= nil then tgt.corruptLevel = p.corruptLevel end
		b.skillsTab:ProcessSocketGroup(group)
	end
	local function snapshot()
		local rb = snapshotGemList(b, group)
		return rb
	end
	return apply, undo, rollback, snapshot
end

-- `enables` (optional, R-08-toggle): the user's own disabled gems to switch on; with it, `removes` and
-- `adds` may be empty.
function mutators.gemSupportSetSwap(b, p, jsonNull)
	local group = assert(b.skillsTab.socketGroupList[p.group], "no socket group " .. tostring(p.group))
	local enables = p.enables or {}
	assert(type(p.removes) == "table" and (#p.removes > 0 or #enables > 0), "gemSupportSetSwap requires removes")
	assert(type(p.adds) == "table" and (#p.adds > 0 or #enables > 0), "gemSupportSetSwap requires adds")
	local removeIndices, seenIdx = {}, {}
	local function userGem(r)
		local idx = r.index
		assert(type(idx) == "number" and not seenIdx[idx], "gemSupportSetSwap invalid or duplicate user gem index " .. tostring(idx))
		seenIdx[idx] = true
		local tgt = assert(group.gemList[idx], "no gem " .. tostring(idx) .. " in group " .. tostring(p.group))
		assertGemMatches(tgt, r.expectedSkillId, r.expectedNameSpec, jsonNull,
			string.format("gemSupportSetSwap user[%s][%s]", tostring(p.group), tostring(idx)))
		return tgt
	end
	for _, r in ipairs(p.removes) do
		userGem(r)
		removeIndices[#removeIndices + 1] = r.index
	end
	local enableGems = {}
	for _, e in ipairs(enables) do
		local tgt = userGem(e)
		assert(not tgt.enabled, "gemSupportSetSwap gem to switch on is already enabled")
		enableGems[#enableGems + 1] = tgt
	end
	table.sort(removeIndices, function(a, c) return a > c end)
	for _, a in ipairs(p.adds) do
		assert(type(a.gem) == "table", "gemSupportSetSwap add requires a gem table")
		assertGemMatches(a.gem, a.expectedSkillId, a.expectedNameSpec, jsonNull, "gemSupportSetSwap guide")
	end
	local rollback, undo = snapshotGemList(b, group)
	local function apply()
		for _, gem in ipairs(enableGems) do
			gem.enabled = true
		end
		for _, idx in ipairs(removeIndices) do
			table.remove(group.gemList, idx)
		end
		for _, a in ipairs(p.adds) do
			table.insert(group.gemList, copyTempGem(a.gem))
		end
	end
	local function snapshot()
		local rb = snapshotGemList(b, group)
		return rb
	end
	return apply, undo, rollback, snapshot
end

-- True when the gem grants `skillId`: its own skillId or one of its granted effects (R-09k, R-09l).
local function gemGrants(gem, skillId)
	if gem.skillId == skillId then return true end
	local list = gem.gemData and gem.gemData.grantedEffectList
	for _, ge in ipairs(list or {}) do
		if ge and ge.id == skillId then return true end
	end
	return false
end

-- R-09k: sets one gem's saved stage (`skillStageCount`, SkillsTab.lua:353); undo puts back the old
-- value, nil included (nil = PoB's stage 1). With `skillId` (the report always sends it), the gem must
-- grant that skill, else it throws "gem mismatch" before any change.
function mutators.skillStage(b, p, jsonNull)
	local group = assert(b.skillsTab.socketGroupList[p.group], "no socket group " .. tostring(p.group))
	local tgt = assert(group.gemList[p.index], "no gem " .. tostring(p.index) .. " in group " .. tostring(p.group))
	assert(type(p.stage) == "number" and p.stage >= 1, "skillStage requires a stage >= 1")
	if p.skillId ~= nil and p.skillId ~= jsonNull then
		assert(type(p.skillId) == "string", "skillStage skillId must be a string")
		if not gemGrants(tgt, p.skillId) then
			error(string.format("skillStage user[%s][%s] gem mismatch: expected %s, found skillId=%s (nameSpec=%s)",
				tostring(p.group), tostring(p.index), p.skillId, tostring(tgt.skillId), tostring(tgt.nameSpec)), 0)
		end
	end
	local hasSkill = p.expectedSkillId ~= nil and p.expectedSkillId ~= jsonNull
	local hasName = p.expectedNameSpec ~= nil and p.expectedNameSpec ~= jsonNull
	if hasSkill or hasName then
		assertGemMatches(tgt, p.expectedSkillId, p.expectedNameSpec, jsonNull,
			string.format("skillStage user[%s][%s]", tostring(p.group), tostring(p.index)))
	end
	local old = tgt.skillStageCount
	local function restoreRaw() tgt.skillStageCount = old end
	local function apply() tgt.skillStageCount = p.stage end
	local function snapshot()
		local cur = tgt.skillStageCount
		return function() tgt.skillStageCount = cur end
	end
	return apply, restoreRaw, restoreRaw, snapshot
end

-- R-09l: sets one gem's saved stat set (`statSet[skillId]`, SkillsTab.lua:365-370), creating the
-- table if needed. The gem must grant `skillId` (its own skillId or one of its granted effects), else
-- it throws (gemGrants, above). A set that is not multi-stage makes PoB clear the gem's saved stage on the next calc
-- (CalcActiveSkill.lua:901-903), so undo also puts back `skillStageCount` and `skillStageCountCalcs`;
-- the stat set goes back to the old value, or the table is removed when the gem had none.
function mutators.skillStatSet(b, p, jsonNull)
	local group = assert(b.skillsTab.socketGroupList[p.group], "no socket group " .. tostring(p.group))
	local tgt = assert(group.gemList[p.index], "no gem " .. tostring(p.index) .. " in group " .. tostring(p.group))
	assert(type(p.skillId) == "string", "skillStatSet requires a skillId")
	if not gemGrants(tgt, p.skillId) then
		error(string.format("skillStatSet user[%s][%s] gem mismatch: expected %s, found skillId=%s (nameSpec=%s)",
			tostring(p.group), tostring(p.index), p.skillId, tostring(tgt.skillId), tostring(tgt.nameSpec)), 0)
	end
	local skill = assert(b.data.skills[p.skillId], "no skill " .. p.skillId)
	local count = skill.statSets and #skill.statSets or 0
	assert(type(p.statSet) == "number" and p.statSet == math.floor(p.statSet) and p.statSet >= 1 and p.statSet <= count,
		"skillStatSet statSet out of range 1.." .. count)
	local function capture()
		local had = tgt.statSet ~= nil
		local value = tgt.statSet and tgt.statSet[p.skillId]
		local stageCount, stageCountCalcs = tgt.skillStageCount, tgt.skillStageCountCalcs
		return function()
			if had then
				tgt.statSet = tgt.statSet or {}
				tgt.statSet[p.skillId] = value
			else
				tgt.statSet = nil
			end
			tgt.skillStageCount = stageCount
			tgt.skillStageCountCalcs = stageCountCalcs
		end
	end
	local restoreRaw = capture()
	local function apply()
		tgt.statSet = tgt.statSet or {}
		tgt.statSet[p.skillId] = p.statSet
	end
	return apply, restoreRaw, restoreRaw, capture
end

function mutators.socketGroupToggle(b, p)
	local group = assert(b.skillsTab.socketGroupList[p.group], "no socket group " .. tostring(p.group))
	local targetEnabled = p.enabled
	assert(type(targetEnabled) == "boolean", "socketGroupToggle enabled must be a boolean")
	local oldEnabled = group.enabled
	local restoreSkills = snapshotSkills(b)
	local function restoreRaw()
		group.enabled = oldEnabled
		restoreSkills()
	end
	local function apply()
		group.enabled = targetEnabled
	end
	local function snapshot()
		local curEnabled = group.enabled
		local rbSkills = snapshotSkills(b)
		return function()
			group.enabled = curEnabled
			rbSkills()
		end
	end
	return apply, restoreRaw, restoreRaw, snapshot
end

-- R-17l: also snapshots each group's set1/set2/set3, which PoB's weapon-set validity pass can rewrite
-- (SkillsTab.lua ApplySocketGroupWeaponSetValidity) once another group is main.
local function snapshotSkillsAndSets(b)
	local restoreSkills = snapshotSkills(b)
	local sets = {}
	for _, g in ipairs(b.skillsTab.socketGroupList) do
		sets[g] = { g.set1, g.set2, g.set3 }
	end
	return function()
		restoreSkills()
		for g, v in pairs(sets) do g.set1, g.set2, g.set3 = v[1], v[2], v[3] end
	end
end

-- R-17m: `skill` (optional) also selects that entry of the group's displaySkillList, setting
-- mainActiveSkill and mainActiveSkillCalcs together as CompareEntry.lua:238 keeps them.
function mutators.mainSocketGroup(b, p)
	local idx = p.group
	local group = b.skillsTab.socketGroupList[idx]
	assert(type(idx) == "number" and group, "no socket group " .. tostring(idx))
	local skill = p.skill
	assert(skill == nil or (type(skill) == "number" and skill >= 1 and skill % 1 == 0),
		"mainSocketGroup skill must be a positive integer")
	local restoreSkills = snapshotSkillsAndSets(b)
	local function apply()
		b.mainSocketGroup = idx
		if skill ~= nil then
			group.mainActiveSkill = skill
			group.mainActiveSkillCalcs = skill
		end
	end
	local function snapshot()
		return snapshotSkillsAndSets(b)
	end
	return apply, restoreSkills, restoreSkills, snapshot
end

-- R-17k: the active weapon set, as PoB2's weapon-swap buttons set it (ItemsTab.lua:355-362 at
-- 868135a: `activeItemSet.weaponSet = set`; the old `useSecondWeaponSet` field is no longer read). A
-- main group usable in one set only keeps that set (SkillsTab.lua:1425-1436).
function mutators.weaponSet(b, p)
	local allow3 = b.itemsTab and b.itemsTab.GetWeaponSetCount and b.itemsTab:GetWeaponSetCount() == 3
	assert(p.set == 1 or p.set == 2 or (p.set == 3 and allow3),
		allow3 and "weaponSet set must be 1, 2 or 3" or "weaponSet set must be 1 or 2")
	local itemSet = assert(b.itemsTab.activeItemSet, "no active item set")
	local old = itemSet.weaponSet
	local function restoreRaw()
		itemSet.weaponSet = old
	end
	local function apply()
		itemSet.weaponSet = p.set
	end
	local function snapshot()
		local cur = itemSet.weaponSet
		return function()
			itemSet.weaponSet = cur
		end
	end
	return apply, restoreRaw, restoreRaw, snapshot
end

-- R-08-kept-passives: ids of the passives the build itself has allocated (not the sockets an item allocates, which
-- come and go with the item), and how many of them are gone.
local function ownPassives(spec)
	local ids = {}
	for id, node in pairs(spec.allocNodes) do
		if not node.isGrantedPassive then ids[id] = true end
	end
	return ids
end

local function lostPassives(spec, before)
	local n = 0
	for id in pairs(before) do
		if not spec.allocNodes[id] then n = n + 1 end
	end
	return n
end

M.ownPassives, M.lostPassives = ownPassives, lostPassives

function mutators.jewelWithGrantedSockets(b, p, jsonNull)
	assert(type(p.entries) == "table" and #p.entries > 0, "jewelWithGrantedSockets requires entries")
	local spec = b.spec
	local prepared = {}
	for i, e in ipairs(p.entries) do
		local slot = assert(b.itemsTab.sockets[e.nodeId], "no jewel socket " .. tostring(e.nodeId))
		local text = e.text
		if text == jsonNull or text == "" then text = nil end
		local newItem
		if text ~= nil then
			assert(type(text) == "string", "jewelWithGrantedSockets text must be a string")
			newItem = new("Item"):Item(text)
			newItem:NormaliseQuality()
		end
		prepared[i] = {
			nodeId = e.nodeId,
			slot = slot,
			newItem = newItem,
			oldSelItemId = slot.selItemId,
			oldJewel = spec.jewels[e.nodeId],
		}
	end
	local specState, passives = spec:CreateUndoState(), ownPassives(spec)
	local restoreSkills = snapshotSkills(b)
	local addedIds = {}

	local function removeAdded()
		local order = b.itemsTab.itemOrderList
		for _, id in ipairs(addedIds) do
			b.itemsTab.items[id] = nil
			for i = #order, 1, -1 do
				if order[i] == id then
					table.remove(order, i)
					break
				end
			end
		end
		addedIds = {}
	end

	local function apply()
		for _, prep in ipairs(prepared) do
			if prep.newItem then
				b.itemsTab:AddItem(prep.newItem, true)
				local id = prep.newItem.id
				addedIds[#addedIds + 1] = id
				prep.slot:SetSelItemId(id)
			else
				prep.slot:SetSelItemId(0)
			end
		end
	end

	local function undo()
		for i = #prepared, 1, -1 do
			local prep = prepared[i]
			prep.slot:SetSelItemId(prep.oldSelItemId)
			if prep.oldJewel == nil and prep.oldSelItemId == 0 then
				spec.jewels[prep.nodeId] = nil
			end
		end
		-- PoB took the passives only the old jewel kept; its return does not allocate them again.
		if lostPassives(spec, passives) > 0 then
			spec:RestoreUndoState(specState)
			spec:BuildClusterJewelGraphs()
		end
		restoreSkills()
		removeAdded()
	end

	local function rollback()
		for i = #prepared, 1, -1 do
			local prep = prepared[i]
			prep.slot.selItemId = prep.oldSelItemId
			spec.jewels[prep.nodeId] = prep.oldJewel
		end
		spec:RestoreUndoState(specState)
		spec:BuildClusterJewelGraphs()
		restoreSkills()
		removeAdded()
	end

	local function snapshot()
		local cur = {}
		for i, prep in ipairs(prepared) do
			cur[i] = {
				nodeId = prep.nodeId,
				slot = prep.slot,
				selItemId = prep.slot.selItemId,
				jewel = spec.jewels[prep.nodeId],
			}
		end
		local curSpecState = spec:CreateUndoState()
		local rbSkills = snapshotSkills(b)
		local saved = {}
		for _, id in ipairs(addedIds) do
			if b.itemsTab.items[id] then
				saved[#saved + 1] = { id = id, item = b.itemsTab.items[id] }
			end
		end
		return function()
			for _, s in ipairs(saved) do
				if not b.itemsTab.items[s.id] then
					b.itemsTab.items[s.id] = s.item
					table.insert(b.itemsTab.itemOrderList, s.id)
					addedIds[#addedIds + 1] = s.id
				end
			end
			for i = #cur, 1, -1 do
				local c = cur[i]
				c.slot.selItemId = c.selItemId
				spec.jewels[c.nodeId] = c.jewel
			end
			spec:RestoreUndoState(curSpecState)
			spec:BuildClusterJewelGraphs()
			rbSkills()
		end
	end

	return apply, undo, rollback, snapshot
end

-- R-08-choice: the main socket group when the build's main skill is the one node `nodeId` grants, else
-- nil. The granted gem is always the first of its group; another gem of that group may be the selected one.
local function grantedMainGroup(b, nodeId)
	local group = b.skillsTab.socketGroupList[b.mainSocketGroup]
	if not group or group.source ~= "Tree:" .. nodeId then return nil end
	local skill = (group.displaySkillList or {})[group.mainActiveSkill or 1]
	local gem = skill and skill.activeEffect and skill.activeEffect.srcInstance
	return gem ~= nil and gem == group.gemList[1] and group or nil
end
M.grantedMainGroup = grantedMainGroup

-- R-08-choice: puts the skill the node now grants in the place of the old granted gem of `group`. PoB's
-- calc finds the group by source, slot and skill id (CalcSetup.lua, "Check if a matching group already
-- exists"), keeps it with its supports, sets and position, and fills in the gem's other fields. Nothing
-- changes when the new option grants no skill or the same one.
local function moveMainToNewSkill(group, node)
	local granted = node.modList:List(nil, "ExtraSkill")
	for _, skill in ipairs(granted) do
		if skill.skillId == group.gemList[1].skillId then return end
	end
	for _, skill in ipairs(granted) do
		if skill.name ~= "Unknown" then
			group.gemList[1] = { skillId = skill.skillId }
			group.mainActiveSkill, group.mainActiveSkillCalcs = 1, 1
			return
		end
	end
end

-- R-08-choice: makes another choice on an allocated multiple-choice node, as PoB's popup does
-- (TreeTab.lua ModifyVariantPopup). BuildAllDependsAndPaths also de-allocates the nodes that required the
-- old option; PoB's undo state brings those, their weapon sets and hashOverrides back in one step.
-- When the main skill is the one the old option grants, the new option's skill becomes the main one.
function mutators.choice(b, p)
	local spec = b.spec
	local node = assert(spec.nodes[p.nodeId], "no node " .. tostring(p.nodeId))
	assert(node.isMultipleChoiceVariant, "node " .. p.nodeId .. " is not a multiple-choice node")
	assert(node.alloc, "node " .. p.nodeId .. " is not allocated")
	local function capture()
		local restoreNodes, restoreSkills = snapshotNode(b), snapshotSkillSet(b)
		return function()
			restoreNodes()
			restoreSkills()
		end
	end
	local undo = capture()
	local mainGroup = grantedMainGroup(b, p.nodeId)
	local function apply()
		assert(spec:SwitchVariantNode(p.nodeId, p.effectId),
			"node " .. p.nodeId .. " has no option " .. tostring(p.effectId))
		spec:BuildAllDependsAndPaths()
		if mainGroup then moveMainToNewSkill(mainGroup, spec.nodes[p.nodeId]) end
	end
	return apply, undo, undo, capture
end

local rollbackErrMt = {
	__tostring = function(self)
		return tostring(self.message) .. " (rollback failed: " .. tostring(self.data and self.data.rollbackError) .. ")"
	end,
}

function M.new(deps)
	local currentBuild = assert(deps.currentBuild)
	local recalc = assert(deps.recalc)
	local getTime = assert(deps.getTime)
	local jsonNull = deps.jsonNull

	-- Open mutations, oldest first. Undo closures capture the state before their own mutation, so
	-- undoing out of order would bring back a stale value: restore takes only the newest token.
	-- nextToken never resets on clear(), so stale tokens from before a load can never collide.
	local tokens, open, nextToken = {}, {}, 0

	local function clear()
		tokens, open = {}, {}
	end

	local function failWithRollback(err, rollback)
		local rbOk, rbErr = pcall(rollback)
		local rcOk, rcErr = true, nil
		if rbOk then
			rcOk, rcErr = pcall(recalc)
		end
		if not rbOk or not rcOk then
			local rbMsg = not rbOk and tostring(rbErr) or ("recalc: " .. tostring(rcErr))
			error(setmetatable({
				message = tostring(err),
				data = {
					rollbackFailed = true,
					rollbackError = rbMsg,
				},
			}, rollbackErrMt), 0)
		end
		error(err, 0)
	end

	local function mutate(p)
		local b = currentBuild()
		local m = assert(mutators[p.kind], "unknown mutate kind " .. tostring(p.kind))
		local t0 = getTime()
		-- Validate and capture snapshots BEFORE mutating any build state.
		local apply, undo, rollback, snapshot = m(b, p, jsonNull)
		local restoreCharms, restoreGroupSets = snapshotCharms(b), snapshotGroupSets(b)
		-- Both apply and recalc are atomic: if either throws, restore exact pre-call state
		-- and do not register a token on the LIFO stack.
		local ok, err = pcall(function()
			forgetCharmLimit(b)
			apply()
			recalc()
		end)
		if not ok then
			failWithRollback(err, function()
				rollback()
				restoreCharms()
				restoreGroupSets()
			end)
		end
		nextToken = nextToken + 1
		tokens[nextToken] = {
			undo = undo,
			snapshot = snapshot,
			restoreCharms = restoreCharms,
			restoreGroupSets = restoreGroupSets,
		}
		open[#open + 1] = nextToken
		return { token = nextToken, recalcMs = getTime() - t0 }
	end

	local function restore(p)
		local entry = assert(tokens[p.token], "unknown token " .. tostring(p.token))
		assert(open[#open] == p.token,
			"restore is LIFO: token " .. tostring(p.token) .. " is older than open token " .. tostring(open[#open]))
		local t0 = getTime()
		-- Capture pre-restore state BEFORE mutating or popping the token.
		local rollback, rollbackCharms = entry.snapshot(), snapshotCharms(currentBuild())
		local rollbackGroupSets = snapshotGroupSets(currentBuild())
		local ok, err = pcall(function()
			entry.undo()
			entry.restoreCharms()
			entry.restoreGroupSets()
			recalc()
		end)
		if not ok then
			failWithRollback(err, function()
				rollback()
				rollbackCharms()
				rollbackGroupSets()
			end)
		end
		tokens[p.token] = nil
		open[#open] = nil
		return { recalcMs = getTime() - t0 }
	end

	return {
		clear = clear,
		mutate = mutate,
		restore = restore,
	}
end

return M
