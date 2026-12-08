# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - Unreleased

### Added

- The CLI `.zip` now ships the MCP server (`dist/server.js`) and a `poe2gc-mcp.cmd` stdio launcher, so MCP clients other than Claude Desktop can use it.
- Guide-vs-character build diff from two Path of Building 2 share codes covering passive tree, items, jewels, anoints, skill and support gems, weapon sets, and configuration.
- Ranked marginal DPS and EHP impact analysis through the pinned headless Path of Building 2 engine, combining PoB2's Compare power report with targeted mutate/restore calculations for differences Compare does not measure.
- Per-option configuration provenance and comparison profiles (`guideConfig`, `realistic`, `pobDefault`) with optional `pinnacle-boss` and `mapping` scenario presets.
- Structured JSON and Markdown comparison reports with summary tables, config breakdown, and ranked differences.
- Stdio MCP server exposing the `compare_builds` tool and the `explain_against_guide` prompt for grounded guide explanations.
- Passive-tree and target game version mismatch checks, including refusal of passive-tree versions unsupported by the pinned PoB2 runtime.
