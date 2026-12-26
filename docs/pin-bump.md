# Bumping the PoB2 Pin

Runbook for moving `poe2-guide-check` to a new Path of Building Community (PoE2) commit when Path of Exile 2 patches. The current pin in `pins.json` is PoB2 `60e8e7c4` (release v0.28.1, newest passive tree `1_0`) with LuaJIT `2460b3ff`.

Release packages (`scripts/stage-runtime.mjs`) ship only the last two entries of PoB2's `treeVersionList`, and `src/version.ts` refuses any other tree version in a staged release; the trees that are compared must also be 1.0 or later (R-34). They leave out the pictures of Path of Building's own window: `tests/stage-runtime.test.ts` fails if a report changes without them. Local dev `runtime/` keeps all `TreeData/` folders.

## Steps

1. **Pick the PoB2 commit and check tree versions.**
   Choose a tagged `PathOfBuildingCommunity/PathOfBuilding-PoE2` release that supports the new game patch. Inspect its `src/GameVersions.lua` and confirm `treeVersionList` includes the new tree version (for example `1_1`) and that `src/TreeData/<version>` exists.

2. **Branch, update pins, rebuild `runtime/`, and run smoke.**
   Create `protected/pin-bump-<version>` from `origin/main` (`pins.json` and `tests/fixtures/**` are listed in `protected-paths.txt` and require a `protected/*` branch). Update `pob2.commit` in `pins.json` (only change `luajit.commit` if needed). Run `./init.ps1` to sync PoB2, rebuild `luajit.exe` if its pin changed, copy PoB2 DLLs, and run `npm run smoke` (verifies pin match, clean JSON-RPC stdout, and Inflate round-trip). Re-run `npm run smoke` after any follow-up edits. Then rebuild the art (`scripts/art/README.md`): the names in `assets/art/manifest.json` and `src/report/two-handed.ts` come from the pinned data. Check `ALSO_FROM_ITEM` in `src/compare/passive-skills.ts` too: the skills that both a passive and an item grant.

3. **Run the full test suite and classify every failure.**
   Run `npm test -- --maxWorkers=10` (plus `npm run typecheck`, `npm run lint`, and `npm run check:drift`). Classify each red test:
   - **(a) Golden values changed because PoB2 changed calculations:** Launch `runtime/pob2/runtime/Path of Building-PoE2.exe` at the new commit, import each affected build in a fresh process (the GUI retains state across imports), copy the sidebar DPS and `Effective Hit Pool` strings verbatim under its active config set, and update `tests/fixtures/goldens.json` in the same protected PR. Document in the PR which values moved and why. Never edit a golden just to make a test pass.
   - **(b) Bridge, API, or pin-reference breakage:** Fix `lua/` compatibility issues, `FALLBACK_SUPPORTED_TREE_VERSIONS`, the fallback commit and `POB2_RELEASES` in `src/version.ts` (with the release named in `README.md`), or tests asserting the old commit in a separate normal commit.
   - **(c) Fixtures on a tree version no longer shipped:** When a tree falls outside the last two `treeVersionList` entries, `src/version.ts` refuses it in staged releases (`dist/runtime`), while dev `runtime/` still keeps all `TreeData/` folders so local tests can run.

4. **Add a fixture pair on the new tree version (when available).**
   Add `tests/fixtures/F<n>/guide.txt` and `user.txt` using creator-published guide links (`pobb.in`, `poe.ninja/pob`, YouTube, Reddit) and public `poe.ninja` character profiles—never Mobalytics (verify decoded XML contains no Mobalytics references). Record metadata in `tests/fixtures/fixtures.json` and GUI-read sidebar values in `tests/fixtures/goldens.json`.

5. **Update changelog, bump version, review, merge, and tag.**
   - Add a `CHANGELOG.md` entry under the new version heading naming the game patch and new PoB2 commit.
   - Bump `version` in `package.json` and `package-lock.json`.
   - Open a PR from `protected/pin-bump-<version>` (`.github/workflows/engine.yml` skips draft PRs and runs the Windows engine suite once marked ready for review; CI cache keys on `pins.json` and `init.ps1`).
   - Complete pre-review and have the maintainer merge the PR with a merge commit (required by `scripts/check-protected.mjs` on `main`).
   - Push tag `v<version>` matching `package.json` to trigger `.github/workflows/release.yml`, which verifies the tag, checks that `ci` and `engine` are green on `main` for that commit, runs the packaging tests, builds, packages `.mcpb`, `.zip`, and `SHA256SUMS.txt`, and publishes the GitHub Release using the matching `CHANGELOG.md` section.
