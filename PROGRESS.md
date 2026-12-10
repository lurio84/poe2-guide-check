# Progress

Public roadmap. Requirement status lives in `features-status.json`; rules in `SPEC.md` and `spec/`.

## Now: public beta (v0.1.0-beta.7)
- Built against Path of Building 2 for the Early Access game (0.5, tree versions 0_1 to 0_5). All tracked requirements pass on CI.
- Feedback welcome through the bug issue form (both share codes, the preset, the client and the OS) or GitHub Discussions.

## Next
- v0.1.0-beta.7 shipped R-25 (pobb.in links as input) and R-26 (double-click guided mode). On main since then: the launcher says "extract the zip first" when run from inside the zip, poe.ninja wording, Windows in the package descriptions.
- Web backend on main (not in the release packages): R-21 to R-29 pass. The container image `ghcr.io/lurio84/poe2gc-web` is built, tested against the CLI and pushed by the `web-image` workflow; a test deploy (not public) renders the F1 pair in about 42 s.
- Hardening from a security review: build-code parsing is linear time with a 2 MiB decoded cap, the web engine has a memory cap under the container limit, and the release tool is pinned (on main). Workflow token and gate hardening is in PR #10. Further hardening items are queued.
- Next for the web: own domain, Cloudflare tunnel, production Turnstile keys; the check page is served by the backend itself. Production needs NODE_ENV=production and TURNSTILE_SECRET/SITEKEY/HOSTNAMES (the server refuses to start without them).
- On main since beta.7 and not yet in a release: the parser hardening above (worth a tag together with other visible changes).
- Releases from here: for a bug that gives a wrong number or blocks use on real builds, game 1.0 support, or several visible improvements together.
- Dependabot (github-actions) is a notifier only: re-pin in a `protected/*` PR and close its PRs.

## Next: game 1.0 support
- Waits for Path of Building 2's 1.0 data (new passive tree version, reworked gems and supports).
- Then: pin bump, goldens re-read in the Path of Building 2 GUI, gem/support rename aliases, quest-reward config options updated (Interludes removed in 1.0), v1.0.0.
- A third real guide/character pair of another archetype for the fixtures (after 1.0, so it is 1.0-valid).
- Pin bump only once, with PoB2's 1.0 data (master's small fixes since the pin wait for it).
- Comparing a 0.5 build with a 1.0 build is refused by the tree-version guard (R-06); this stays.

## Known limits
- See README "Limits". Effects Path of Building 2 does not model (for example some charm and aftershock effects) measure as 0 % or as a single-target DPS change; the guide's own text is the reference there.

## Fix when hit
**Loud or cosmetic:**
- Parser (2026-12-10 linear masking): a hand-edited `</Notes >` (space before `>`, valid XML that PoB loads) masks to the end, so the build fails with "no <Items> element"; and a comment that spans `</Notes>` inside Notes can flip the active weapon set (contrived; PoB strips comments first). Neither occurs in PoB-saved builds (review 2026-12-10).
- R-28: `peakRssMiB` is always null (the engine host records no peak); `treeVersion` is null on every failed job.
- R-27: a failed pobb.in fetch never refunds, also when pobb.in itself is down (by design against fetch abuse; revisit if users complain).
- R-17m: `mutate` mainSocketGroup asserts on an invalid group or skill index (direct RPC only); two same-name skills in one group fall back to the old tie-break only when no index is passed.
- R-17l set1/set2 restore is untested: no fixture group rewrites the flags on a switch (80 switches probed 2026-12-10; PoB narrows them at load).
- A passive tree Spec with no `treeVersion` attribute counts as supported, so the 1.0 refusal does not apply to it.
- R-09l: skillStatSet asserts on out-of-range group/index/skillId/statSet (throws, no silent result).
- R-09k: skillStage without skillId skips the gem guard and doesn't restore skillStageCountCalcs (direct RPC only).
- R-09k: the guide's aligned main skill is found only as the first active gem of a group, so a staged skill that is the second active gem, or a second group with the same skill, gives no stage row or the wrong one; stages are read under the saved config, so a config-gated stage maximum would use the saved value; with dpsStat "none" there is no stage row (review 2026-12-09).
- R-09h: the ES review row rounds the share, so 24.5-24.9 % reads "25 % (under 25 %)"; `maxima.Life` / `MaximumValour` are optional in the TS type, so a missing Life would fall back to "enabled" (the bridge always sends both).
- R-09i: `InflictExposure` is read with condition tags; the exposure supports gated on Shock/Ignite/cold crit are false only because the realistic baseline resets config (if that ever changes, they would claim 100 % on all three elements). The engine test pins only zero exposure chances (no positive read covered). A skill without the exposure chance fields gives an "uptime NaN %" review row.
- R-09f review rows: an unused swap-set Wylund's Stake gives no Armour Broken row when `CanArmourBreak` is false (the flag comes from the main set); the unused-swap text replaces the "unlisted source" text on Critical Weakness (Armour Broken now appends it, R-09g). Status is right (review).
- R-09f: a group usable in both weapon sets reports the active set, so a swap-set unique used only by such groups is review (maintainer 2026-12-09: keep it conservative).
- R-19: the multiset unit guide on item set 1 ("Act1") vs the F1 user crashes in `loopMeasure` (`bridge.lua:584` slotset guideTexts length mismatch); the same XML rewritten by hand fails the same way, so it predates R-19.
- R-19: `assertSupportedTreeVersions` checks every guide Spec, so a guide whose leveling tree uses an unshipped version is refused even when another Spec is selected.
- R-17k: `lua/mutate.lua` `mutators.weaponSet` undo restores only `useSecondWeaponSet`, not the socket groups' set1/set2 flags PoB narrows on the flip (F2 guide 6 groups, F3 user 2); no number changes on the fixtures (reviewer, 2026-12-08).
- R-10c: no end-to-end CLI test runs without `--preset` (only `parseCliArgs` is unit-tested; reviewer 2026-12-08).
- MCP `compare_builds` now calls `renderHtml` (src/mcp/server.ts:130): an exception there fails the whole tool (md/json included); no throwing input found (closing review 2026-12-08). If it ever fires, catch it and return the summary without htmlPath.
- R-09d dual wield reads main hand only; R-08 loop: Kalandra empty ring -> JSON null, jewelset/anoint throws loud, anoint assumes set 1; R-09 evaluator: quest values unvalidated, NaN maxima, tiny-ES condition, nameless skill dropped; R-09c2 LIFO error hides the first; R-17 cross-row contamination untested, group row vs loop unit may differ slightly; R-11f counts isFreeAllocate nodes; Comet report: Ring rows ranked while flagged ambiguous-replacement, `conditionMoving` config row has an empty label; `summarize()` complexity 17/15; R-08-swap slotset throws on a non-table `guideTexts`, an invalid slot name, or a non-string/non-false entry.
- R-11-html nits: "+53.7 %," keeps the Markdown comma; Comet top-3 "You: (none)" gem card is an empty socket.
- Gate: a hand-made 2-parent merge commit with a matching subject passes the push check (accepted risk: only the maintainer can push to main).
