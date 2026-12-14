# Progress

Public roadmap. Requirement status lives in `features-status.json`; rules in `SPEC.md` and `spec/`.

## Now: public beta (v0.1.0-beta.9)
- Built against Path of Building 2 for the Early Access game (0.5, tree versions 0_1 to 0_5). All tracked requirements pass on CI.
- Browser version: https://lurio84.github.io/poe2-guide-check/app/ (desktop browsers; the engine runs client-side as WebAssembly). Desktop zip, CLI and MCP server in the releases.
- Feedback welcome through the bug issue form or GitHub Discussions.

## Next
- Game 1.0 support, in progress. The pin is now Path of Building 2 release v0.26.0 (commit 3d6df1a, 2026-12-14), after dev commit 868135a (PR #13, 2026-12-13), the first commit with 1.0 gem and skill data; goldens re-read in the GUI at each. Tree 1_0 stays refused (R-34 hold) until: Master at Arms "Manifold Master" builds are recognised as three-set builds from Path of Building's own weapon-set count and refused (R-33b), and a real 1.0 guide/character pair with its own golden is added. Then the hold is lifted and v1.0.0 follows. No app publish or release before that: until then main runs 0.5 builds on 1.0 data. Full three-weapon-set comparison comes after.
- New with the 1.0 pin: R-35 warns when Path of Building leaves saved passives unallocated (old 0.5 builds lose some notables on load). R-36 was our temporary fix for a PoB2 868135a bug that dropped the default attack of bows, quarterstaves and spears; PoB2 v0.26.0 includes the upstream fix (PR #2761), so the fix was removed and R-36 now only checks that Path of Building grants those attacks.
- `.build` guides (Maxroll, most Mobalytics guides): R-32c on main (CLI and MCP detect a game `.build` file as the guide and report it as a partial guide; refused until tree 1_0 is accepted). R-32e on main: an item the file names but Path of Building cannot rebuild (for example a 1.0 unique not yet in its data) is skipped and its slot is not measured. Next: the upload in the browser version (R-32d).
- 1.0 gem renames (Rapid Attacks III → Frantic Rapid Attacks, Projectile Acceleration III → Ballistics, Armour Break I → Armour Break; Cold Penetration removed): an alias requirement after the pin PR.
- R-31 and R-11-walk2 are live in the browser version; the desktop zip and MCP get them with the next release.
- Comparing a 0.5 build with a 1.0 build stays refused by the tree-version guard (R-06).
- Web backend (container image, R-21 to R-29) is parked: the browser version replaces it.
- Releases: for a bug that gives a wrong number or blocks use on real builds, game 1.0 support, or several visible improvements together.

## Known limits
- See README "Limits". Effects Path of Building 2 does not model (for example some charm and aftershock effects) measure as 0 % or as a single-target DPS change; the guide's own text is the reference there.

## Fix when hit
**Loud or cosmetic:**
- R-35: a saved mastery effect removed in the new tree, or a legacy URL-only Spec, is not warned.
- MCP summary: a build with hundreds of unallocated passives exceeds the summary budget and throws (loud).
- Browser engine at 868135a: wasm peak memory 1252 MiB vs 996 MiB at 601768b on F3 (parity run 2026-12-13); check before the next app publish.
- Report (visual review 2026-12-13): at 900 px some readable flag chips still take 4 lines ("Kalandra's Touch -> ...", "loop: item (Helmet/Amulet)..."); a long camelCase token breaks mid-word ("flameWallAdde/dDamage"); long support-set names touch the Type column; a truncated raw-code chip gives no hint other than its tooltip.
- R-32e: `fromBuildFile` called directly over RPC without the TS host (not a user path) would still use Path of Building's newest tree.
- R-33b (review 2026-12-13): a guide with a third weapon set is refused only after the guide-side work (config signals, profile, EHP per set) has run, because the check waits for both builds' facts; an error there would show instead of the refusal message. The refusal is a plain `Error`, so the browser app shows a generic failure, not a typed card like R-30's `weapon_set_3` (CLI: message, exit 1, no report).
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
