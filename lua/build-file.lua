-- poe2-guide-check: GGG `.build` planner file <-> PoB build (R-32a).
-- Own code; loaded by bridge.lua via dofile. Uses PoB2's own data and modules at runtime
-- (BuildExportPoE2, the tree's classes and node ids, Data/Gems gameIds, the Item class).

local M = {}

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

return M
