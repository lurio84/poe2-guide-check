# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Game `.build` guides with a support gem missing from Path of Building 2's data now skip that support instead of refusing the file, and leave extra user supports on that guide group unmeasured.
- Realistic preset no longer takes Raise Shield or other non-hit skills as an ailment source.
- Game 1.0 builds (tree 1_0) are accepted.
- Browser version: the guide can be a game `.build` file (file button, drop on the guide box, or pasted text); the report is the partial-guide report.
- Engine facts now emit `items.weaponSetCount` (2 or 3) from Path of Building 2's `GetWeaponSetCount()`.

## [0.1.0-beta.9] - 2026-12-11

### Fixed

- Builds saved in Path of Building 2 v0.25 or later were compared on weapon set 1 even when weapon set 2 was active. They now compare on the active set; a build with weapon set 3 active is refused with an explanation.

### Changed

- Browser version: a Path of Exile 2 1.0 build gets its own message (1.0 is not supported until Path of Building 2 ships the full 1.0 data), and the generic tree message no longer suggests re-exporting.

## [0.1.0-beta.8] - 2026-12-10

### Fixed

- A malformed or hostile build code or pobb.in link can no longer freeze the tool: build parsing now takes linear time, and decoded builds larger than 2 MiB are refused with an error.
- Running `poe2gc.cmd` from inside the zip without extracting it now says to extract the zip first.

### Changed

- Clearer wording on where to get a character's code from poe.ninja.

## [0.1.0-beta.7] - 2026-12-10

### Added

- Double-click `poe2gc.cmd` to use it without a command prompt: it asks for both codes (or pobb.in links), picks the preset, and opens the report in your browser.
- A pobb.in link can be pasted wherever a Path of Building code is accepted (CLI, AI clients via MCP). The tool fetches only that build from pobb.in; nothing else goes online.

### Not supported yet

- Builds made for game 1.0 (refused with an explanation until Path of Building 2 has 1.0 data).

## [0.1.0-beta.6] - 2026-12-10

### Fixed

- The guide's main skill now follows yours when it is the triggered skill of a meta gem (for example Ball Lightning socketed with Cast on Critical) or not the group's selected skill, so the DPS figures compare the same skill instead of warning that the builds may differ.

### Not supported yet

- Builds made for game 1.0 (refused with an explanation until Path of Building 2 has 1.0 data).

## [0.1.0-beta.5] - 2026-12-09

### Added

- Report: when the guide saves a skill stage (for example Supercharged Slam stages) that differs from yours, a review row shows both stages and your DPS at the guide's stage.
- Report: combo-stack settings are now read from the skill the guide actually uses as its main skill; when that skill can't be matched in your build, a review row says so instead of guessing.
- Report footer: tool version and the pinned Path of Building 2 commit, in Markdown, HTML and JSON (CLI and MCP).
- Report: when the guide and your build use different stat sets ("hits") of the same main skill, a review row names both sets and shows your DPS change with the guide's set; when that change is 25 % or more, a warning at the top of the report (and in the MCP summary) says the DPS numbers compare different hits.

### Fixed

- Report: weapon-set passive rows show readable names instead of internal keys like `weapon-set-node:`.
- A pasted Path of Building code can no longer be crafted to blow up memory: codes over 512 KiB of text, or that expand past 16 MiB, are rejected with a clear error.

## [0.1.0-beta.4] - 2026-12-09

### Added

- README setup for opencode (tested), Google Antigravity and Zed.
- HTML report: sort the ranked differences by DPS or EHP change; the ranked list shows the top 10 with "Show all"; the "yours is better" block starts collapsed; item mods compared side by side (Guide | You, stacked on phones); internal row keys such as `node:3209` are no longer shown.

### Changed

- Realistic config (`pinnacle-boss`/`mapping`): Tailwind, Critical Weakness from other sources than Sandstorm Visage, Malice or Effigy of Cruelty, incidental Armour Break and unnamed Withered sources are left for you to review; Wither Away alone counts 1 Withered stack; Charge Profusion counts only on a skill that already generates charges (so not behind kill-only skills on `pinnacle-boss`); EHP gained on block is off in both profiles; Used a Warcry Recently, Flame Wall added damage, Lifetap and Blackheart's Intimidate (when it is up at least half the time) are now set.
- Realistic config: swap-set uniques and notables allocated with weapon-set passive points count only when a skill is used from that weapon set (otherwise a review row names them); Infusion of Power counts when any skill is used from its set.
- Realistic config: when the guide's main skill is switched to match yours, the guide's config is read for that skill (Flame Wall added damage, combo stacks).
- Realistic config: Have Energy Shield is set only when Energy Shield is at least 25 % of Life + Energy Shield (else a review row with the share); Defiance, Dread and War Banner are set as planted with maximum Valour.
- Realistic config: enemy Blinded, Dazed, Maimed and Fire/Cold/Lightning Exposure are set when your own hits keep them up at least half the time (else a review row with the uptime).
- Report labels in plain words: weapon-swap rows say "guide's main weapon set vs your swap set", and small passives name their location ("Evasion (near Beastial Skin)") instead of showing a node id.
- A build from a newer game version than this release supports is refused with a plain explanation: a later release of this tool has to pin a Path of Building 2 version with that data, and until then builds from the newest supported version or earlier can be compared.

## [0.1.0-beta.3] - 2026-12-08

### Added

- Pick which of the guide's in-code sets is compared (passive tree, skill set, item set, config set) with `--guide-tree`, `--guide-skills`, `--guide-items`, `--guide-config` or the MCP `guideSets` parameter; reports list the guide's sets when it has several.
- Warn at the top of the report (Markdown, HTML, JSON `unrecognised`, MCP summary) about gems and items the pinned Path of Building 2 does not recognise, such as renames in a newer game version.

### Fixed

- Gem-level differences show the effective level first ("level 21 (20 +1 corruption)"), and the detail panel of keep-yours entries shows what the guide's version would change.

## [0.1.0-beta.2] - 2026-12-08

### Added

- The CLI `.zip` now ships the MCP server (`dist/server.js`) and a `poe2gc-mcp.cmd` stdio launcher, so MCP clients other than Claude Desktop can use it.
- README: setup for Claude Code, Cursor, VS Code, OpenAI Codex CLI and Gemini CLI.

### Fixed

- HTML report: usable on phones (<= 640 px); more space under the skill icon in the header.
- `compare_builds` description: a `Charm N` slot is a charm, not the Amulet.

## [0.1.0-beta] - 2026-12-08

### Added

- Guide-vs-character build diff from two Path of Building 2 share codes covering passive tree, items, jewels, anoints, skill and support gems, weapon sets, and configuration.
- Ranked marginal DPS and EHP impact analysis through the pinned headless Path of Building 2 engine, combining PoB2's Compare power report with targeted mutate/restore calculations for differences Compare does not measure.
- Per-option configuration provenance and comparison profiles (`guideConfig`, `realistic`, `pobDefault`) with optional `pinnacle-boss` and `mapping` scenario presets.
- Structured JSON and Markdown comparison reports with summary tables, config breakdown, and ranked differences.
- Stdio MCP server exposing the `compare_builds` tool and the `explain_against_guide` prompt for grounded guide explanations.
- Passive-tree and target game version mismatch checks, including refusal of passive-tree versions unsupported by the pinned PoB2 runtime.
