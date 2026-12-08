# poe2-guide-check — Claude rules (same as AGENTS.md)

- Run `npm ci` first in a fresh worktree. Why: worktrees have no node_modules.
- Set `POE2GC_RUNTIME=<main checkout>/runtime`. Why: `runtime/` (pinned PoB2 + luajit.exe) is gitignored, so worktrees lack it.
- Commands that must pass: `npm run typecheck`, `npm run lint`, `npm test` (full suite).
- Never edit `tests/fixtures/**` or any path in `protected-paths.txt`. Why: goldens read from the PoB2 GUI are the only independent truth.
- Never edit an existing test to make it pass; only remove `.fails` from the target test named in your contract. Why: weakened tests hide regressions.
- Only JSON-RPC on stdout in `lua/` and the MCP server; logs go to stderr. Why: the protocol framing breaks otherwise.
- Never change the pins in `pins.json`. Why: the goldens depend on them.
- Never copy code from poe2brain (GPL-3.0). PoB2-derived Lua goes only in `lua/vendor/` with PoB2's MIT notice. Why: our code is MIT.
- Test names start with the requirement ID, e.g. `[R-01] rejects corrupt input`. Why: the drift and status scripts key on it.
