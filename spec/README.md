# spec/ layout

- `SPEC.md` is the index: one line per requirement ID, fixtures, success/kill, product decisions. Cap 12 KB.
- `spec/R-xx.md` holds the full current text of one requirement (cap ~40 lines). Normative.
- New rules go straight into `spec/R-xx.md`, in the same commit as the target test; the implementer's brief lives only in the delegation prompt (2026-12-01). `contracts/` is a frozen historical record that code comments still cite; add nothing to it.
- When a test or script enforces a rule, delete the prose and point to it.
- Size caps: SPEC.md <= 12 KB, `spec/R-xx.md` <= 40 lines.
