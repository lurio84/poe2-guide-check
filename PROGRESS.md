# Progress

Public roadmap. Requirement status lives in `features-status.json`; rules in `SPEC.md` and `spec/`.

## Now: public beta (v0.1.0-beta)
- Built against Path of Building 2 for the Early Access game (0.5, tree versions 0_1 to 0_5). All 19 tracked requirements pass on CI.
- Feedback welcome through the bug issue form: both share codes, the preset, the client and the OS.

## Next: game 1.0 support
- Waits for Path of Building 2's 1.0 data (new passive tree version, reworked gems and supports).
- Then: pin bump, goldens re-read in the Path of Building 2 GUI, gem/support rename aliases, quest-reward config options updated (Interludes removed in 1.0), v1.0.0.
- Comparing a 0.5 build with a 1.0 build is refused by the tree-version guard (R-06); this stays.

## Known limits
- See README "Limits". Effects Path of Building 2 does not model (for example some charm and aftershock effects) measure as 0 % or as a single-target DPS change; the guide's own text is the reference there.

## Fix when hit
- R-17k/R-17l: the weapon-set undo restores `useSecondWeaponSet` but not the socket groups' set1/set2 flags; no number changes on the fixtures.
- R-17l: a main group whose first gem matches but whose selected skill differs, or a meta-gem group (Cast on Critical), gives no switch plus the "main skills differ" warning.
- R-10c: no end-to-end CLI test without `--preset`.
- MCP `compare_builds` calls `renderHtml`; an exception there would fail the whole tool.
