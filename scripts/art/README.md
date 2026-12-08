# scripts/art — building `assets/art` (dev only)

The HTML report shows game art (items, gems, passives, frames) read from `assets/art/` at report time and
inlined as `data:` URIs. Nothing here runs when a report is generated, and the report makes no network
request. These scripts only rebuild the shipped folder.

Item, gem and passive art © Grinding Gear Games, used in a free non-commercial tool.

## Setup

- Node.js >= 24.12 (uses `zlib.zstdDecompressSync`), `npm ci` done in the repo.
- Python 3 with Pillow (`python -m pip install Pillow`), used only to write webp and decode the BC7 passive
  frames. Set `PYTHON` if the interpreter is not `python` on PATH.
- `POE2GC_RUNTIME` pointing at a `runtime/` folder with the pinned PoB2 staged (`npm run stage`), the same
  variable the engine uses.
- Optional `POE2GC_ART_CACHE` (default `scripts/art/.cache/`, gitignored) for the game extract and staging files.

## Steps

1. `cd scripts/art-local && npm ci && cd ../..`, then `node scripts/art-local/extract-game.mjs` — item, gem
   and passive art read from a local Path of Exile 2 install (read-only; `POE2_GAME` overrides the default Steam
   path). `scripts/art-local` is its own dev-only package: `pathofexile-dat` (MIT) reads the bundle index and
   decompresses bundles with an open-source Oodle port; the tool itself never depends on it. Names come from
   PoB2 (`pob.mjs`), art paths from the game tables: uniques via `UniqueStashLayout` → `Words` +
   `ItemVisualIdentity`, base types via `BaseItemTypes` → `ItemVisualIdentity`, skills via `ActiveSkills` (the
   skill icon), supports via `BaseItemTypes` by PoB2's metadata id, else by name (the gem item art; the
   game's `BlankGem` placeholder is skipped), passive icons by the game path PoB2's `tree.json` names. Skill
   and passive icons come from the game's 4k set next to them when it has one (64 -> 88 px, 128 -> 176 px).
   The table layout comes from the community dat-schema, downloaded once into `<cache>/game/schema.json`
   (delete it to refresh after a game patch). Writes `<cache>/game/{u,b,g,p}/<slug>.dds` and `<cache>/game/index.json` (paths and misses).
   Takes about 20 s.
2. `node scripts/art/build.mjs` — converts the game extract to webp (`convert.py`, parallel): items
   fitted into 348x274 px (the game files are ~106 px per inventory cell), gems at native size (skill icons
   88 px, gem art 108 px), passive icons at most 160 px; never upscaled. Every
   item, gem and passive image comes from the game extract only; the build stops if there is none. From the
   PoB2 runtime it takes only the names the art is looked up by and the UI images the extract does not cover:
   item/passive header frames, separators, slot glyphs, the skill icon frame and gem backdrop (`Assets/`) and
   the passive node frames (BC7, newest `TreeData` sheet). It prunes files no longer produced, writes
   `assets/art/manifest.json` and `src/report/two-handed.ts` (two-handed base types from PoB2, bows excluded
   since their off-hand is the quiver, so the report's weapon layout does not depend on the art), and prints
   coverage and size.

The trade-site crawler used for the first build was removed so no build mixes sources.

## Manifest (`format: 1`)

| Key | Value |
|---|---|
| `frames` | frame id (`hf-unique-left`, `sep-rare`, `pf-notable`, `slot-helmet`, `gem-bg`, ...) → file |
| `gems` | gem name → `[attribute, support 0/1, file or null]` |
| `uniques` | unique name → file |
| `bases` | base type → `[item type, hands 0/1/2, file or null]` |
| `trees` | tree versions, newest first |
| `passives` | node id → list of `[name, kind, file or null, "versions"]` (one entry per distinct variant) |

Files are relative to `assets/art/`. The report looks names up by exact key only and falls back to the
game-styled CSS treatments when a file is missing.
