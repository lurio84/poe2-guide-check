# SPEC — poe2-guide-check (v0.7, 2026-11-30)

The tool compares a PoE2 character with a build guide, given as two Path of Building 2 codes plus the guide's text, and tells the player what to change and why. It runs PoB2's own Compare power report headless, marks which differences Compare does not measure, traces every config option to whoever set it, and hands that JSON over MCP to an LLM that explains it against the guide text. Re-planned on 2026-11-30 after Step −1 (see Success / kill). This file is the contract, as an index: the full text of each requirement is in `spec/R-xx.md` (layout: `spec/README.md`).

Status per ID: **hard** = fixed, implement as written · **open** = settled at the milestone named; until then it has a `features.json` entry plus a `test.todo`.

## Requirements

| ID    | Milestone | Status | Requirement (goal; full text and "Verified by" in the linked file) |
| ----- | --------- | ------ | ------------------------------------------------------------------ |
| R-01  | H0 | hard | Accept two PoB2 share codes as text, decode them in Node, reject invalid input clearly. [spec/R-01.md](spec/R-01.md) |
| R-02  | H0 | hard | Parse `<Build>`, `<Spec>`, `<SkillSet>`, `<ItemSet>`, `<ConfigSet>`; set selection input defaulting to the active sets. [spec/R-02.md](spec/R-02.md) |
| R-04a | H0 | hard | Engine host: `luajit.exe` dynamic build on PoB2's own `lua51.dll` (or koffi fallback), our own wrapper, protocol only on stdout. [spec/R-04a.md](spec/R-04a.md) |
| R-05  | H0 | hard | Parity: our number matches the PoB2 GUI sidebar string digit for digit on 6 goldens. [spec/R-05.md](spec/R-05.md) |
| R-06  | H0 | hard | Restore integrity: mutate, calc, restore 100x leaves every output key within 1e-6 of baseline. [spec/R-06.md](spec/R-06.md) |
| R-16  | H0 | hard | PoB2's `ComparePowerBuilder` runs headless on one pair through our host. [spec/R-16.md](spec/R-16.md) |
| R-03  | H1 | hard | `versionCheck()` compares guide vs user `treeVersion` and `targetVersion`. [spec/R-03.md](spec/R-03.md) |
| R-04b | H1 | hard | JSON-RPC 2.0 over newline stdio (`load`, `calc`, `mutate`, `restore`, `shutdown`), error codes, restart on crash. [spec/R-04b.md](spec/R-04b.md) |
| R-07  | H1 | hard | Difference taxonomy: nine unit kinds, weapon-set mapping, noise threshold, determinism rules. [spec/R-07.md](spec/R-07.md) |
| R-17  | H2 | hard | Compare JSON: Compare rows, R-07 units marked measured / not measured by Compare, each build's main skill, config basis and who sets each option. [spec/R-17.md](spec/R-17.md) |
| R-18  | H2 | open | LLM explanation against the guide text; every "unreliable number" flag cites a guide quote or a JSON key, else says "to review". [spec/R-18.md](spec/R-18.md) |
| R-08  | H2 | hard | Blind-spot loop: in-process ΔDPS/ΔEHP for R-17 units Compare does not measure (same-name items, Kalandra ring set, support swaps/sets, gem levels, socket-granting jewels, user-only group removal, swapped weapon set: [spec/R-08-swap.md](spec/R-08-swap.md)). [spec/R-08.md](spec/R-08.md) |
| R-09  | H3 | open | Realistic config: base, scenario preset, class 1 (detected source), class 3 (scanner or "review"); the maintainer approves the rule table. [spec/R-09.md](spec/R-09.md) |
| R-09e | H3 | hard | R-09 slice A: the maintainer's 2026-12-08 rule decisions (charge sources, Tailwind, Critical Weakness, on-block EHP, poe.ninja rows, Armour Broken, Withered). [spec/R-09.md](spec/R-09.md) |
| R-09f | H3 | hard | R-09 fixes from the 2026-12-09 review: swap-set uniques count only when a skill is used from that set; the guide's realistic config reads the aligned main skill. [spec/R-09.md](spec/R-09.md) |
| R-09g | H3 | hard | R-09: weapon-set notables count only when a skill is used from that set (same rule as R-09f uniques). [spec/R-09.md](spec/R-09.md) |
| R-09h | H3 | hard | R-09 slice B: Have Energy Shield needs a 25 % ES share; a Banner is planted with maximum Valour. [spec/R-09.md](spec/R-09.md) |
| R-09i | H3 | hard | R-09 slice C: Blind, Daze, Maim and Exposure from chance on hit follow the 50 % uptime rule. [spec/R-09.md](spec/R-09.md) |
| R-09j | H3 | hard | R-09f follow-up: the aligned main skill brings its own combo maximum; an aligned skill that cannot be resolved gives "review" rows, not the saved skill's types. [spec/R-09.md](spec/R-09.md) |
| R-09k | H3 | hard | R-09: when the guide's and the user's main skill have saved stages that give different effective stages, add one "review" row with both saved values and the user's DPS change at the guide's stage; no number changes. [spec/R-09.md](spec/R-09.md) |
| R-09l | H3 | hard | R-09: when the guide and the user use the same main skill with different stat sets (hits), add one "review" row with both set names and the user's DPS change with the guide's set; no row at 0 %; a top warning when the change is 25 % or more; no number changes. [spec/R-09.md](spec/R-09.md) |
| R-17m | H3 | hard | R-17l fix: the guide's main skill is matched by each group's selected-skill list (meta gems, a group's other selected skill), the skill is selected on switch and restored; consumers resolve group and skill index; no number changes on F1-F3. [spec/R-17.md](spec/R-17.md) |
| R-10  | H3 | open | Scenario presets, identical for both builds: at least "pinnacle boss" and "mapping". [spec/R-10.md](spec/R-10.md) |
| R-11  | H3 | hard | Report in markdown + JSON: version warning, summary, config table, ranked differences, checklist, LLM notes. [spec/R-11.md](spec/R-11.md) |
| R-12  | H2 | hard | MCP tool over stdio (SDK v2): R-17 summary of at most 32,000 characters plus the path to the full JSON; ships the R-18 prompt. [spec/R-12.md](spec/R-12.md) |
| R-13  | H3 | hard | Time budget: warm process, F1–F3 on the maintainer's workstation, full report in under 60 s. [spec/R-13.md](spec/R-13.md) |
| R-14  | H3 | hard | README and report footer carry the GGG non-affiliation sentence. [spec/R-14.md](spec/R-14.md) |
| R-15  | H0 | hard | Our code is MIT; PoB2 fetched at the pinned commit; derived helpers only in `lua/vendor/`; nothing under `runtime/` or `pob2/` tracked. [spec/R-15.md](spec/R-15.md) |
| R-19  | H4 | hard | Guide variant selection: the user picks which of the guide's tree, skill, item and config sets is compared; default is the guide's active set. [spec/R-19.md](spec/R-19.md) |
| R-20  | H4 | hard | Gems and items the pinned PoB2 does not recognise are flagged in the report and MCP summary instead of silently dropped. [spec/R-20.md](spec/R-20.md) |
| R-21  | H4 | hard | Web pipeline: runComparison() returns the report (HTML, JSON) in memory from two share codes, writes no files, logs no input; same output as the CLI. [spec/R-21.md](spec/R-21.md) |
| R-25  | H4 | hard | A pobb.in link is accepted wherever a share code is (CLI, MCP compare_builds, web pipeline); the raw build is fetched only for a link the user supplied. [spec/R-25.md](spec/R-25.md) |
| R-26  | H4 | hard | Double-clicking `poe2gc.cmd` (no arguments, terminal stdin) starts a guided mode: paste two codes or pobb.in links, pick a preset, get the report opened in the browser; errors wait for Enter. [spec/R-26.md](spec/R-26.md) |
| R-22  | H4 | hard | Web job runner: concurrency 2, queue 8 then busy, 150 s deadline kills the engine, cancel, result taken once, dropped after 10 min, refund hook only on server-side failures. [spec/R-22.md](spec/R-22.md) |
| R-23  | H4 | hard | Web HTTP API: submit/poll/cancel/health, validation before queue, stable error codes, CORS allowlist, codes never in URL or logs; local demo page. [spec/R-23.md](spec/R-23.md) |
| R-24  | H4 | hard | Web check page: same visual identity as the report, submit/wait/cancel/result in a sandboxed iframe, error states by API code, API base configurable, codes never in URL or storage. [spec/R-24.md](spec/R-24.md) |
| R-27  | H4 | hard | Web quota: 3 accepted jobs per client per UTC day plus a global cap; client = HMAC of the `CF-Connecting-IP` (IPv6 /64) under a daily in-memory secret; bad input costs nothing, server-side failures refund, failed pobb.in links do not. [spec/R-27.md](spec/R-27.md) |
| R-28  | H4 | hard | Web job log and health: one JSON line per finished job (outcome code, timings, queue, supported tree version, preset), never the IP, its HMAC, codes, links, job id or error text; health adds pins and today's global count. [spec/R-28.md](spec/R-28.md) |
| R-29  | H4 | hard | Web Turnstile: token verified server-side (action `report`, optional hostname list) after validation and before quota; failures cost no slot, 403 `captcha` / 503 `captcha_unavailable`; off only outside production. [spec/R-29.md](spec/R-29.md) |
| R-30  | H4 | hard | Weapon set saved by Path of Building 2 v0.25 (`weaponSet` on `<Items>`/`<ItemSet>`) is mapped onto `useSecondWeaponSet` before anything reads the build; weapon set 3 active is refused by name; old-format builds byte-identical. [spec/R-30.md](spec/R-30.md) |
| R-31  | H4 | hard | Readable report for an average player: plain "In short" DPS/EHP ratio line (and JSON `plainSummary`), ranked-list sort-rule line, same-name swap label and "EHP not measured" instead of +0.0 %, flags legend, plain Spirit over-reservation line. [spec/R-31.md](spec/R-31.md) |
| R-32  | H4 | hard | Partial guide from a GGG `.build` file, slice R-32a: engine-side rebuild (`exportBuildFile`, `fromBuildFile`). Partial-guide rows and input wiring get their own IDs. [spec/R-32.md](spec/R-32.md) |
| R-32b | H4 | hard | Partial-guide report for a guide rebuilt from a `.build` file: `basis.guideSource` marker, rows the file cannot support listed as not measured (gem levels, unique-by-name items, jewels, anoints, quest rewards, granted groups, item EHP, guide totals). [spec/R-32.md](spec/R-32.md) |
| R-32c | H4 | hard | A guide given as a game `.build` file (JSON object) is detected in the CLI `<guide>` and the MCP `guide`, rebuilt and reported as a partial guide; refused with a plain message until tree version 1_0 is supported, as `<mine>`, and with guide-set options; the app upload stays R-32d. [spec/R-32.md](spec/R-32.md) |
| R-32e | H4 | hard | A `.build` item that cannot be rebuilt (unique not in PoB's data, unreadable text) is skipped and named in `assumed`, `fromBuildFile` returns `skippedSlots`, and those guide slots are not measured (`skipped-item`) instead of reading as empty. [spec/R-32.md](spec/R-32.md) |
| R-33  | H4 | hard | Three weapon sets (game 1.0), slice S1: the diff layer is three-set aware (set permutations, `set3` groups, " Set 3" slots, tree points over three sets); every two-set output unchanged. Facts, compare/report wiring and lifting the R-30 refusal get their own IDs. [spec/R-33.md](spec/R-33.md) |
| R-33b | H4 | hard | Three weapon sets, slice S4 first half: a build with a third weapon set is refused after facts are read (the pinned PoB already reads `<WeaponSet3>`); compare row keys and item/anoint classification treat " Set 3" slots and set-1-moving mappings as swap-slot; the swap-set plan stays two-set. [spec/R-33.md](spec/R-33.md) |
| R-34  | H4 | hard | Hold on tree version `1_0`: `loadSupportedTreeVersions()` leaves held versions out, so a pin bump alone accepts no 1.0 build or `.build` guide. [spec/R-34.md](spec/R-34.md) |

## Fixtures (goldens are protected)
- **Source rule:** never commit a code taken from Mobalytics (its ToS allows personal, non-commercial use only, and git history would keep it after a later swap). Guide-side codes come from links the creators published themselves (pobb.in, poe.ninja/pob, YouTube, Reddit); user-side codes come from poe.ninja. Sources and dates are in `tests/fixtures/fixtures.json`.
- The Mobalytics guides first named here (Plants Lich, Trifusion Stormweaver) have no creator-published code outside Mobalytics, so they were replaced on 2026-11-27.
- **F1:** Lazy Exile's Frostbolt Witchhunter (0.5.5, empty config) vs a public poe.ninja character (lvl 99).
- **F2:** FGKorbyn21's Falling Thunder Martial Artist (0.5.5, 21 config inputs plus `customMods`) vs a public poe.ninja character (lvl 99).
- **F3:** MECHuddy's Primal Strikes Oracle with Heroic Tragedy (timeless jewel) vs a public poe.ninja character (lvl 92, same jewel). At `601768b`, PoB2 computes timeless jewels without the Inflate lookup tables (`readLUT` calls are commented out in `PassiveSpec.lua`), so F3 checks timeless handling, not Inflate. R-04a keeps its own Inflate round-trip test.
- **Unit-only fixtures:** `unit/multiset-gemling.txt` (5 sets of each kind, for R-02) and `unit/tree04-shaman.txt` (`treeVersion` `0_4`, for R-03).

## Success / kill (MVP)

- (a) R-05 holds on F1–F3.
- (b) **Top-3 recommendation target (approved 2026-12-01):** target = the changes two cross-family proposers (seeing only the guide text and both PoBs, never R-17/R-18 output) agree on. Dev-set consensus (F1–F3, used to develop the prompt; local maintainer data (not in the repo)): F1 body armour; F2 Loyalty, Minion Pact/Ricochet; F3 Garukhan's Resolve, jewels + Voices. A match is the same item slot (either ring slot for a ring), gem/socket group, or passive/jewel change. **Absurd** = recommending a change the engine measures as harmful without a guide quote supporting it. **Kill check (reformulated 2026-12-08):** the top 3 is now the rule-based verdict list (R-11-verdict: the first 3 `adopt` entries; an LLM only explains why). Scored on holdout pairs F4–F6, it must have no absurd recommendations and must beat Compare's raw top 3 (rows ranked by measured positive impact, `max(dpsPercent, ehpPercent)`) on the same bar. A holdout pair qualifies only if the user's passive tree holds ≥70 % of the guide's tree nodes (the maintainer, 2026-12-01: users who follow the guide and differ in some things; overlap script and numbers in local maintainer data (not in the repo)).
- (c) The maintainer finds no misattributed config source and no R-18 flag whose citation does not support it.
- (d) **Kill check:** if on 2 of 3 holdout pairs (F4–F6) the top 3 fails (b) or scores no better than Compare's raw top 3 (a tie counts as no better), stop and rethink. **Result 2026-12-08 (commit 38aa288, preset pinnacle-boss): pass, thin.** Target hits, verdict top 3 vs Compare raw: F4 1–0, F5 1–1 (tie), F6 1–0; no absurd entries. Seen engine blind spots: an armour-break charm effect measures 0 %, and an aftershock support swap measures as a single-target DPS loss.
- **Step −1 (done 2026-11-30):** The maintainer ran Compare on F1 in the GUI and found the raw numbers generally accurate but still needing proper LLM interpretation. Compare's top 3 was not judged sufficient for (b): Compare drops differences (no swap slots, same-name items skipped, zero-impact rows hidden) and does not trace config sources, so the project continues, re-planned as this version.

## Decisions (summary)

- Engine (reversed 2026-11-30): PoB2's `ComparePowerBuilder`, run headless (R-16), is the primary impact source (R-17); the earlier rejection of calling it as-is (option A) is withdrawn. Our own loop on `calcs.getMiscCalculator` plus mutate/restore (R-08) only fills units Compare does not measure, and only where F1–F3 show they matter. CompareTab helpers are lifted into `lua/vendor/` under MIT.
- Guide text is MVP input (reversed 2026-11-30): the written guide or video transcript feeds R-18. It is never committed; guide-text fixtures stay local, outside the repo.
- Competitors by function (2026-11-30): poe2brain (compare of two slots, a config-inflation audit, a 3-scenario what-if, all over MCP), Savecraft (hosted MCP with PoB2 compare) and pob4agents (headless PoB2 CLI) already cover headless PoB2 + MCP + build compare. Ours rests on guide vs character grounded in the guide text, which differences Compare leaves unmeasured, and per-build config provenance.
- R-09/R-10 moved from H2 to H3 (the maintainer, 2026-11-30): poe2brain's config-inflation audit and 3-scenario what-if already cover their core, so H2 ships without them. They return to H2, before (d) is scored, if on any pair the R-18 top 3 or Compare's raw top 3 in (b) is led by config rows that the guide's config inflates. Checked 2026-12-01: F2's raw top 3 is led by `config:multiplierCombo` (guide 10) and `config:multiplierRage` (guide 30); the maintainer judged them the normal charged-up config, not inflation (not verified in game; the guide says combo is built from all attack hits, [02]), so R-09/R-10 stay in H3.
- Host: `luajit.exe` (dynamic build). If the build fails or antivirus blocks it, fall back to a Node child process with koffi.
- Stack: Node 24 (>=24.12), npm, TS 7 (`tsc --noEmit`, erasable syntax only), MCP SDK v2 + Zod 4, Vitest 5, Biome 2.6. No bundler until `.mcpb`.
- Gates (edits to protected paths go only on `protected/*` branches, through a PR merged by the maintainer):
  - Protected paths: `protected-paths.txt` is the only list. Enforced by `scripts/check-protected.mjs` (before applying a worktree, using the script from the main checkout, never the worktree's copy), `.githooks/` (pre-commit) and `.github/workflows/` (CI: PRs against the merge base with `main`; goldens on `main` change only in the merge commit of a `protected/*` PR; the bootstrap commit is exempt).
  - Status lives in `features-status.json`; only `scripts/flip-status.mjs` writes it.
  - ID drift between SPEC, `features.json` and the tests: `scripts/check-drift.mjs` (CI).
  - A new target test is committed as `test.fails`, so pre-commit stays green. Before running the full suite, Claude removes `.fails` in the worktree (Vitest treats a passing `test.fails` as a failure).
- The Opus reviewer runs only on calc and config IDs: R-04a/b, R-05, R-06, R-08, R-09 (R-09e to R-09l included), R-10, R-16, R-17 (R-17m included), R-30, R-32 (R-32b and R-32e included, R-32c excluded: input wiring, no calc), R-33 (R-33b included), R-34 (gates 1.0 acceptance). In H0, Claude launches it after implementing those IDs interactively.
- H0 is built interactively by Claude with the maintainer. The agy loop applies from H1.
- Out of MVP: fetching guide text automatically (the user supplies it), `.build`, PoE1, OAuth, trade links, link import, scraping, process pool.
