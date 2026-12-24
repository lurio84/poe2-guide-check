# R-08-weapon-pair: a weapon and an off-hand that only fit together are one change (2026-12-24)

Part of R-08 (blind-spot loop). **Why:** Compare and the loop replace one hand and keep the other, and nothing asked PoB2 whether the two can be held together (`CompareTab.lua:2802`, `CalcSetup.lua:1265-1277` at fe64d19). F7 user holding a two-handed staff, guide wand + focus (`pinnacle-boss`): the focus ranked "adopt" next to the staff, +5.9 % DPS / +21.3 % EHP; the real change is the pair, +67.5 % / +21.3 %. Bow + quiver to the guide's wand kept the quiver: EHP -12.5 %, really -26.6 %. Wand + shield to a sceptre dropped the shield: EHP -71.4 %, really -2.6 %.

1. **PoB2 decides which pairs fit:** its own `ItemsTab:IsItemValidForSlot`, asked on the user's build with the four pair keystones it has (Giant's Blood, Instruments of Power, Lord of the Wilds, Arcane Archery; from the tree, the ascendancy or an item). The tool keeps no list of weapon types. An item whose base PoB2 does not know counts as fitting (R-20 already warns about it).
2. **Which weapons:** those of the weapon set that is measured: set 1 where Compare's plain `Weapon` rows are ranked, the guide's active set under `swapped` (R-08-swap), set 3 under R-33e. Three pairs are asked: guide main hand + user off-hand, user main hand + guide off-hand, and the guide's own pair. An empty off-hand always fits.
3. **Both single changes fit:** two changes, as before (R-08-swap and R-33e still move both hands together).
4. **One does not, the guide's pair does:** one `slotset` loop unit puts on both of the guide's hands; an empty guide off-hand empties the user's. So a two-hander that replaces a weapon and an off-hand is one change that also shows the off-hand leaving. R-08-swap items 3, 4 and 7 apply: both units carry the figures and the `setKey`, one ranked entry, no `rowKeys`. The Compare `slot:Weapon N` rows of those units describe another change and are left out of `rows`.
5. **The guide's pair does not fit on the user's build:**
   - The guide's off-hand gets no number, only a note naming the keystone the build lacks. Exception: where the hands are measured apart and it fits the user's own main hand, it is a single change as before.
   - The guide's main hand is measured with the user's off-hand if that fits, otherwise with none, and a note says which.
6. **A replaced main hand keeps the user's off-hand exactly when PoB2 allows the pair**, in every Compare and loop figure (load patch, R-04a-patch): the quiver leaves with the bow, and a shield stays next to a sceptre, or next to a two-hander when Giant's Blood comes from an item. The other weapon sets' off-hands stay (R-17r).
7. Every figure equals the build saved with those two hands and loaded fresh, within 0.01 percentage points. **Oracle trap:** while loading, PoB2 assumes all four keystones (`ItemsTab.lua:2859-2860`), so a build saved with an impossible pair keeps it. An oracle must write both hands of a pair that fits.

**Known limit (maintainer 2026-12-24):** PoB2 allows pairs the game's own text forbids (two sceptres, a claw with anything but a claw, a spear or a flail with another martial weapon); the tool follows PoB2.

**Verified by:** `tests/engine/weapon-pair.test.ts`, `tests/engine/weapon-pair-sets.test.ts`, `tests/engine/pob-patches-two-hand.test.ts`.
