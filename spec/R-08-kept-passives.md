# R-08-kept-passives: a jewel that keeps passives allocated (maintainer 2026-12-24)

Part of R-08 (blind-spot loop). **Why:** From Nothing lets passives stay allocated with no path to them, and Split Personality lets the tree start from another class. PoB's Compare tab swaps the jewel in the calculation only and leaves those passives allocated, so the row said 0.0 % where the player would lose them: F7 guide against itself without From Nothing, Compare 0.0 % DPS, PoB with that build loaded -22.2 % (7 passives gone, saved settings).

1. **Which jewels:** the player's jewel in an allocated socket says "without being connected to your tree" or "Can Allocate Passive Skills from the <class>'s starting point", and the guide has another jewel for that socket (R-07).
2. **Measured by the loop:** the guide's jewel is really put in the socket (loop kind `jewelset`, one entry), so PoB drops the passives nothing keeps any more. The number equals PoB's own for the player's build saved with that jewel and loaded.
3. **Said on the row:** "N passives depend on this jewel" (ranked row, checklist), N = the player's passives that go with it. With none, nothing is said and the number is the one Compare had.
4. **One row:** the Compare row of the socket is left out; the loop's number replaces it.
5. **Undo** puts back the passives, their weapon sets and options; R-08 item 9 holds as for any unit.
6. A guide jewel that comes with jewels in its own sockets (R-08 item 5) was already measured this way; it says the same when passives go.
7. A guide jewel tried in place of such a jewel (R-08-jewel-place) is measured the same way there, and so is what it needs (R-08-usable). Its row says "N passives depend on <the player's jewel>" (2026-12-25: on a real pair a Time-Lost Sapphire in place of Split Personality read +0.0 % / +0.0 %).
8. Not covered: the player's jewel with nothing in the guide's socket stays not measured (`removal`), and so does the same unique in the same socket (`same-name-item`).

**Verified by:** `tests/engine/kept-passives.test.ts`, `tests/unit/kept-passives.test.ts`.
