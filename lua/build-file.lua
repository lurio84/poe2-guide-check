-- poe2-guide-check: GGG `.build` planner file <-> PoB build (R-32a).
-- Own code; loaded by bridge.lua via dofile. Uses PoB2's own data and modules at runtime
-- (BuildExportPoE2, the tree's classes and node ids, Data/Gems gameIds, the Item class,
-- the unique DB and CompareEntry to read back what PoB builds).

local M = {}

local AS_ARRAY = { __jsontype = "array" }

-- R-32a rule 1: PoB's own exporter on the loaded build's active tree, skill and item sets.
function M.export(build)
	local exporter = require("Modules.BuildExportPoE2")
	local json, err = exporter.Export(build, { name = build.buildName }, {
		specIndex = build.treeTab.activeSpec,
		skillSetId = build.skillsTab.activeSkillSetId,
		itemSetId = build.itemsTab.activeItemSetId,
	})
	if not json then error("exportBuildFile: " .. tostring(err), 0) end
	return { json = json }
end

local function esc(s)
	return (tostring(s):gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"):gsub('"', "&quot;"))
end

local function refuse(msg) error("fromBuildFile: " .. msg, 0) end

local function list(v)
	if type(v) ~= "table" then return {} end
	return v
end

local function sortedKeys(t)
	local keys = {}
	for k in pairs(t) do keys[#keys + 1] = k end
	table.sort(keys, function(a, b) return tostring(a) < tostring(b) end)
	return keys
end

-- Tree ---------------------------------------------------------------------------------------

local function resolveClass(tree, internalId)
	local hit = type(internalId) == "string" and tree.internalAscendNameMap[internalId]
	if not hit then refuse("unknown ascendancy '" .. tostring(internalId) .. "'") end
	local class = tree.classes[hit.classId]
	local asc = class.classes[hit.ascendClassId]
	return hit.classId, hit.ascendClassId, class, asc
end

local function isStartNode(node)
	return node.type == "ClassStart" or node.type == "AscendClassStart"
end

local function nodeName(id, node) return string.format("%d (%s)", id, tostring(node and node.stringId or "?")) end

-- Passives by `stringId`; base = listed without a set, or in two or more sets (R-32a rule 2, R-32f rule 2).
-- Nodes flagged `sinister` (Voices jewel sockets, Delirium anoint notables) are only ever granted by
-- a jewel or an item, never allocated on the tree; the file has no jewels.
local function resolvePassives(tree, passives, assumed, ownStart)
	local byStringId = {}
	for id, node in pairs(tree.nodes) do
		if type(id) == "number" and node.stringId then byStringId[node.stringId] = node end
	end
	local base, inSet = {}, { {}, {}, {} }
	local set3Listed = false
	local all, skipped = {}, {}
	for _, p in ipairs(passives) do
		local node = byStringId[p.id]
		if not node then refuse("unknown passive id '" .. tostring(p.id) .. "'") end
		if isStartNode(node) and not ownStart[node.id] then
			refuse("passive " .. nodeName(node.id, node) .. " is the start node of another class or ascendancy")
		end
		if node.sinister then
			if not skipped[node.id] then
				skipped[node.id] = true
				assumed[#assumed + 1] = string.format("Passive %s (%s) skipped: only a jewel or an item grants it (the file has no jewels).", p.id, node.dn or "")
			end
		else
			all[node.id] = node
			local ws = p.weaponSet
			if ws == 1 or ws == 2 or ws == 3 then
				inSet[ws][node.id] = true
				if ws == 3 then set3Listed = true end
			else
				base[node.id] = true
			end
		end
	end
	local sets = { {}, {}, {} }
	local splitUsed = false
	local promoted = {}
	for id in pairs(all) do
		local only, count = nil, 0
		for ws = 1, 3 do
			if inSet[ws][id] then only, count = ws, count + 1 end
		end
		if not base[id] and count == 1 then
			sets[only][#sets[only] + 1] = id
			splitUsed = true
		elseif not base[id] and count > 1 then
			promoted[#promoted + 1] = all[id].stringId
		end
	end
	for ws = 1, 3 do table.sort(sets[ws]) end
	if #promoted > 0 then
		table.sort(promoted)
		-- Two-set files keep R-32a's wording (R-32f rule 4).
		local where = set3Listed and "two or more weapon sets" or "both weapon sets"
		assumed[#assumed + 1] = "Passives listed in " .. where .. " are base nodes: " .. table.concat(promoted, ", ") .. "."
	end
	return all, sets, splitUsed, set3Listed
end

-- Skills -------------------------------------------------------------------------------------

local function resolveGem(gameId, assumed, optional)
	local variants = type(gameId) == "string" and data.gemsByGameId[gameId]
	if not variants or next(variants) == nil then
		if optional then return nil end
		refuse("unknown gem id '" .. tostring(gameId) .. "'")
	end
	local keys = sortedKeys(variants)
	if #keys > 1 then
		assumed[#assumed + 1] = string.format("Gem %s has %d PoB variants; the file does not say which, so %s was used.",
			gameId, #keys, variants[keys[1]].name)
	end
	return variants[keys[1]]
end

local function gemXml(gem, level)
	return string.format('<Gem gemId="%s" variantId="%s" skillId="%s" nameSpec="%s" level="%d" quality="0" enabled="true" count="1" enableGlobal1="true" enableGlobal2="true"/>',
		esc(gem.gameId), esc(gem.variantId or ""), esc(gem.grantedEffectId), esc(gem.name), level)
end

-- Active skills PoB uses as default attacks (Data/CharacterMeleeSkills), by grantedEffectId.
local defaultAttackSet
local function defaultAttackSkills()
	if defaultAttackSet then return defaultAttackSet end
	defaultAttackSet = {}
	for _, offHand in pairs(data.characterMeleeSkills) do
		for _, gems in pairs(offHand) do
			for _, gem in ipairs(gems) do
				if gem then defaultAttackSet[gem.grantedEffectId] = true end
			end
		end
	end
	return defaultAttackSet
end

local function signature(g)
	local ids = {}
	for _, sup in ipairs(g.supports) do ids[#ids + 1] = sup.gameId end
	for _, supId in ipairs(g.skipped or {}) do ids[#ids + 1] = "skipped:" .. supId end
	table.sort(ids)
	return table.concat(ids, ",")
end

-- Items --------------------------------------------------------------------------------------

local function stripMarkup(line)
	return (line:gsub("<[^>]*>", ""):gsub("[{}]", ""):gsub("^%s+", ""):gsub("%s+$", ""))
end

-- Unique raw texts from PoB's data, by title and by "Title, Base". Read from `data.uniques`
-- directly (the headless start now waits for `main.uniqueDB`, but this path does not depend on it).
local uniqueRaw
local function uniqueIndex()
	if uniqueRaw then return uniqueRaw end
	uniqueRaw = {}
	for _, kind in ipairs(sortedKeys(data.uniques)) do
		for _, raw in ipairs(data.uniques[kind]) do
			local title, base = raw:match("^%s*([^\r\n]+)\r?\n([^\r\n]+)")
			if title then
				uniqueRaw[title] = uniqueRaw[title] or raw
				uniqueRaw[title .. ", " .. base] = uniqueRaw[title .. ", " .. base] or raw
			end
		end
	end
	return uniqueRaw
end

-- A unique built the way PoB builds its unique DB. A unique can offer two independent choices
-- (Item.lua:377-387, ParseRaw 615-700): variants ("Variant:", `variant`, or per variant group
-- `variantGroupSelections` when lines carry "{group:N}") and, since PoB2 #2726 (v0.27.0), game
-- versions ("Version:", `selectedVersion`). A `.build` hint names a variant or a version exactly
-- (case-insensitive, trimmed); "Title (A) (B)" names one of each. Each dimension is matched on its
-- own; one the hint does not name keeps PoB's default, and the result names every such default.
local function trimLower(s) return (s:lower():gsub("^%s+", ""):gsub("%s+$", "")) end
local function findName(names, want)
	for i, n in ipairs(names or {}) do
		if trimLower(n) == want then return i end
	end
	return nil
end
local function groupIds(item)
	local ids = {}
	for g in pairs(item.variantGroups or {}) do ids[#ids + 1] = g end
	table.sort(ids)
	return ids
end
-- Variant groups PoB offers under the item's selected version (Item.lua:395-417).
local function activeGroupIds(item)
	local ids = {}
	for _, g in ipairs(groupIds(item)) do
		if #item:GetVariantGroupOptions(g, false) > 0 then ids[#ids + 1] = g end
	end
	return ids
end
-- Alt variant picks a unique carries besides its main variant (Item.lua:946-958, 1455-1471).
local ALT_FIELDS = { { "hasAltVariant", "variantAlt" }, { "hasAltVariant2", "variantAlt2" },
	{ "hasAltVariant3", "variantAlt3" }, { "hasAltVariant4", "variantAlt4" }, { "hasAltVariant5", "variantAlt5" } }
local function altNames(item)
	local names = {}
	if item:HasVariantGroups() then return names end -- PoB ignores alt variants then (Item.lua:2237)
	for _, f in ipairs(ALT_FIELDS) do
		if item[f[1]] then names[#names + 1] = tostring(item.variantList[item[f[2]]] or "?") end
	end
	return names
end
-- `skipMain`: the main variant was named; only alt picks (or other groups, `skipGroup`) defaulted.
local function variantDefault(item, skipGroup, skipMain)
	local vl = item.variantList
	if not vl or #vl < 2 then return nil end
	if item:HasVariantGroups() then
		local names = {}
		for _, g in ipairs(activeGroupIds(item)) do
			if g ~= skipGroup then
				names[#names + 1] = string.format("group %d: %s", g, tostring(vl[item.variantGroupSelections[g]] or "none"))
			end
		end
		if #names == 0 then return nil end
		return "PoB's default variant" .. (#names > 1 and "s" or "") .. " (" .. table.concat(names, "; ") .. ")"
	end
	local alts = altNames(item)
	local altNote = #alts > 0 and string.format("PoB's default alt variant%s (%s)", #alts > 1 and "s" or "", table.concat(alts, "; ")) or nil
	if skipMain then return altNote end
	local main = "PoB's default variant (" .. tostring(vl[item.variant] or "?") .. ")"
	return altNote and main .. " and " .. altNote or main
end
local function versionDefault(item)
	local vl = item.versionList
	if not vl or #vl < 2 then return nil end
	return "PoB's default version (" .. tostring(vl[item.selectedVersion] or "?") .. ")"
end
-- "variant", "version" or "variant or version": what a hint on this item can name.
local function dimensionWord(item)
	local hasVariant = item.variantList and #item.variantList > 1
	local hasVersion = item.versionList and #item.versionList > 1
	if hasVariant and hasVersion then return "variant or version" end
	return hasVersion and "version" or "variant"
end

-- Returns the item and a result: `unmatched` (the hint, when it names no choice PoB applies; then
-- nothing of it is used), `why` (a named choice PoB could not apply), `shown` (the hint as quoted in
-- notes), `defaults` (one note per defaulted dimension) and `word` (what a hint on it can name).
local function uniqueItem(raw, hint)
	local item = new("Item"):Item(raw, "UNIQUE", true)
	if not item.base then return nil end
	local res = {}
	local variantIdx, versionIdx
	if hint then
		local function resolve(parts)
			local v, ver
			for _, p in ipairs(parts) do
				local want = trimLower(p)
				local vi = not v and findName(item.variantList, want)
				local ri = not ver and findName(item.versionList, want)
				if vi then v = vi elseif ri then ver = ri else return nil, nil, p end
			end
			return v, ver
		end
		-- The whole hint first: some variant names hold parentheses ("All Resistances (Pre 0.2.0)").
		local parts, bad = { hint }, nil
		variantIdx, versionIdx = resolve(parts)
		if not variantIdx and not versionIdx and hint:find("%)%s*%(") then
			parts = {}
			for p in (hint .. ") ("):gmatch("(.-)%)%s*%(") do parts[#parts + 1] = p end
			variantIdx, versionIdx, bad = resolve(parts)
		end
		if not variantIdx and not versionIdx then res.unmatched = hint end
		-- A failed "(A) (B)" quotes the part that matched nothing; the whole hint is still dropped.
		res.shown = "'" .. (bad or table.concat(parts, "' and '")) .. "'"
	end
	local group
	if versionIdx then item.selectedVersion = versionIdx end
	if variantIdx then
		if item:HasVariantGroups() then
			-- The first variant group that offers this variant under the selected version (PoB selects
			-- per group; Item.lua:389-393, CheckModLineVariant 2544-2566).
			for _, g in ipairs(groupIds(item)) do
				if item:IsVariantGroupOptionEligible(g, variantIdx) then group = g break end
			end
			if group then item.variantGroupSelections[group] = variantIdx end
		else
			item.variant = variantIdx
		end
	end
	if variantIdx or versionIdx then item:BuildAndParseRaw() end
	-- Read the choices back: ParseRaw re-normalises them, so a choice PoB dropped is not claimed.
	if versionIdx and item.selectedVersion ~= versionIdx then res.unmatched = hint end
	if variantIdx then
		local applied
		if item:HasVariantGroups() then
			applied = group and item.variantGroupSelections[group] == variantIdx
		else
			applied = item.variant == variantIdx
		end
		if not applied then
			res.unmatched = hint
			res.why = item.versionList
				and string.format("PoB offers variant '%s' in no variant group with version %s",
					item.variantList[variantIdx], tostring(item.versionList[item.selectedVersion]))
				or string.format("PoB offers variant '%s' in no variant group", item.variantList[variantIdx])
		end
	end
	local defaults = {}
	local function add(note) if note then defaults[#defaults + 1] = note end end
	if res.unmatched then
		-- Nothing of the hint is claimed: rebuild from the template so every default is PoB's own.
		item = new("Item"):Item(raw, "UNIQUE", true)
		add(variantDefault(item))
		add(versionDefault(item))
	else
		if not variantIdx then add(variantDefault(item)) else add(variantDefault(item, group, true)) end
		if not versionIdx then add(versionDefault(item)) end
	end
	res.defaults = defaults
	res.word = dimensionWord(item)
	return item, res
end

local function newItem(raw)
	local ok, item = pcall(function() return new("Item"):Item(raw) end)
	if ok and item and item.base then return item end
	return nil
end

-- R-08-granted item 7: a rare or magic item, with the skill that every item of its base grants (a staff, a wand, a
-- sceptre) when the file's text has none. At the top of the base's level range, 20, as the file's own gems.
local function newPlainItem(raw)
	local item = newItem(raw)
	if not item or #item.grantedSkills > 0 then return item end
	local lines = {}
	for line in (item.base.implicit or ""):gmatch("[^\n]+") do
		if line:match("^Grants Skill: Level ") then lines[#lines + 1] = (line:gsub("%(%d+%-(%d+)%)", "%1")) end
	end
	if #lines == 0 then return item end
	local at, stop = raw:find("\nImplicits: 0\n", 1, true)
	return newItem(raw:sub(1, at) .. "Implicits: " .. #lines .. "\n" .. table.concat(lines, "\n") .. raw:sub(stop)) or item
end

-- R-32a: the PoB base a `.build` rare line names, or nil. PoB2 868135a keys data.itemBases by metadata
-- id and lists same-named bases in data.itemBasesByName, best default first (Data.lua:1174-1194); like
-- data.getItemBase (Data.lua:1198) and Item.lua:1122-1124, a " (...)" suffix is stripped when the full
-- name is not a base. Returns the base name to write and, when the name maps to more than one base, a
-- "Base Type Id:" line that fixes the choice (Item.lua:851-859, ResolveBaseCandidate returns the saved
-- id), so PoB never silently takes its first candidate. Rule, named in `assumed`: a suffix that occurs in
-- exactly one candidate's implicit picks it (".build" files carry no implicits otherwise); else the
-- first candidate in PoB's own order (not hidden, lowest level requirement, then metadata id). All
-- candidates of one name share an item type at 868135a, so the slot cannot tell them apart.
-- One base out of several same-named candidates, by the rule above; records the pick in `assumed`.
local function pickBase(cands, suffix, shownName, assumed, label)
	local pick, why
	if suffix then
		local want = suffix:lower()
		local hits = {}
		for _, c in ipairs(cands) do
			if (c.implicit or ""):lower():find(want, 1, true) then hits[#hits + 1] = c end
		end
		if #hits == 1 then pick, why = hits[1], "its implicit names \"" .. suffix .. "\"" end
	end
	if not pick then pick, why = cands[1], "PoB's first: not hidden, lowest level requirement, then id" end
	local ids = {}
	for _, c in ipairs(cands) do ids[#ids + 1] = c.id end
	assumed[#assumed + 1] = string.format("%s: base '%s' matches %d PoB bases (%s); %s was used (%s).",
		label or "Item", shownName, #cands, table.concat(ids, ", "), pick.id, why)
	return pick
end

local function rareBase(line, assumed, label)
	-- A quality prefix is not part of the base name (Item.lua:1120).
	line = line:gsub("^Superior ", "")
	if not data.itemBasesByName then
		-- Older pins key data.itemBases by display name, one base each.
		return data.itemBases[line] and line or nil
	end
	local cands, suffix = data.itemBasesByName[line], nil
	if not cands then
		local stem, tail = line:match("^(.-) %((.+)%)$")
		if stem then cands, suffix = data.itemBasesByName[stem], tail end
	end
	if not cands or #cands == 0 then return nil end
	if #cands == 1 then return cands[1].name, nil end
	local pick = pickBase(cands, suffix, line, assumed, label)
	return pick.name, "Base Type Id: " .. pick.id .. "\n"
end

-- The `assumed` note for a unique named by `unique_name`, or nil when every choice it offers was
-- named and applied. Each defaulted dimension (variant, variant group, version) is named on its own.
local function defaultsNote(label, title, hint, res)
	local d = res.defaults
	local used = table.concat(d, " and ") .. (#d > 1 and " were used." or " was used.")
	if res.unmatched then
		local rest = #d > 0 and used or "PoB's template was used."
		if res.why then return string.format("%s: %s for %s is not used (%s); %s", label, res.shown, title, res.why, rest) end
		return string.format("%s: no %s of %s matches %s; %s", label, res.word, title, res.shown, rest)
	end
	if #d == 0 then return nil end
	if hint then return string.format("%s: %s names only part of %s's choices; %s", label, res.shown, title, used) end
	return string.format("%s: the file names no %s of %s; %s", label, res.word, title, used)
end

-- Returns an Item, or nil plus the reason it could not be read (unknown unique, unreadable text).
local function buildItem(entry, assumed, label)
	if entry.uniqueName then
		local title, hint = entry.uniqueName:match("^(.-)%s*%((.-)%)%s*$")
		title = title or entry.uniqueName
		local raw = uniqueIndex()[title]
		local item, res
		if raw then item, res = uniqueItem(raw, hint) end
		-- R-32e: a unique PoB's data lacks is skipped like an unreadable item, not refused.
		if not item then return nil, "unique '" .. entry.uniqueName .. "' is not in Path of Building's data" end
		assumed[#assumed + 1] = defaultsNote(label, title, hint, res)
		return item
	end
	local lines = {}
	for _, l in ipairs({ entry.baseName, unpack(list(entry.mods)) }) do
		-- Markup first, then a "N. " numbering prefix (needs whitespace: "0.4% ..." is a mod).
		local s = stripMarkup(tostring(l)):gsub("^%d+%.%s+", "")
		if s ~= "" then lines[#lines + 1] = s end
	end
	if #lines == 0 then return nil, "no item text" end
	-- A unique named by its title line (PoB's exporter writes "Title\nBase", no unique_name).
	local raw = (lines[2] and uniqueIndex()[lines[1] .. ", " .. lines[2]]) or uniqueIndex()[lines[1]]
	local unique, res
	if raw then unique, res = uniqueItem(raw) end
	if unique then
		local defaults = #res.defaults > 0 and ", " .. table.concat(res.defaults, " and ") or ""
		assumed[#assumed + 1] = string.format("%s: %s read as the PoB unique of that name%s.", label, lines[1], defaults)
		return unique
	end
	-- Rare: the base is the first line that is a known base type; a name line may precede it.
	local baseAt, base, baseIdLine
	for i = 1, math.min(2, #lines) do
		local found, idLine = rareBase(lines[i], assumed, label)
		if found then baseAt, base, baseIdLine = i, found, idLine break end
	end
	if baseAt then
		local name = baseAt == 2 and lines[1] or "Planner Item"
		local mods = { unpack(lines, baseAt + 1) }
		local item = newPlainItem("Rarity: RARE\n" .. name .. "\n" .. base .. "\n" .. (baseIdLine or "") .. "Implicits: 0\n" .. table.concat(mods, "\n"))
		if item then return item end
		return nil, "PoB could not parse it as a rare " .. lines[baseAt]
	end
	-- Magic: a single name line that carries the base inside it. A " (...)" hint after the base is
	-- dropped from the name (PoB drops it too, Item.lua:1116) and kept to pick among same-named bases.
	local magicLine, hint = lines[1], nil
	local before, tail, after = magicLine:match("^(.-) %(([^()]+)%)(.*)$")
	if before then magicLine, hint = before .. after, tail end
	local magicRest = "\nImplicits: 0\n" .. table.concat({ unpack(lines, 2) }, "\n")
	local item = newPlainItem("Rarity: MAGIC\n" .. magicLine .. magicRest)
	-- Same rule as rareBase when PoB found several same-named bases (Item.lua:1152 keeps them as
	-- baseCandidates, in itemBasesByName order), fixed with "Base Type Id:" and named.
	local cands = item and item.baseCandidates
	if cands and #cands > 1 then
		local pick = pickBase(cands, hint, cands[1].name, assumed, label)
		item = newPlainItem("Rarity: MAGIC\n" .. magicLine .. "\nBase Type Id: " .. pick.id .. magicRest) or item
	end
	if item then return item end
	return nil, "no known base type in '" .. lines[1] .. "'"
end

local function contains100(interval)
	return interval == nil or (interval[1] <= 100 and interval[2] >= 100)
end

local function resolveItems(items, assumed)
	local slotByInventory = {}
	for slotName, mapping in pairs(data.buildFileInventorySlotMap) do
		slotByInventory[mapping.id .. ":" .. tostring(mapping.slot_x)] = slotName
		-- Real game files put charms on Charm1 slot_x 0..2; PoB's exporter map puts them on Flask1 slot_x 2..4.
		if mapping.id == "Flask1" and mapping.slot_x >= 2 then
			slotByInventory["Charm1:" .. tostring(mapping.slot_x - 2)] = slotName
		end
	end
	local chosen, order = {}, {}
	for i, entry in ipairs(items) do
		local key = tostring(entry.inventoryId) .. ":" .. tostring(entry.slotX)
		local slotName = slotByInventory[key]
		if not slotName then
			refuse(string.format("unknown inventory slot '%s' (slot_x %s)", tostring(entry.inventoryId), tostring(entry.slotX)))
		end
		if entry.slotY ~= nil and entry.slotY ~= 0 then
			refuse(string.format("inventory slot '%s' has slot_y %s (only 0 is known)", tostring(entry.inventoryId), tostring(entry.slotY)))
		end
		local prev = chosen[slotName]
		if not prev then
			chosen[slotName] = { entry = entry, index = i }
			order[#order + 1] = slotName
		else
			-- Several items for one slot: the one for level 100 wins, else the first.
			local keep = (not contains100(prev.entry.levelInterval) and contains100(entry.levelInterval)) and { entry = entry, index = i } or prev
			assumed[#assumed + 1] = string.format("Several items for %s; the file's entry %d was used (character level 100).", slotName, keep.index)
			chosen[slotName] = keep
		end
	end
	-- R-32e: `skipped` holds the PoB slot of every item that could not be rebuilt, in file order.
	local out, skipped = {}, setmetatable({}, AS_ARRAY)
	for _, slotName in ipairs(order) do
		local c = chosen[slotName]
		local item, why = buildItem(c.entry, assumed, slotName)
		if item then
			out[#out + 1] = { slot = slotName, item = item }
		else
			assumed[#assumed + 1] = string.format("%s skipped: %s.", slotName, why)
			skipped[#skipped + 1] = slotName
		end
	end
	return out, skipped
end

-- XML ----------------------------------------------------------------------------------------

local function treeXml(version, tree, classId, ascId, class, asc, allNodes, sets)
	local ids = {}
	for id in pairs(allNodes) do ids[#ids + 1] = id end
	for _, id in ipairs({ class.startNodeId, asc and asc.startNodeId }) do
		if id and not allNodes[id] then ids[#ids + 1] = id end
	end
	table.sort(ids)
	local parts = {
		string.format('<Tree activeSpec="1">\n<Spec title="Planner" treeVersion="%s" classId="%d" ascendClassId="%d" classInternalId="%s" ascendancyInternalId="%s" secondaryAscendClassId="0" masteryEffects="" nodes="%s">',
			version, classId, ascId, tostring(class.integerId), esc(asc and asc.internalId or ""), table.concat(ids, ",")),
	}
	for ws = 1, 3 do
		if #sets[ws] > 0 then
			parts[#parts + 1] = string.format('<WeaponSet%d nodes="%s"/>', ws, table.concat(sets[ws], ","))
		end
	end
	parts[#parts + 1] = "<Sockets/>\n</Spec>\n</Tree>"
	return table.concat(parts, "\n")
end

local function itemsXml(items)
	local parts, slots = { '<Items activeItemSet="1" useSecondWeaponSet="false">' }, {}
	for i, it in ipairs(items) do
		parts[#parts + 1] = string.format('<Item id="%d">\n%s\n</Item>', i, esc(it.item:BuildRaw()))
		slots[#slots + 1] = string.format('<Slot name="%s" itemId="%d" itemPbURL=""/>', esc(it.slot), i)
	end
	parts[#parts + 1] = '<ItemSet id="1" title="Default" useSecondWeaponSet="false">'
	for _, s in ipairs(slots) do parts[#parts + 1] = s end
	parts[#parts + 1] = "</ItemSet>\n</Items>"
	return table.concat(parts, "\n")
end

local function documentXml(class, asc, skills, tree, items)
	return table.concat({
		"<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
		"<PathOfBuilding2>",
		string.format('<Build level="100" characterLevelAutoMode="false" className="%s" ascendClassName="%s" mainSocketGroup="1" targetVersion="%s" viewMode="TREE"/>',
			esc(class.name), esc(asc and asc.name or "None"), esc(liveTargetVersion)),
		'<Skills activeSkillSet="1" defaultGemLevel="normalMaximum" defaultGemQuality="0">\n<SkillSet id="1">',
		skills,
		"</SkillSet>\n</Skills>",
		tree,
		items,
		'<Config activeConfigSet="1">\n<ConfigSet id="1" title="Default"/>\n</Config>',
		"</PathOfBuilding2>",
	}, "\n")
end

-- R-32a rule 2/3: `.build` (parseBuildFile output) -> PoB build XML, what was assumed, the
-- file's passives left unallocated (rule 3 exception) and the slots whose item was skipped (R-32e).
function M.fromBuildFile(p, ctx)
	local b = type(p) == "table" and p.build
	if type(b) ~= "table" then refuse("missing build") end
	local assumed = {}
	-- R-32e: the caller passes the newest supported tree version (R-34 hold applied); default PoB's newest.
	local version = latestTreeVersion
	if p.treeVersion ~= nil then
		if type(p.treeVersion) ~= "string" or not treeVersions[p.treeVersion] then refuse("unknown tree version '" .. tostring(p.treeVersion) .. "'") end
		version = p.treeVersion
	end
	local tree = main.tree[version] or main:LoadTree(version)
	local classId, ascId, class, asc = resolveClass(tree, b.ascendancy)
	local ownStart = {}
	if class.startNodeId then ownStart[class.startNodeId] = true end
	if asc and asc.startNodeId then ownStart[asc.startNodeId] = true end
	local allNodes, sets, splitUsed, set3Listed = resolvePassives(tree, list(b.passives), assumed, ownStart)

	-- Gems are resolved before anything is built, so an unknown active gem id is refused first.
	-- R-32e rule 6: an unknown support gem id is skipped, named in `assumed` and listed in `skippedSupports`.
	local groups, skippedSupports = {}, setmetatable({}, AS_ARRAY)
	for _, s in ipairs(list(b.skills)) do
		local active = resolveGem(s.id, assumed)
		local g = { active = active, supports = {}, skipped = {} }
		for _, sup in ipairs(list(s.supports)) do
			local resolved = resolveGem(sup.id, assumed, true)
			if resolved then
				g.supports[#g.supports + 1] = resolved
			else
				local supId = tostring(sup.id)
				g.skipped[#g.skipped + 1] = supId
				assumed[#assumed + 1] = string.format("%s: support '%s' skipped: not in Path of Building's data.",
					active.name, supId)
				skippedSupports[#skippedSupports + 1] = { skill = active.name, gameId = supId }
			end
		end
		groups[#groups + 1] = g
	end
	local items, skippedSlots = resolveItems(list(b.items), assumed)

	local itemPart = itemsXml(items)

	-- Pass 1 (tree and items only): what PoB allocates and which skills it grants by itself.
	-- Returns the probe plus the file's node ids PoB did not allocate and the ones it added.
	local function probeTree(treePart)
		local probe = new("CompareEntry"):CompareEntry(documentXml(class, asc, "", treePart, itemPart), "build-file")
		if ctx and ctx.after then ctx.after() end
		if not (probe and probe.spec and probe.skillsTab) then refuse("PoB could not build the tree and items") end
		local want, got = {}, {}
		for id in pairs(allNodes) do
			if not ownStart[id] then want[id] = true end
		end
		-- Nodes an item grants (anoints and the like) are the items' doing, not the tree's (as in facts.lua).
		for id, node in pairs(probe.spec.allocNodes) do
			if type(id) == "number" and id < 65536 and not ownStart[id] then
				if node.isGrantedPassive and node.isFreeAllocate then want[id] = nil else got[id] = true end
			end
		end
		local missing, extra = {}, {}
		for id in pairs(want) do if not got[id] then missing[#missing + 1] = id end end
		for id in pairs(got) do if not want[id] then extra[#extra + 1] = id end end
		table.sort(missing)
		table.sort(extra)
		return probe, missing, extra
	end
	local function refuseDiff(probe, missing, extra)
		local m, e = {}, {}
		for _, id in ipairs(missing) do m[#m + 1] = nodeName(id, allNodes[id]) end
		for _, id in ipairs(extra) do e[#e + 1] = nodeName(id, probe.spec.allocNodes[id]) end
		table.sort(m)
		table.sort(e)
		refuse("allocated passives differ from the file (not allocated: " .. table.concat(m, ", ")
			.. "; extra: " .. table.concat(e, ", ") .. ")")
	end

	local treePart = treeXml(version, tree, classId, ascId, class, asc, allNodes, sets)
	local probe, missing, extra = probeTree(treePart)
	-- R-32f rule 3: set-3 content needs a third weapon set in the rebuilt build (PoB's GetWeaponSetCount,
	-- read after calcs so an ascendancy's "Gain an additional Weapon Set" counts).
	local set3Items = {}
	for _, entry in ipairs(list(b.items)) do
		if entry.inventoryId == "Weapon3" or entry.inventoryId == "Offhand3" then
			set3Items[#set3Items + 1] = tostring(entry.inventoryId)
		end
	end
	if set3Listed or #set3Items > 0 then
		local count = probe.itemsTab and probe.itemsTab.GetWeaponSetCount and probe.itemsTab:GetWeaponSetCount() or 2
		if count < 3 then
			local what = {}
			if set3Listed then what[#what + 1] = "passives with weapon_set 3" end
			if #set3Items > 0 then what[#what + 1] = "items in " .. table.concat(set3Items, ", ") end
			refuse("the file uses the third weapon set (" .. table.concat(what, " and ")
				.. ") but " .. tostring(asc and asc.name or class.name) .. " has only two weapon sets in PoB (no \"Gain an additional Weapon Set\")")
		end
	end
	-- Rule 3 exception: a few nodes PoB cannot allocate (e.g. connected only through a jewel, which the
	-- file lacks) are dropped and listed. Threshold over the file's distinct passive ids (not measured).
	local distinct = 0
	for _ in pairs(allNodes) do distinct = distinct + 1 end
	local limit = math.max(3, math.floor(distinct * 5 / 100))
	local unallocated = setmetatable({}, AS_ARRAY)
	if #extra == 0 and #missing > 0 and #missing <= limit then
		local names = {}
		for _, id in ipairs(missing) do
			unallocated[#unallocated + 1] = { id = id, stringId = allNodes[id].stringId }
			names[#names + 1] = nodeName(id, allNodes[id])
			allNodes[id] = nil
		end
		for ws = 1, 3 do
			local keep = {}
			for _, id in ipairs(sets[ws]) do if allNodes[id] then keep[#keep + 1] = id end end
			sets[ws] = keep
		end
		assumed[#assumed + 1] = string.format("Passives PoB cannot allocate from this file (connected only through something the file lacks, such as a jewel) were left out and are not measured: %s.",
			table.concat(names, ", "))
		treePart = treeXml(version, tree, classId, ascId, class, asc, allNodes, sets)
		probe, missing, extra = probeTree(treePart)
	end
	if #missing > 0 or #extra > 0 then refuseDiff(probe, missing, extra) end
	-- Skills PoB grants from the tree or items (default attacks are handled apart, below).
	local grantsBySkill = {}
	for _, group in ipairs(probe.skillsTab.socketGroupList) do
		local first = group.gemList and group.gemList[1]
		if group.source and group.source ~= "Default Attack" and first and first.skillId then
			local list_ = grantsBySkill[first.skillId] or {}
			list_[#list_ + 1] = { source = group.source, slot = group.slot }
			grantsBySkill[first.skillId] = list_
		end
	end

	-- Default attacks: PoB adds them from the equipped weapons; never a socket group or the main skill.
	local defaultAttack = defaultAttackSkills()
	local kept = {}
	for _, g in ipairs(groups) do
		if defaultAttack[g.active.grantedEffectId] then
			assumed[#assumed + 1] = g.active.name .. " is a default attack PoB adds from the weapon; skipped."
		else
			kept[#kept + 1] = g
		end
	end

	-- A granted skill keeps PoB's group (same source and slot); only its supports are added. Groups of a
	-- granted skill are matched to its grants only when that cannot change the result, else refused.
	local bySkill, order = {}, {}
	for _, g in ipairs(kept) do
		local id = g.active.grantedEffectId
		if not bySkill[id] then bySkill[id] = {} order[#order + 1] = id end
		bySkill[id][#bySkill[id] + 1] = g
	end
	for _, id in ipairs(order) do
		local grants, gs = grantsBySkill[id], bySkill[id]
		if grants then
			local first, allEmpty, same = signature(gs[1]), true, true
			for _, g in ipairs(gs) do
				local sig = signature(g)
				if sig ~= "" then allEmpty = false end
				if sig ~= first then same = false end
			end
			if not allEmpty and not (same and #gs >= #grants) then
				local sources = {}
				for _, gr in ipairs(grants) do sources[#sources + 1] = gr.source .. (gr.slot and (" in " .. gr.slot) or "") end
				refuse(string.format("%s: %d groups in the file, %d granted by PoB (%s), with different supports; cannot tell which group is which",
					gs[1].active.name, #gs, #grants, table.concat(sources, "; ")))
			end
			for i = 1, math.min(#gs, #grants) do
				gs[i].grant = grants[i]
				assumed[#assumed + 1] = string.format("%s is granted by PoB itself (%s); not added as a gem, its supports go into PoB's group.",
					gs[i].active.name, grants[i].source)
			end
		end
	end

	local skillParts = {}
	for i, g in ipairs(kept) do
		local attrs = 'enabled="true" label="" mainActiveSkill="1" mainActiveSkillCalcs="1"'
		if g.grant then
			attrs = attrs .. string.format(' source="%s"', esc(g.grant.source))
			if g.grant.slot then attrs = attrs .. string.format(' slot="%s"', esc(g.grant.slot)) end
		end
		if #g.skipped > 0 then
			attrs = attrs .. ' skippedSupport="true"'
		end
		local gems = { gemXml(g.active, 20) }
		for _, sup in ipairs(g.supports) do gems[#gems + 1] = gemXml(sup, 1) end
		skillParts[#skillParts + 1] = "<Skill " .. attrs .. ">\n" .. table.concat(gems, "\n") .. "\n</Skill>"
		if i == 1 then
			assumed[#assumed + 1] = "The file has no main-skill flag; the first skill group (" .. g.active.name .. ") is the main skill."
		end
	end

	assumed[#assumed + 1] = "Character level 100 (the file has no level)."
	assumed[#assumed + 1] = "Active gems at level 20 quality 0, supports at level 1 quality 0 (the file has no gem level or quality)."
	assumed[#assumed + 1] = "Attribute passives keep PoB's default choice (the file has no attribute choice)."
	assumed[#assumed + 1] = "Tree version " .. version .. (version == latestTreeVersion and ", the newest PoB supports." or ", the newest this tool supports.")
	if splitUsed then
		assumed[#assumed + 1] = set3Listed
			and "A passive listed only with one weapon set belongs to that set; one listed without a set or in two or more sets is a base node."
			or "A passive listed only with one weapon set belongs to that set; one listed without a set or in both is a base node."
	end
	if #items > 0 then
		assumed[#assumed + 1] = "Rare and magic items are rebuilt from their text with no implicits, except the skill their base grants, at level 20; runes, quality and enchants are read as explicit mods."
	end

	return {
		xml = documentXml(class, asc, table.concat(skillParts, "\n"), treePart, itemPart),
		assumed = setmetatable(assumed, AS_ARRAY),
		unallocated = unallocated,
		skippedSlots = skippedSlots,
		skippedSupports = skippedSupports,
	}
end

return M
