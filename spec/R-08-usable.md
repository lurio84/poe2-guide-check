# R-08-usable: what the player can really do (2026-12-24)

Part of R-08. **Why:** the first card of F4 was "gem level 14 -> 19, +91.1 %", which needs character level 84; the user is 64 and level 15, usable today, gives +14.1 %. On F7 nine jewels were measured in a "best socket" the user does not have. A real level-96 pair had a third card with an amulet that leaves three attributes short, without a word.

**What PoB2 does (probe 2026-12-24, v0.27.0):**
- Attributes: `CalcPerform.lua` ("Process attribute requirements") keeps, per attribute, the highest requirement among the worn items of the calculated weapon set, the enabled gems and the support gems (5 each) in `ReqStr`, `ReqDex` and `ReqInt`. The sidebar only warns (`BuildDisplayStats.lua:132`).
- Level: `item.requirements.level` and the gem level's `levelRequirement` only colour the tooltips.
- Spirit: `CalcDefence.lua` (`doActorLifeManaSpiritReservation`) keeps every reservation when they exceed the total: `SpiritUnreserved` goes below 0 and the sidebar warns. Total and reservations are read per weapon set.
- None of them changes any number. F4's user with "900% increased Attribute Requirements" (needs 1030 Int, has 112) and F4's guide Body Armour with its `LevelReq` lowered from 65 to 1: every other output is identical.
- So a requirement is a fact about the change, read after making it: F4's Body Armour takes away 19 Str that Entangle needs.

