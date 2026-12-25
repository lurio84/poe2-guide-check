-- R-17w rule 2: an active skill's name. PoB writes a spectre's or a companion's name on the gem's shared data
-- (CalcDefence.lua:205-216), so there the last creature written names them all, also in the next build loaded.
-- The name comes from the skill's own creature instead, as in PoB's calcs.getActiveSkillDisplayName; without one it is
-- "Spectre" or "Companion".
return function(skill)
	local effect = skill and skill.activeEffect and skill.activeEffect.grantedEffect
	local name = effect and effect.name
	if not name or not effect.minionList then return name end
	local kind = name:match("^(Spectre):") or name:match("^(Companion):")
	if not kind then return name end
	local creature = skill.minion and skill.minion.minionData
	return creature and creature.name and kind .. ": " .. creature.name or kind
end
