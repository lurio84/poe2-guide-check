-- R-08-usable item 8: whether the player could socket this gem instance themselves. PoB2's own test for the gems it
-- offers (SkillsTab.lua, FindSkillGem); a passive can grant such a gem (Leylines) or a skill that is none (Meditate).
return function(gem)
	local data = gem.gemData
	return data ~= nil and not (data.uniqueTriggered or data.grantedEffect.fromItem or data.grantedEffect.fromTree)
end
