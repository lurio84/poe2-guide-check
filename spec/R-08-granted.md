# R-08-granted: an item brings and takes the skills it grants (2026-12-24)

Part of R-08 and R-17. **Why:** PoB2 creates and removes the skill groups that items grant only in its MAIN calculation (`CalcSetup.lua:1957`, `if env.mode == "MAIN"`, at fe64d19). Compare and the single-item loop units use its calculator, so the old item's skill stayed and the new item's never came. F4 user with a staff that grants Sigil of Power: a plain staff read +4.9 % DPS "adopt" and is really -9.8 %.

1. **Every swap of one item** (Compare `slot:` rows; loop `item` units: same name, anoint-adjusted, set 3) **where either item grants a skill** equips the item for real, with a full recalculation, and undoes it, as `slotset` units already do. Any slot counts. Swaps where neither item grants a skill keep PoB2's calculator and their exact figures.
2. **The off-hand rule of R-08-weapon-pair item 6 holds:** a replaced main hand empties an off-hand PoB2 refuses next to it.
3. **Both items grant the same skill:** its group stays, with the player's supports, its settings and its place as the main skill, and takes the new item's level. PoB2 on its own would drop the supports, because it knows a granted group by its item. This also holds for `slotset` units.
4. **The main skill is one the old item grants and the new one does not:** the figure is what PoB2 computes after the swap, for the skill that takes its place, and the row carries the flag `main skill changed: A -> B`, as loop units do (R-08-swap item 7). No row with that flag is ever `adopt`: a gain reads `unclear` (R-11-verdict), because it compares two different skills.
5. **Undo is exact:** group order, supports, levels, weapon sets, main skill and PoB2's store of removed groups are as before (the snapshot of R-08-choice), and so are the names of the jewel sockets, which PoB2 renumbers when an item grants a passive.
6. Every figure equals the build saved with the new item and loaded fresh, within 0.01 percentage points. When item 3 applies, that saved build must name the new item as the group's source, or PoB2 drops the supports on load.
7. **A `.build` guide's item gets the skill its base always grants** (staffs, wands, sceptres), at level 20 like the file's gems, unless the file writes one; `assumed` says so. The file cannot list it, and without it a guide staff of the player's own base would read as losing the skill. The weapon-set matching (R-07) leaves out the item skills a `.build` file does not list, so they never decide which sets are compared.

**Not covered:** skills that passives grant (a tree row or an anoint; choice nodes have R-08-choice), and the default attack a weapon brings when no item grants a skill: PoB2 keeps the old one, which only matters if it is the main skill.

**Verified by:** `tests/engine/item-granted-skills.test.ts`, `tests/unit/main-skill-change-verdict.test.ts`, `tests/engine/build-file-base-skill.test.ts`.
