-- R-08-path: a guide passive path as PoB2's calculator takes it (`addNodes`): every passive of it at once, each in its
-- weapon set, an attribute passive with the attribute the guide chose. The build's own nodes are not touched.
-- `list`: { { id, set }, ... }, `set` 0 for a passive of every weapon set, else 1-3 in the loaded build's numbering.
return function(b, entry, list)
	assert(type(list) == "table" and #list > 0, "a path needs its passives")
	local add = {}
	for _, p in ipairs(list) do
		local node = assert(b.spec.nodes[p.id], "no passive " .. tostring(p.id) .. " in the build's tree")
		assert(p.set == 0 or p.set == 1 or p.set == 2 or p.set == 3, "a passive's set must be 0, 1, 2 or 3")
		local guide = node.isAttribute and entry.spec.nodes[p.id]
		add[setmetatable({ allocMode = p.set, modList = guide and guide.modList or nil }, { __index = node })] = true
	end
	return add
end
