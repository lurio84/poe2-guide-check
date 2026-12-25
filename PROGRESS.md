# Progress

Public roadmap. Requirement status lives in `features-status.json`; rules in `SPEC.md` and `spec/`.

## Now: v1.4.0, built for game 1.0
- Pinned to Path of Building 2 v0.27.0 (fe64d19). Compares 1.0 builds only: since v1.2.0 a build whose compared passive tree is Early Access (0.x) is refused with a re-import notice; inactive 0.x levelling trees in a 1.0 guide still load. All tracked requirements pass on CI.
- Browser version: https://lurio84.github.io/poe2-guide-check/app/ (the guide can also be a game `.build` file). Desktop zip, CLI and MCP server in the releases.
- Feedback welcome through the bug issue form or GitHub Discussions.

## Next
- R-36 stays as a pin guard: Path of Building 2 v0.26.0 grants bows, quarterstaves and spears their default attacks itself (PoB2 PR #2761).
- Web backend (container image, R-21 to R-29) is parked: the browser version replaces it.
- CI time: the Windows engine suite runs as 8 shards plus a merge job (5 shards from PR #22 took ~7 min, down from ~22 before PR #20). The packaging tests (stage-runtime, package-release) run only when packaging paths change, weekly and on demand; web-image runs only on demand (PR #21). Vitest shards by file, not duration, so further cuts would need duration-balanced shards or splitting the longest files (done for quest-nodes).
- v1.4.0 (2026-12-22): fixes from a full audit of the comparison code (weapon-set passives, two-handers, choice passives, charms and jewels, disabled supports, one change per card, real rolls), a levelling-stage notice and the app countdown. What the audit left open is in "Fix when hit".
- App: a picker for the guide's stages (see "App, guide stages" below).
- Releases: for a bug that gives a wrong number or blocks use on real builds, a Path of Building 2 release we need, or several visible improvements together.

## Known limits
- See README "Limits". Effects Path of Building 2 does not model (for example some charm and aftershock effects) measure as 0 % or as a single-target DPS change; the guide's own text is the reference there.

## Fix when hit
**Audit 2026-12-22 (four read-only auditors, each finding reproduced by a script; the weapon-set, card, item-text, choice-passive, charm and jewel findings were fixed the same day, these are the ones left):**
- Silent, difference not measured (review 2026-12-22, fix this first): a whole skill group the player has disabled and the guide uses is listed as "not evaluated", without a number (F7, Archmage group disabled: really +439.5 % DPS); it is only ranked when the group also holds a disabled spare gem.
- Silent, wrong number: when the tool switches the guide's main skill, `support:` rows still come from the guide's saved skill, so a support can be ranked on its own and again inside the support-set row (F6 variant, `lua/vendor/compare-candidates.lua` + `src/compare/classify.ts`).
- Silent, wrong number: if the only skill ticked "Include in Full DPS" is not the main one, removing it reads as a gain (+96.3 % instead of -100 %), because the value after the change falls back to the main skill's CombinedDPS (`lua/bridge.lua` `sidebarPowerValue`).
- Silent, wrong advice: a user with a two-handed weapon gets the guide's focus ranked "adopt" next to it, a pair PoB only allows with Instruments of Power (`src/compare/classify.ts`).
- Silent, wrong number: replacing a bow with a one-handed weapon keeps the quiver on, because PoB's check covers only two-handers (synthetic build: EHP +0.71 %, really -6.38 %).
- Charms, number not given: when the guide has more charm slots than the player, the guide charm left over is listed as "all your charm slots are in use" without a number, though swapping it for one of the player's could be the best change (edited F4: +6.5 % EHP). Jewels already get their best socket; charms could do the same.
- Charms, low: a guide charm past the guide's own limit pairs first with a charm of the player's that does not count either, and shows 0 %, even if a counted one is left unpaired. Under preset `none`, charms unticked in the guide are listed without a number.
- Silent, difference not listed: runes tattooed on the character (`<RuneSlot>`, Runic Meridians) are never read (F6 variant: -22.4 % EHP, no unit); Master at Arms Weapon Mastery nodes assigned to another weapon set give no unit; an anoint written `{unscalable}{enchant}Allocates X` is not read as an anoint.
- Report: a card for one passive names its whole path but prints the single node's number (F4 "Casting Cascade (4 nodes)" -3.0 %, while the path is +1.4 %).
- Report: a skill granted by a guide weapon (Sigil of Power on F4 and F7) is ranked as a gem to add, without saying which item grants it.
- MCP summary: no Spirit over-budget warning, which Markdown and HTML do show; rows also lose the `loop:` flags, and `loop:` headline keys match no row.
- Report, low: the HTML item panel lists "Twice Corrupted" and "Mirrored" as mods (cards no longer do); a long `gem-set-swap:` key runs off the panel.
- Config, low: "Mark for Death" is now "Mark for Death I/II" in the pinned data, so its Armour Broken entry in `src/config/rules.ts` never matches.
- Anoints, low: the guide's "Marked for Death" anoint is hidden when an Assassin owns the ascendancy notable of the same name.
- `.build` guides, low: a choice passive whose option the file does not say gives no unit and no note; every shared attribute node is listed as "Strength -> none" (unranked); `level_interval` is ignored without a warning, so a levelling group could become the main skill (no real file seen that does this).

**Loud or cosmetic:**
- App countdown (fixed 2026-12-22, `tests/unit/browser-countdown.test.ts`): on a PC about 2x slower it now errs low (up to ~20 s), so "almost done" can stay up for a while; remembering the speed between runs would fix the warm case. Step weights come from F4-F7 only; Firefox and `.build` guides not timed.
- App, guide stages (walkthrough 2026-12-22): the app always compares the sets the guide's author left active and has no way to pick others; the CLI and MCP do (R-19). A picker in the app would fix it for guides saved on a levelling stage (F6).
- App input (same walkthrough): the same code pasted twice gives an all-zero report without saying both builds are identical; a random sentence is answered with "The guide's code looks cut short"; internal ids still show in ranked names and flags ("support set in HollowFocusPlayer", `gem-set-swap:`); the Checklist of F6 is 151 lines long.
- Report (visual review 2026-12-22): "(disabled)" drops to its own line in narrow cards, apart from its gem; when the guide has a support disabled that you use, the top and ranked lists say "No nonzero differences" and only the Checklist explains it; the F6 card "Skill group: Wolf Pounce" shows a raw `gem-set-swap:` id; two "Weapon 1" items of the F5 sample show the placeholder instead of art.
- Report copy (v1.3.0 visual review + walkthrough, 2026-12-21, both hit it): the attention box's "all of these" names nothing; the Spirit table calls the 160 budget "Total".
- Report layout (same reviews): the first DPS a reader sees is the main-skill line under saved settings (102,302), not the ranking figure; "Config: each build's own active set" sits above "Rows measured under: realistic"; several one-line notes with wide gaps; at 390 px profile names wrap to 2-3 lines; the app page has no sample-report link; README says ~1 GB browser memory, the app ~1.5 GB.
- R-17p: minion profiles are tested only on the bridge value, with an in-test edit of F4 and literal outputs (no 1.0 fixture has a minion main skill).
- R-17o (review 2026-12-21): realistic-config signals are read before the guide's main skill and stat set are aligned, so a switched skill's signals reflect PoB's default stat set (no number moved on F6).
- Main-gem copies (`copyTempGem` in lua/mutate.lua) drop the gem's stat set, so a copy that replaces a main-skill gem falls back to stat set 1 (no fixture hits it).
- R-04a-patch (review 2026-12-20): only wasm parity (F4 `jewel:60028`) proves the #2991 load patch runs in the calc path; `npm test` checks the patch text and `stats`, so a broken preload key would pass locally and fail only in the wasm-parity CI job.
- Test report cache (2026-12-20): `tests/engine/_reports.ts` keys cached reports by src, lua and `pins.json`, not by the runtime's real PoB2 commit, so running the suite against a different runtime (`POE2GC_RUNTIME`) reads stale reports; set `TEMP` to a fresh folder for such runs.
- R-09q (review 2026-12-20): a difference in a choice quest node (tattoos, Venom Draught, Goddess of Justice…) is listed with both options but not measured, so it is not ranked (before PoB2 v0.27.0 it was a measured config row); crash-only: a passive spec with no `nodes`, a fixed quest node PoB cannot path to, or a non-boolean `questNodes` assert in `lua/mutate.lua`.
- R-09q (2026-12-20): without a preset, a fixed quest node saved only in the guide gives an "adopt" Compare row with no unit behind it (right number, no profile gives the user the node).
- R-32 (review 2026-12-20): a hint naming two variant groups of one unique (e.g. `Atziri's Splendour (Helmet) (Armour)`) is dropped with "no variant ... matches" instead of saying only one group can be set.
- R-11-dps-side (2026-12-20): the "Path of Building does not model this minion's damage" note fires whenever a minion skill has no minion actor, so an unselected Spectre would get it too, where the cause is the missing selection.
- R-33e (review 2026-12-17): Lua allows set 3 only when `GetWeaponSetCount()` is 3 while TS also counts allocMode-3 nodes, so such a build hits a Lua assert instead of the refusal message; a mixed pair (one main in set 3) runs the guide-side measurement before refusing, so a throw there replaces the message; a guide-empty Set 3 slot on the single-item path is `other` (not measured) while the slotset path measures it.
- R-09m (maintainer ruling 2026-12-14): only Raise Shield is excluded among block skills; Parry, Resonating Shield, Runic Reprieve and Redirection still count as ailment sources (unverified whether they hit on their own).
- R-33c (review 2026-12-14): a hand-edited XML that lists the Manifold Master node inside a `<WeaponSet>` override of a non-active set reads `weaponSetCount` 2 (PoB never saves ascendancy nodes there).
- R-35: a saved mastery effect removed in the new tree, or a legacy URL-only Spec, is not warned.
- MCP summary: a build with hundreds of unallocated passives exceeds the summary budget and throws (loud).
- Report (visual review 2026-12-15): in a detail panel whose EHP value is text ("EHP not measured"), at 900 px the EHP label sits ~10 px lower than the DPS label (bars still aligned).
- Report (visual review 2026-12-13): at 900 px some readable flag chips still take 4 lines ("Kalandra's Touch -> ...", "loop: item (Helmet/Amulet)..."); a long camelCase token breaks mid-word ("flameWallAdde/dDamage"); long support-set names touch the Type column; a truncated raw-code chip gives no hint other than its tooltip.
- R-32e: `fromBuildFile` called directly over RPC without the TS host (not a user path) would still use Path of Building's newest tree.
- R-32b (review 2026-12-12, not wired yet): the HTML "Partial guide" attention check matches on warning text, so a warning that happened to contain those words would misfire.
- Report (visual review 2026-12-11, F6 sample): a raw flag chip like `gem-set-swap:10:SupportMelee...` wraps to 5-8 lines at 900-1280 px.
- R-31 probe (2026-12-11): the MCP summary sorts by signed max(dpsPct, ehpPct) (`src/mcp/summary.ts`), while R-11a says the report is "sorted like the MCP summary" (report sorts by absolute size): spec/implementation mismatch, no wrong number.
- R-30 (review 2026-12-11, hand-edited XML only, PoB never writes these): `activeItemSet="01"` is matched as a string, so a set-3 ItemSet with id 1 is not refused; with no `activeItemSet`, the first ItemSet is taken as active (PoB takes id 1), so set 3 there is refused falsely.
- Parser (2026-12-10 linear masking): a hand-edited `</Notes >` (space before `>`, valid XML that PoB loads) masks to the end, so the build fails with "no <Items> element"; and a comment that spans `</Notes>` inside Notes can flip the active weapon set (contrived; PoB strips comments first). Neither occurs in PoB-saved builds (review 2026-12-10).
- R-28: `peakRssMiB` is always null (the engine host records no peak); `treeVersion` is null on every failed job.
- R-27: a failed pobb.in fetch never refunds, also when pobb.in itself is down (by design against fetch abuse; revisit if users complain).
- R-17m: `mutate` mainSocketGroup asserts on an invalid group or skill index (direct RPC only); two same-name skills in one group fall back to the old tie-break only when no index is passed.
- R-17l set1/set2 restore is untested: no fixture group rewrites the flags on a switch (80 switches probed 2026-12-10; PoB narrows them at load).
- R-09l: skillStatSet asserts on out-of-range group/index/skillId/statSet (throws, no silent result).
- R-09k: skillStage without skillId skips the gem guard and doesn't restore skillStageCountCalcs (direct RPC only).
- R-09k: the guide's aligned main skill is found only as the first active gem of a group, so a staged skill that is the second active gem, or a second group with the same skill, gives no stage row or the wrong one; stages are read under the saved config, so a config-gated stage maximum would use the saved value; with dpsStat "none" there is no stage row (review 2026-12-09).
- R-17n/R-17p: JSON/MCP `profiles.*.CombinedDPS` holds the `dpsStat` value (TotalDPS, FullDPS, AverageDamage...; field names kept by the spec), while `mainSkill.*.CombinedDPS` keeps PoB's CombinedDPS; read `dpsStat` to know which.
- R-09h: `maxima.Life` / `MaximumValour` are optional in the TS type, so a missing Life would fall back to "enabled" (the bridge always sends both).
- R-09i: `InflictExposure` is read with condition tags; the exposure supports gated on Shock/Ignite/cold crit are false only because the realistic baseline resets config (if that ever changes, they would claim 100 % on all three elements). The engine test pins only zero exposure chances (no positive read covered).
- R-09f review rows: an unused swap-set Wylund's Stake gives no Armour Broken row when `CanArmourBreak` is false (the flag comes from the main set); the unused-swap text replaces the "unlisted source" text on Critical Weakness (Armour Broken now appends it, R-09g). Status is right (review).
- R-09f: a group usable in both weapon sets reports the active set, so a swap-set unique used only by such groups is review (maintainer 2026-12-09: keep it conservative).
- R-19: a multi-set guide on its item set 1 ("Act1") vs a user crashed in `loopMeasure` (`bridge.lua:584` slotset guideTexts length mismatch); seen on the 0.5 multiset fixture and the F1 user, both deleted in PR #19, so unverified on 1.0 builds.
- R-19: `assertSupportedTreeVersions` checks every guide Spec, so a guide whose leveling tree uses an unshipped version is refused even when another Spec is selected.
- R-17k: `lua/mutate.lua` `mutators.weaponSet` undo restores only `useSecondWeaponSet`, not the socket groups' set1/set2 flags PoB narrows on the flip (F2 guide 6 groups, F3 user 2); no number changes on the fixtures (reviewer, 2026-12-08).
- R-10c: no end-to-end CLI test runs without `--preset` (only `parseCliArgs` is unit-tested; reviewer 2026-12-08).
- R-09d dual wield reads main hand only; R-08 loop: Kalandra empty ring -> JSON null, jewelset/anoint throws loud, anoint assumes set 1; R-09 evaluator: quest values unvalidated, NaN maxima, tiny-ES condition, nameless skill dropped; R-09c2 LIFO error hides the first; R-17 cross-row contamination untested, group row vs loop unit may differ slightly; R-11f counts isFreeAllocate nodes; Comet report: Ring rows ranked while flagged ambiguous-replacement, `conditionMoving` config row has an empty label; `summarize()` complexity 17/15; R-08-swap slotset throws on a non-table `guideTexts`, an invalid slot name, or a non-string/non-false entry.
- R-11-html nits: "+53.7 %," keeps the Markdown comma; Comet top-3 "You: (none)" gem card is an empty socket.
- Gate: a hand-made 2-parent merge commit with a matching subject passes the push check (accepted risk: only the maintainer can push to main).
