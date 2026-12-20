# Progress

Public roadmap. Requirement status lives in `features-status.json`; rules in `SPEC.md` and `spec/`.

## Now: v1.0.3, built for game 1.0
- Pinned to Path of Building 2 v0.26.0 (3d6df1a). Builds on the 1.0 passive tree are accepted; a 0.5 build compared with a 1.0 build runs with a "Passive tree version differs" warning. All tracked requirements pass on CI.
- Browser version: https://lurio84.github.io/poe2-guide-check/app/ (the guide can also be a game `.build` file). Desktop zip, CLI and MCP server in the releases.
- Feedback welcome through the bug issue form or GitHub Discussions.

## Next
- Path of Building 2 v0.27.0 (released 2026-12-20): pin PR #17 is green on every check and waits on the maintainer's merge and GUI check of the moved goldens. It counts quest rewards as 1.0 passive tree nodes (spec R-09q); on 0.5 trees quests are no longer counted and reports say so. Until it merges, numbers follow v0.26.0 and no release is cut.
- After the pin merges, before a tag: README Limits gets the quest change (1.0 tree nodes, not counted on 0.5 trees; the poe.ninja line) and a charge note (Eviscerate and similar skills: Path of Building assumes maximum Frenzy charges on every use when the build ticks charge use); check app/landing text and the F6 sample's tree version; visual review of the new warning banner; first-visitor walkthrough on a 1.0 pair; review and a test for the headless LoadItems drain; F5 into the wasm parity fixtures; R-09q into SPEC's Gates list.
- Dropping 0.5 tree support is under consideration (fixtures F1-F3 are 0.5 trees and would need 1.0 replacements).
- R-36 stays as a pin guard: Path of Building 2 v0.26.0 grants bows, quarterstaves and spears their default attacks itself (PoB2 PR #2761).
- Web backend (container image, R-21 to R-29) is parked: the browser version replaces it.
- Releases: for a bug that gives a wrong number or blocks use on real builds, a Path of Building 2 release we need, or several visible improvements together.

## Known limits
- See README "Limits". Effects Path of Building 2 does not model (for example some charm and aftershock effects) measure as 0 % or as a single-target DPS change; the guide's own text is the reference there.

## Fix when hit
**Loud or cosmetic:**
- Test report cache (2026-12-20): `tests/engine/_reports.ts` keys cached reports by src, lua and `pins.json`, not by the runtime's real PoB2 commit, so running the suite against a different runtime (`POE2GC_RUNTIME`) reads stale reports; set `TEMP` to a fresh folder for such runs.
- R-09q (review 2026-12-20): a difference in a choice quest node (tattoos, Venom Draught, Goddess of Justice…) is a tree unit with no measurement, so it is not ranked (before PoB2 v0.27.0 it was a measured config row); crash-only: a passive spec with no `nodes`, a fixed quest node PoB cannot path to, or a non-boolean `questNodes` assert in `lua/mutate.lua`.
- Time-Lost jewel rows (PoB2 bug, also at 3d6df1a; probe 2026-12-20): `Modules/CalcSetup.lua:221-224` refreshes the radius-jewel cache but keeps the stale `nil` local, so the first Normal/Notable node visited in the radius gets none of the jewel's mods; which node is first follows `pairs()` order, so native and browser differ (F4 `jewel:60028` Oblivion Wound DPS 556.6 native vs 398.8 wasm) and both under-count. Upstream fix: re-read `cache` after `refreshJewelStatCache(env)`. Wasm parity covers only F1-F3.
- R-09q (2026-12-20): without a preset, a fixed quest node saved only in the guide gives an "adopt" Compare row with no unit behind it (right number, no profile gives the user the node); a guide on a 0.5 tree vs a user on a 1.0 tree (or the reverse) has no test: the 1.0 side gets the fixed quest nodes under realistic, the 0.5 side does not (maintainer: keep, warning shown).
- R-32 (review 2026-12-20): a hint naming two variant groups of one unique (e.g. `Atziri's Splendour (Helmet) (Armour)`) is dropped with "no variant ... matches" instead of saying only one group can be set.
- R-11-dps-side (2026-12-20): the "Path of Building does not model this minion's damage" note fires whenever a minion skill has no minion actor, so an unselected Spectre would get it too, where the cause is the missing selection.
- R-33e (review 2026-12-17): Lua allows set 3 only when `GetWeaponSetCount()` is 3 while TS also counts allocMode-3 nodes, so such a build hits a Lua assert instead of the refusal message; a mixed pair (one main in set 3) runs the guide-side measurement before refusing, so a throw there replaces the message; a guide-empty Set 3 slot on the single-item path is `other` (not measured) while the slotset path measures it.
- R-09m (maintainer ruling 2026-12-14): only Raise Shield is excluded among block skills; Parry, Resonating Shield, Runic Reprieve and Redirection still count as ailment sources (unverified whether they hit on their own).
- R-33c (review 2026-12-14): a hand-edited XML that lists the Manifold Master node inside a `<WeaponSet>` override of a non-active set reads `weaponSetCount` 2 (PoB never saves ascendancy nodes there).
- Browser engine at 3d6df1a: wasm peak 1380 MiB on F1/F2 (996 MiB at 601768b); still under the worker's 1.5 GiB recycle limit.
- R-35: a saved mastery effect removed in the new tree, or a legacy URL-only Spec, is not warned.
- MCP summary: a build with hundreds of unallocated passives exceeds the summary budget and throws (loud).
- Report (visual review 2026-12-15): in a detail panel whose EHP value is text ("EHP not measured"), at 900 px the EHP label sits ~10 px lower than the DPS label (bars still aligned).
- Report (visual review 2026-12-13): at 900 px some readable flag chips still take 4 lines ("Kalandra's Touch -> ...", "loop: item (Helmet/Amulet)..."); a long camelCase token breaks mid-word ("flameWallAdde/dDamage"); long support-set names touch the Type column; a truncated raw-code chip gives no hint other than its tooltip.
- R-32e: `fromBuildFile` called directly over RPC without the TS host (not a user path) would still use Path of Building's newest tree.
- R-32b (review 2026-12-12, not wired yet): the HTML "Partial guide" attention check matches on warning text, so a warning that happened to contain those words would misfire.
- Report (visual review 2026-12-11, F6 sample): a raw flag chip like `gem-set-swap:10:SupportMelee...` wraps to 5-8 lines at 900-1280 px.
- R-31 probe (2026-12-11): the MCP summary sorts by signed max(dpsPct, ehpPct) (`src/mcp/summary.ts`), while R-11a says the report is "sorted like the MCP summary" (report sorts by absolute size): spec/implementation mismatch, no wrong number. F1 user Spirit reads 344 reserved where the user's own PoB export says 347 (3-point gap unexplained; config ruled out).
- R-30 (review 2026-12-11, hand-edited XML only, PoB never writes these): `activeItemSet="01"` is matched as a string, so a set-3 ItemSet with id 1 is not refused; with no `activeItemSet`, the first ItemSet is taken as active (PoB takes id 1), so set 3 there is refused falsely.
- Parser (2026-12-10 linear masking): a hand-edited `</Notes >` (space before `>`, valid XML that PoB loads) masks to the end, so the build fails with "no <Items> element"; and a comment that spans `</Notes>` inside Notes can flip the active weapon set (contrived; PoB strips comments first). Neither occurs in PoB-saved builds (review 2026-12-10).
- R-28: `peakRssMiB` is always null (the engine host records no peak); `treeVersion` is null on every failed job.
- R-27: a failed pobb.in fetch never refunds, also when pobb.in itself is down (by design against fetch abuse; revisit if users complain).
- R-17m: `mutate` mainSocketGroup asserts on an invalid group or skill index (direct RPC only); two same-name skills in one group fall back to the old tie-break only when no index is passed.
- R-17l set1/set2 restore is untested: no fixture group rewrites the flags on a switch (80 switches probed 2026-12-10; PoB narrows them at load).
- A passive tree Spec with no `treeVersion` attribute counts as supported, so the 1.0 refusal does not apply to it.
- R-09l: skillStatSet asserts on out-of-range group/index/skillId/statSet (throws, no silent result).
- R-09k: skillStage without skillId skips the gem guard and doesn't restore skillStageCountCalcs (direct RPC only).
- R-09k: the guide's aligned main skill is found only as the first active gem of a group, so a staged skill that is the second active gem, or a second group with the same skill, gives no stage row or the wrong one; stages are read under the saved config, so a config-gated stage maximum would use the saved value; with dpsStat "none" there is no stage row (review 2026-12-09).
- R-17n (review 2026-12-16): JSON/MCP `profiles.*.CombinedDPS` holds the AverageDamage value when `dpsStat` is AverageDamage (field names kept by the spec), while `mainSkill.*.CombinedDPS` keeps PoB's CombinedDPS; they differ with impale or cull.
- R-09h: `maxima.Life` / `MaximumValour` are optional in the TS type, so a missing Life would fall back to "enabled" (the bridge always sends both).
- R-09i: `InflictExposure` is read with condition tags; the exposure supports gated on Shock/Ignite/cold crit are false only because the realistic baseline resets config (if that ever changes, they would claim 100 % on all three elements). The engine test pins only zero exposure chances (no positive read covered).
- R-09f review rows: an unused swap-set Wylund's Stake gives no Armour Broken row when `CanArmourBreak` is false (the flag comes from the main set); the unused-swap text replaces the "unlisted source" text on Critical Weakness (Armour Broken now appends it, R-09g). Status is right (review).
- R-09f: a group usable in both weapon sets reports the active set, so a swap-set unique used only by such groups is review (maintainer 2026-12-09: keep it conservative).
- R-19: the multiset unit guide on item set 1 ("Act1") vs the F1 user crashes in `loopMeasure` (`bridge.lua:584` slotset guideTexts length mismatch); the same XML rewritten by hand fails the same way, so it predates R-19.
- R-19: `assertSupportedTreeVersions` checks every guide Spec, so a guide whose leveling tree uses an unshipped version is refused even when another Spec is selected.
- R-17k: `lua/mutate.lua` `mutators.weaponSet` undo restores only `useSecondWeaponSet`, not the socket groups' set1/set2 flags PoB narrows on the flip (F2 guide 6 groups, F3 user 2); no number changes on the fixtures (reviewer, 2026-12-08).
- R-10c: no end-to-end CLI test runs without `--preset` (only `parseCliArgs` is unit-tested; reviewer 2026-12-08).
- R-09d dual wield reads main hand only; R-08 loop: Kalandra empty ring -> JSON null, jewelset/anoint throws loud, anoint assumes set 1; R-09 evaluator: quest values unvalidated, NaN maxima, tiny-ES condition, nameless skill dropped; R-09c2 LIFO error hides the first; R-17 cross-row contamination untested, group row vs loop unit may differ slightly; R-11f counts isFreeAllocate nodes; Comet report: Ring rows ranked while flagged ambiguous-replacement, `conditionMoving` config row has an empty label; `summarize()` complexity 17/15; R-08-swap slotset throws on a non-table `guideTexts`, an invalid slot name, or a non-string/non-false entry.
- R-11-html nits: "+53.7 %," keeps the Markdown comma; Comet top-3 "You: (none)" gem card is an empty socket.
- Gate: a hand-made 2-parent merge commit with a matching subject passes the push check (accepted risk: only the maintainer can push to main).
