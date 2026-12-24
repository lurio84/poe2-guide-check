# poe2-guide-check — agent rules

## Helping a player install and use it

You don't need to build from source. On Windows:
1. Download `poe2-guide-check-<version>-win32.zip` from the latest GitHub release (the `.mcpb` is only for Claude Desktop) and extract it into a new, empty folder (no top-level folder inside).
2. Run `poe2gc.cmd <guide> <mine> --out <folder>` there (in PowerShell: `.\poe2gc.cmd`). Each argument is a text file holding a Path of Building 2 share code, or a pobb.in link (`https://pobb.in/<id>`). A run takes up to a minute with no output. Then open `<folder>\report.html`; `report.md` is the same report as text.
3. To use it as an MCP server instead, point the client at `<folder>\poe2gc-mcp.cmd` (stdio); README "Other MCP clients" has per-client config.
4. The player's own code: poe.ninja, their character, the copy icon next to "Import code for Path of Building". The guide can be a Path of Building 2 code, a pobb.in link, or the game's own `.build` file (many Mobalytics guides only offer "Download Build File"): pass the file path as `<guide>`. A `.build` guide gives a partial report, because the file has no gem levels, jewels, anoints or item rolls. The player's character cannot be a `.build` file.
5. Only builds on the Path of Exile 2 1.0 passive tree are compared. An Early Access (0.x) build is refused with a message that says which one to replace; say so rather than working around it.

## Contributor rules

- Run `npm ci` first in a fresh worktree. Why: worktrees have no node_modules.
- Set `POE2GC_RUNTIME=<main checkout>/runtime`. Why: `runtime/` (pinned PoB2 + luajit.exe) is gitignored, so worktrees lack it.
- Commands that must pass: `npm run typecheck`, `npm run lint`, `npm test` (full suite).
- Never edit `tests/fixtures/**` or any path in `protected-paths.txt`. Why: goldens read from the PoB2 GUI are the only independent truth.
- Never edit an existing test to make it pass; only remove `.fails` from the target test named in your contract. Why: weakened tests hide regressions.
- Only JSON-RPC on stdout in `lua/` and the MCP server; logs go to stderr. Why: the protocol framing breaks otherwise.
- Never change the pins in `pins.json`. Why: the goldens depend on them.
- Never copy code from poe2brain (GPL-3.0). PoB2-derived Lua goes only in `lua/vendor/` with PoB2's MIT notice. Why: our code is MIT.
- Test names start with the requirement ID, e.g. `[R-01] rejects corrupt input`. Why: the drift and status scripts key on it.
