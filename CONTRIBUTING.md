# Contributing to poe2-guide-check

## Development setup (Windows)

Prerequisites:
- Git
- Node.js `>=24.12` (see `engines.node` in `package.json`)
- Visual Studio Build Tools with C++ (`vcvars64.bat`)

Run the setup script from the repository root:

```powershell
./init.ps1
```

`init.ps1` clones and checks out Path of Building Community (PoE2) and LuaJIT at the commits pinned in `pins.json`, builds `luajit.exe`, assembles `runtime/`, runs `npm ci`, sets `git config core.hooksPath .githooks`, and runs `npm run smoke`.

In a fresh git worktree:
1. Run `npm ci` (worktrees do not share `node_modules/`).
2. Set `POE2GC_RUNTIME` to the `runtime/` directory of your main checkout (`runtime/` is gitignored).

## Gates and checks

Before pushing or opening a pull request, make sure these pass:

```sh
npm run typecheck
npm run lint
npm run check:drift
npm test -- --maxWorkers=10
```

- Use `--maxWorkers` (for example `--maxWorkers=10`, or `--maxWorkers=2` on smaller machines) when running the full Vitest suite so LuaJIT worker processes do not saturate the CPU.
- For quick unit-only checks without the LuaJIT engine, run `npm run test:fast`.
- To auto-format with Biome, run `npm run format`.
- The pre-commit hook (`.githooks/pre-commit`) runs protected-path validation (`node scripts/check-protected.mjs --staged`), `typecheck`, `lint`, and `test:fast`.
- CI runs protected-path validation, `check:drift`, a check that nothing under `runtime/` or `pob2/` is tracked, `typecheck`, `lint`, `test:fast`, and the Windows engine test suite.

## Test titles

- **`[R-xx]` (for example, `[R-01] rejects corrupt input`):** links a test to a requirement in `SPEC.md`. `npm run check:drift` verifies that every requirement ID in `SPEC.md` exists in `features.json` and has at least one `[R-xx]` test. `scripts/flip-status.mjs` reads `[R-xx]` test results to decide each requirement's pass/fail status in `features-status.json`.
- **`[local]`:** marks tests that depend on the local staged or development runtime (or local maintainer files) rather than running in the fast unit-only pass.

## Protected paths

`protected-paths.txt` lists paths that guard test truth and CI integrity:
- Test fixtures and goldens (`tests/fixtures/**`)
- Upstream engine pins (`pins.json`)
- Gate and status scripts and configs (`protected-paths.txt`, `scripts/check-protected.mjs`, `scripts/check-drift.mjs`, `scripts/flip-status.mjs`, `.githooks/**`, `.github/workflows/**`, `vitest.config.ts`, `audited-commits.txt`)

Protected paths can only be modified on a `protected/*` branch in this repository and merged via a pull request by the maintainer (`lurio84`). Pre-commit and CI reject edits to protected paths on normal branches and forks.

To bump the pinned PoB2 commit for a new Path of Exile 2 patch, follow [docs/pin-bump.md](docs/pin-bump.md).

## Fixtures, goldens, and licensing rules

- **Never commit a PoB share code taken from Mobalytics.** Mobalytics Terms of Service restrict use to personal, non-commercial use, and git history would retain the code even after removal. Guide fixtures must come from links published by the build creators themselves (such as pobb.in, poe.ninja/pob, YouTube, or Reddit), and character fixtures from public poe.ninja profiles.
- **Never edit a golden or weaken an existing test to make a test pass.** The values in `tests/fixtures/goldens.json` are read from the Path of Building 2 GUI and serve as the independent reference.
- **Keep stdout clean for JSON-RPC** in `lua/` and the MCP server; write diagnostic logs to stderr.
- **MIT license boundary:** do not copy GPL-licensed code (such as from poe2brain). Any PoB2-derived Lua helper belongs only in `lua/vendor/` with Path of Building 2's MIT notice.

## Releasing (maintainer)

1. Bump `version` in `package.json` and update `CHANGELOG.md` with a `## [X.Y.Z]` section.
2. Commit the changes, tag `vX.Y.Z` (must match `package.json`), and push the tag (`git push origin vX.Y.Z`).
3. The `release` GitHub Actions workflow runs checks and the full Windows test suite, packages the `.mcpb`, `.zip`, and `SHA256SUMS.txt`, and publishes the GitHub Release.

To build the same archives locally from a Windows checkout with `runtime/` populated: `npm run package`.