## R-08-usable: requirements
1. Every measured change that can leave a requirement unmet is made on the user's build, in the state the rows are measured in, and read back: item slots, slot sets, jewels, support, gem-level and choice loop units, `group:` rows (in the place of the user's paired group), `support:` rows, and the passives that change requirements (Giant's Blood triples those of martial weapons) or Spirit (Ancestral Bond: each totem reserves 75).
2. `needs` lists what the change leaves unmet and the user's build does not already miss by as much: `{ what: "level" | "Str" | "Dex" | "Int" | "Spirit", piece, need, have, own?, slot?, gemLevel?, weaponSet? }`. `piece` is the item or gem that needs it, the changed one (`own`) or another. The attribute rules are PoB's own (requirement multipliers, ignored requirements, "satisfied by your highest attribute", Strength for melee weapons and skills).
3. Read in the calculated weapon set, in each other set where the user has a weapon, and in the set the change itself fills. Each piece and requirement is listed once, in the set where the most is missing, which is named (`weaponSet`) unless it is the calculated one; on a tie the calculated one is taken. F4's Body Armour is 9 Int short in set 1 and 39 in set 2: `you would be 39 Int short in weapon set 2 (Empyrean Shelter needs 121)`.
4. The number does not change. The row or unit gets `needs` and its sentence in `flags`: `needs level 84, you are 64`; `you would be 13 Dex short (Sniper's Mark needs 41)`. Several are joined with `; `, the biggest shortage per attribute.
5. A lone gem-level unit with `needs` is also measured at the highest level, below the guide's and not below the user's, that leaves nothing unmet, with the guide's quality and the corruption of the user's own gem: `usableNow: { level, corruptLevel?, dpsPct, ehpPct }`. It is what the player can do today, so the guide's `+1` corruption does not count. Absent when there is no such level, or when the larger of its two changes is no gain (under +0.05 %). The MCP summary carries it on the unit, rounded like the other numbers.
6. A `group:` row whose skill an item grants comes with that item: the check wears it in its own slot, and the row gets `grantedBy: { item, slot }`, which the report words as R-11-granted says (a note, not a flag). Why: without this F4's third card was a skill the user can only get with the guide's staff.

7. Spirit is one more entry of `needs`: `what: "Spirit"`, `need` = all the build would reserve, `have` = its total, only when the change leaves over a weapon set that was not. Its sentence comes last: `you would reserve 130 Spirit but have 110 (20 over)`; in a weapon set that is not the calculated one, `you would reserve 130 Spirit but have 110 in weapon set 2 (20 over)`.
   - Each set is read as if it were the one in use: a skill of every set counts in all of them (PoB2 gives it to the set in use, `GetSocketGroupWeaponSet`).
   - A buff counts once. A `group:` row can add one the player has in another group, and PoB2 adds both up (F5 with the guide's two buffs in one group: 256 of 158; with the player's own copy off, 136). The copy that counts is the guide's group the change puts in, else the one an item or passive grants, and the player's own gem of it is off. This holds for every change and for the player's own total: p_zPpEzjhrvwWd's user has Eternal Rage from an amulet that reserves nothing and as a gem of 107, so they reserve 116 of 160, not 223; without that amulet the gem is the only copy and has to be paid. Two minion or trigger gems both work and both count.
   - An item brings the Spirit of all the skills it grants and takes away that of the item it replaces, also when the change is a `group:` row that comes with it (item 6).
   - A weapon set already over before the change says nothing (2026-12-25), and the other sets still do: the game does not allow that state, so PoB2's total is not reliable there.
   - When the build lacks a quest reward that gives Spirit, its total is not known and nothing is said: a saved code can leave them out (F6 and F7, preset none). Presets `pinnacle-boss` and `mapping` add them (R-09).

8. **A skill a passive grants** (2026-12-25; `src/compare/passive-skills.ts`). PoB2's Compare ranks such a group of the guide like a gem anyone can socket. A real Amazon's first card was "Virtuous Barrier, EHP +37.5 %, adopt the guide's version": it comes from Essence of Virtue, a passive of the Gemling Legionnaire.
   - PoB2 names the passive in the group's `source`, `Tree:<node id>`. The `group:` row of such a group gets `grantedBy: { item, slot, passive }`: the passive's name, its ascendancy ("" for one of the main tree) and its node id. The two texts are where an item's name and slot are, so every reader words them the same way: `granted by the guide's Essence of Virtue (Gemling Legionnaire)`.
   - When the player has not allocated that passive, and nothing else in their build grants the skill, it cannot be had by itself, also when the player has the same ascendancy. The row gets `locked: { until: ["Essence of Virtue"] }` and stays in the JSON with PoB2's numbers, which nothing uses: it is not ranked, has no card, its requirements are not read, and it is in neither the "Not shown" list nor the MCP's `rows` and `zeroRows`. The report adds a `skill-group` unit for it (R-07 gives a granted group none), `measuredBy: "none"`, with the note of R-08-path rule 7: `it is locked until you take Essence of Virtue`. That is its line in the Checklist.
   - When the player has the passive, the row stays measured as before, with `grantedBy`.
   - So too when they have it with another option (Brew Concoction: Acidic, Explosive...), which grants another skill: the `passive-choice` unit of that passive is the difference and has the number of the change (R-08-choice). A code can also leave the option out, and then PoB2 grants the skills of all of them (one guide's Formative Years).
   - Two skills of the pinned data come from a passive and also from an item: Life Remnants (Sanguimancy, a unique body armour) and Exsanguinate (Blood Barbs, a wand base). With the item the player has the skill, and its supports are compared as in any pair.
   - The other gems of a locked group give no unit and no row (R-07), also a skill gem socketed in it (Whirling Assault in F6's Hollow Form). `support:` rows are ordinary gems of the guide's main group and stay.
   - The other way round, a skill only the player's passive grants (63 in 57 of 172 reports), was never advice: R-07 gives it no unit and the Checklist has only the passive, `ascendancy (remove): Hollow Form Technique (1739)`, not measured.
   - A fresh load proves it: PoB2 drops a saved group whose `source` names a passive the build has not allocated, so the player's code with the guide's group in it reads as it did.

   Every `source` PoB2 writes (`CalcSetup.lua` at 60e8e7c4), and what this rule does with it:

   | `source` | What grants the group | Rule |
   |---|---|---|
   | none | a gem the player socketed | a gem, as always |
   | `Item:<id>:<name>`, with a slot | a worn item | item 6 |
   | `Tree:<node id>` | an allocated passive. In the pinned tree (1_0) all of them are ascendancy passives | this item. A node that is not in the guide's own tree (an item allocates it) has no name in the facts, so its group stays as it was |
   | `Default Attack`, with a slot | the basic attack of a weapon, Parry | as always |
   | `Thorns`, `Explode` | Thorns damage, "enemies you kill explode" | as always |

   **Data (2026-12-25: 172 reports of real pairs, F4 to F7 among them; their 126 builds loaded with the pinned PoB2).** Groups by source: none 911 in 122 builds, `Default Attack` 182 in 92, `Item` 144 in 74, `Tree` 125 in 85, `Thorns` 31 in 31, `Explode` 1.
   - 129 rows in 99 reports are a passive's skill: 56 locked (29 of them with the same ascendancy) and 73 of a player who has it. 12 of the 129 are not zero.
   - The 7 locked ones that had a number: Virtuous Barrier (Essence of Virtue) EHP +37.5, +14.2, +9.8 and +6.6 %, Wild Protector EHP +11.6 %, Covenant of K'Tash (Surrender to K'Tash) DPS +15.0 %, Pyromantic Pact DPS -100 %.
   - The 5 that keep it: Summon Squire (Esteemed Mentor) DPS +15.5 and +15.6 %, Into the Breach (Waking Dream) DPS +4.1 and +4.0 %, Fire Spell on Hit (Heat of the Forge) DPS +17.2 %.
   - Fixtures: F4 has no such group. F5: both builds have Blood of the Arena, so PoB2 makes no row. F6: Hollow Focus, which the player has too, a zero row. F7: Ritual Sacrifice (As the Whispers Demand), locked, a zero row.
   - Five guides hold such a skill in a group without `source`. It cannot be attributed, so it stays a gem; its row is zero or there is none.
   - Pyromantic Pact's -100 % is not what the skill does. That player's code has no skill at all, so PoB2's main skill is the bare attack (8 DPS), and any group added becomes group 1, the main one: with a skill that deals no damage the DPS reads 0. The same row is +10.0 % once the player's code has one skill that deals damage (Spark). The other `group:` rows of that report have the same fault and stay as they were.

## R-08-jewel-place: a jewel where the player can put it
Replaces the number of PoB's "best socket", which tries every socket of the tree and allocates it for free (`CompareTab.lua`, `override.addNodes`), DPS and EHP each in its own best one.
1. A guide jewel compared in a socket the user has not allocated (R-07) is measured in one of the user's own sockets, in place of the jewel there: the best by DPS % + EHP %.
2. When that is no gain (R-11-verdict's dominant metric), or the user has no socket it fits, it is measured in the nearest unallocated one, with the whole path allocated: the fewest points, then the best sum. Path and points are PoB2's own for a click with normal points (`GetEffectiveAllocationPath`, `PassiveSpec.lua`): a path that hangs from passives of one weapon set takes those passives too, as normal ones, because a jewel socket is in every set and PoB2 drops it otherwise. F5's user is 1 passive away from socket 39047 through four set-3 passives: 5 points. When neither is a gain, the user's own socket stands.
3. DPS and EHP are read in the same socket. The row keeps its key `jewel:<guide socket>`; its name says where (`replaces Heart of the Well`, `in your empty socket`, `4 points to a new socket`) and `place: { nodeId, points, replaces? }` holds it. The unit in the Checklist carries the same `place` and points at the same row.
4. A jewel that grants sockets (Voices) is measured with the guide's jewels in them, as R-08 item 5 does for a socket the user has. Each inner jewel keeps its own row, measured alone. This replaces the `+0.0 %, outside metric` those units read before.
5. A jewel that does nothing in any socket of the tree keeps its zero row.
6. **The sweep stops early** (2026-12-25): of a jewel whose number is replaced here, Compare only has to say whether it does anything, so PoB's builder stops trying sockets once one gives a point of DPS or EHP (`comparePower`'s `placed`). A swap that equips the jewel for real (R-08-granted) is still made: the engine may fail on it. A jewel with the text of one that keeps Compare's number is tried in full. If a jewel then finds no place, its number is Compare's, so the rows are measured again with every socket.

## R-08-charm-place: a guide charm the player has no slot left for (2026-12-25)
Why: with more guide charms that count than slots (R-07, "Free charm slots"), the rest were only listed as `all your charm slots are in use`, without a number: 36 charms in 29 of 172 reports of real pairs.
1. Such a charm is measured in place of each charm of the player's that counts, one at a time: up to their limit, in every weapon set the report measures in. It gets the place with the best DPS % + EHP %, both read in that place; the first slot on a tie. The choice is the one of R-08-jewel-place (`bestPlace`).
2. The pairs R-07 made keep their row, slot and number.
3. The number is the whole swap, by the R-08 loop: what the replaced charm gave is gone, and which charms count is what PoB counts with the new one worn. A condition the preset ticks stays ticked, as in every other change.
   - So a charm that is the only source of such a condition (Onslaught from The Fall of the Axe, Frenzy Charges from Valako's Roar, Power Charges from Breath of the Mountains, Rage from Ngamahu's Chosen) is replaced only when no other place has a number (2026-12-26). Why: here the tool picks the charm that goes, and the number hides that loss (for one real player, 10.7 % of the DPS). The other place is taken also when the condition is worth nothing to the player's skill.
   - "Only source": the R-09 rules are read again with a left-over charm in that slot, once per unique charm of the player's, and the config key is gone. With another source of the same condition the charm is a place like the others. When the engine fails while it reads this, the charm goes last too.
   - As the only place, the number keeps the condition: R-10d measures a change with a condition switched off before and after it, which does not show the loss either. `place.loses` lists the config keys, and the change says `without Onslaught, which you get from yours` (table, "Not shown" list) and `Not counted: Onslaught, which you get from yours` (card), unless the condition has a row of its own that shows it is worth nothing.
4. The unit has the player's slot (`guideSlot`: the guide's own), the replaced charm as `user`, and `place: { slot, replaces, loses? }`. The name in the ranked table says it with the words jewels have: `Ruby Charm, Charm 1 (guide: Charm 3) (replaces Silver Charm)`.
5. When the engine fails on one try (R-08-recover), only that place is out, and the charm gets the best of the others. The try is in JSON `failedChanges` with `oneTry: true`, and the report does not count it as a change without a number. With every try lost the charm is one change that could not be measured.
6. Two cards of gains for one slot: R-11-path, `Same slot:`.
7. Nothing changes for a charm the guide has unticked, one past the guide's own limit, one the player wears already, or a player without charm slots.

Tests: `tests/engine/charm-places.test.ts` (expected values: the edited build XML loaded fresh), `tests/unit/charm-places.test.ts`, `tests/unit/placement.test.ts`.

**Data (preset pinnacle-boss):**

| Pair | Changes that leave something unmet | Jewels in a socket the user lacks |
|---|---|---|
| F4, level 64 against 90 | Helmet, Body Armour, Gloves, Boots (level 65 to 70), Amulet (2 Int, 32 in set 2), gem levels 14 -> 19 and 14 -> 20 (level 84 and 90); Weapon 1 (+72.7 %) needs nothing | 2: one point to a new socket |
| F5, 96 | one gem level (16 Int); already 7 Int short before any change | none |
| F6, 90 | Ring 2 (8 Str), Belt (10 Str) | none |
| F7, 90 | Weapon 1 (+286.4 %, 2 Int), 2 skill groups and 2 gem levels (17 Int: level 20 asks for 157, level 18 works) | 9 and Voices: Prism of Belief +58.1 / +0.0 in PoB's best socket is +56.2 / -0.6 in place of the user's Heart of the Well; Voices with its 3 jewels +18.4 / -0.6 |

**Not covered:** the requirement of a passive path to a new socket (the user may have no unspent points), an item that meets its own requirement only through its own attributes (PoB counts it as met), a class restriction (no item of the pinned data has one), unspent passive points (the code has no quest progress), the Spirit of a skill that a passive brings with it (`node:` rows), Life or Mana reservation.

**Tests:** `tests/engine/usable-changes.test.ts`, `tests/engine/usable-spirit.test.ts`, `tests/engine/jewel-places.test.ts`, `tests/engine/jewel-sweep.test.ts`, `tests/engine/passive-granted-skills.test.ts`, `tests/unit/usable.test.ts`, `tests/unit/jewel-places.test.ts`, `tests/unit/passive-skills.test.ts`. Expected values: the edited build XML loaded fresh.
