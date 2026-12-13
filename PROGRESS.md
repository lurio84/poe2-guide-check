# Progress

Public roadmap. Requirement status lives in `features-status.json`; rules in `SPEC.md` and `spec/`.

## Now: public beta (v0.1.0-beta.9)
- Built against Path of Building 2 for the Early Access game (0.5, tree versions 0_1 to 0_5). All tracked requirements pass on CI.
- Browser version: https://lurio84.github.io/poe2-guide-check/app/ (desktop browsers; the engine runs client-side as WebAssembly). Desktop zip, CLI and MCP server in the releases.
- Feedback welcome through the bug issue form or GitHub Discussions.

## Next
- R-31 (live in the browser version since 2026-12-11; desktop zip and MCP get it with the next release): plain one-line summary, visible sort rule, flag legend, "EHP not measured" on swapped-weapon rows, Spirit over-budget explained (Path of Building counts over-reserved Spirit buffs as active).
- R-11-walk2 (live in the browser version since 2026-12-12): `illegal` flag explained, a line when flagged or mixed rows are listed only in Ranked differences, help and bug links, config labels from Path of Building, plainer Spirit and profile wording. Also: no "In short" DPS ratio when guide and user use different stat sets of the main skill (R-31 rule 8), config cards name each side.
- R-32, guides that ship only a `.build` file (Maxroll, most Mobalytics guides): R-32a on main (the file becomes a Path of Building build engine-side, checked by a round trip through Path of Building's own exporter; 9 real game files rebuild with no dropped node; a few passives only a jewel connects are dropped and listed instead of refusing the file; not wired yet). R-32b on main: partial-guide report rows (a `.build` guide keeps tree, ascendancy, skill-group, support, item DPS and stage rows; gem levels, item EHP, unique-by-name items, jewels, anoints, quest rewards, supports on granted skills (game files carry no default-attack or ascendancy-skill entries) and every guide total are listed as not measured; weapon rows flagged as understated). Next: input wiring (R-32c) once 1.0 support lands, since current guides are 1.0. Checked 2026-12-12 against Path of Building 2's development branch: all 5 files of a real 1.0 guide rebuild on the 1.0 tree with no dropped node.
- Game 1.0 support, once Path of Building 2 ships 1.0 gem data in a release (v0.25.0, still the latest on 2026-12-13, has the 1.0 tree and mods, no bulk gem data; its development branch is still landing 1.0 fixes, and recomputes 0.5 builds with 1.0 numbers, so goldens move at the bump). Three weapon sets (Master at Arms "Manifold Master"): R-33 (diff layer: set permutations, `set3` groups, " Set 3" slots, tree points over three sets) and R-33b (builds with a third set are refused right after facts are read; compare rows and item/anoint units on " Set 3" slots are not measured) are on main. Left for after the pin bump: facts, mutate and EHP per set on the Lua side, the swap-set plan and EHP marks over three sets (probe first on two real Master at Arms saves), report labels, then lifting the refusal and R-30's set-3 refusal. Then goldens re-read in the Path of Building 2 GUI, gem/support rename aliases, quest-reward options (Interludes removed), v1.0.0.
- After 1.0: a third real guide/character pair of another archetype for the fixtures.
- Comparing a 0.5 build with a 1.0 build stays refused by the tree-version guard (R-06).
- Web backend (container image, R-21 to R-29) is parked: the browser version replaces it.
- Releases: for a bug that gives a wrong number or blocks use on real builds, game 1.0 support, or several visible improvements together.

## Known limits
- See README "Limits". Effects Path of Building 2 does not model (for example some charm and aftershock effects) measure as 0 % or as a single-target DPS change; the guide's own text is the reference there.

## Fix when hit
**Loud or cosmetic:**
- R-33b (review 2026-12-13): a guide with a third weapon set is refused only after the guide-side work (config signals, profile, EHP per set) has run, because the check waits for both builds' facts; an error there would show instead of the refusal message. The refusal is a plain `Error`, so the browser app shows a generic failure, not a typed card like R-30's `weapon_set_3` (CLI: message, exit 1, no report).
- R-31 (2026-12-11): the Unranked rows table still shows EHP -3.8 % / +0.8 % for the F1 `slot:Weapon` rows whose ranked swap unit says "EHP not measured (weapon set 2)"; the parked web demo (`src/web/demo.html`) still says "Fight to score".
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
