# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Browser app: a guide whose code holds several stages (levelling, endgame) now has a "Guide stage" list, under its code and above the report. It uses the author's own names; the stage the author left selected stays the default, and picking another one compares again without pasting. If the names of the guide's sets don't match each other, each part (passive tree, skills, items, config) can be picked on its own.
- You can pick which skill to compare: "Main skill" in the browser app, `--main-skill` on the command line, `main_skill` in MCP. The report tells you when the guide's main skill is another one you also have.
- Browser app: "Was this useful?" under the report. The answer goes to the same anonymous counter as a fixed event name, never with anything about your build.
- The report says which stage of the guide it compared, first in its header; the lists of all the guide's sets are in "How this was measured".
- Browser app: Back goes from a report, or from a comparison in progress, to the form with both codes still there, and Forward shows the report again. The browser asks before you leave while a comparison is running, and the tab's title says when the report is ready.
- Browser app: the licences of everything it ships, linked at the foot of the page.
- Pasting the same build twice is said at the top of the report, instead of a page of zeros.
- The differences measured at 0 % are listed under the ranking, and every measured line of the Checklist has its number.
- Cards that show only some of the differing mods say how many there are ("Mods shown: 4 of 15 that differ").
- The report's search also finds item mods.
- The report works from the keyboard: Tab reaches every card and row, Enter or Space opens it, and the focus stays in the detail panel until it closes. The arrow keys scroll the page until a row is selected.
- Printing a report gives all of it, in dark text on white.
- The guided window (double-click `poe2gc.cmd`) takes a `.build` guide: drag the file onto it.
- `poe2gc.cmd --version`, and a `START HERE.txt` in the zip.
- Each change says what you still lack for it: a character level, or Str, Dex or Int, also for another piece you wear ("you would be 13 Dex short (Sniper's Mark needs 41)"). The numbers stay, because Path of Building ignores these requirements.
- A gem level you can't use yet is also measured at the highest level that works now.
- A top card that depends on a fight condition your build can meet (armour broken, full mana...) says so, and its verdict is no longer "adopt".
- The Spirit table says how much comes from quest rewards your build does not have.
- A change that is mostly Culling Strike says so, with the number without it, also with Full DPS.

### Changed

- Path of Building 2 v0.28.1 (was v0.27.0). DPS numbers move where Path of Building 2 itself changed them.
- Browser app: in a narrow window the bar above the report is two rows, so the report starts higher.
- Browser app: each kind of failure has its own message, with what to do and a link where it sends you somewhere: no connection, a failed or damaged download, not enough memory, a comparison stopped after 10 minutes, a `.build` file from Early Access or from a newer patch. The engine's own error text is folded under "Technical details".
- Browser app: the anonymous counter also records at which step a comparison was cancelled or left, why the form refused a code and visits from phones, as fixed names with nothing about your build.
- The three cards on top are changes you can make now. Bigger ones that you can't use yet are named below the cards, with what is missing.
- A guide jewel whose socket you don't have is measured where you can put it: in place of one of your own jewels, or in the nearest new socket, with the points that costs. Before, it was tried in every socket of the tree, for free.
- The Tree section counts a passive that two paths share once: "12 (5 new)", and one line gives the total.
- An Early Access build is refused by name (the guide, your character or both), with what to do about that one, and in the browser app before anything is downloaded.
- Conditions such as Onslaught or Shocked now say where they come from: the gem, item or passive that gives them in the guide or in your build, and how to get them, instead of "not a build difference: check your PoB config". Their group is now called "Conditions and PoB settings" (it was "Check your PoB config").
- The report says that each number is one change alone and that they don't add up: make one change, then compare again.
- A trade-off reads "you lose 28.2 % EHP" instead of "costs EHP -28.2 %".
- The report opens with the three cards. The technical data that used to come before them (config, weapon sets, main skills, profiles) is under them, in "How this was measured", and so is the note that explains the weapon sets. Every warning about how far to trust the numbers stays above the cards.
- The report starts with one plain sentence ("You deal 8 % of the guide's damage and have 18 % of its survival."), and each warning is one short line with its full text under "Details". The exact sentence with the profile and preset is in "How this was measured"; the Markdown and JSON keep their texts.
- Your main skill's DPS is shown under the profile the ranking uses first, then the one with your saved settings.
- Skills, supports and Path of Building options go by their names in the game everywhere ("Hollow Focus", "Is Banner Planted?"), and option values read Yes, No or not set. The codes stay in the JSON and in the tooltips.
- The "deals no Elemental damage" notice names the item that causes it.
- Jewel sockets in the Tree section and the Checklist say which jewel they hold.
- The weapon set explanation appears only when a build is measured outside the set it was saved on.
- The footer names the Path of Building 2 release, not only its commit.
- MCP: the summary has room for the mods of more item slots on builds that differ a lot. What the tool does not measure is a second text block (`limitsNote` in the summary says where; the `limits` key is gone), passives without a name that nobody measured are counted in `unnamedPassives` instead of listed one by one, and `measuredBy` is left out when nobody measured the difference. `report.json` does not change.
- MCP summary: it carries the Spirit warning, the notice about a main skill that deals no damage of a type, the skill a guide item grants and the rows measured by this tool, as the report does. A build with hundreds of unallocated passives no longer makes it fail.
- The download is much smaller: the zip goes from 277 to 74 MiB and the `.mcpb` from 243 to 41 MiB. Pictures that only Path of Building's own window uses are no longer in it.
- The guided window checks each code when you paste it and asks again for that one only.
- When Path of Building fails on one change, the report is still made: that change says "not measured", the report counts such changes at the top, and every other number is measured on a freshly loaded build. Before, one such change cost the whole report.
- A weapon and an off-hand that only fit together are now one change with one number. Replacing a weapon and shield with the guide's staff, or a bow and quiver with the guide's wand and focus, was shown as two separate changes.
- Browser app: a comparison needs about 1 GB of memory instead of up to 1.8 GB, in the same time and with the same report. If the browser runs out all the same, it says so and never shows a report cut short.

### Fixed

- Eroding Sands on Sandblast counts as an Armour Break source, and Corrosion is listed as one to check.
- The levelling-stage notice no longer goes by the name of a set alone: a guide whose finished tree sits under an old name such as "Level 1-6" gives none. It also never suggests a stage that the comparison refuses (on an Early Access tree, or saved with weapon set 3 active).
- Browser app: a damaged download of the engine was kept and used again on every visit. It is now checked before it is used or kept.
- Browser app: a download that stopped never ended, and one icon that did not arrive held back a finished report. Downloads now have a time limit and a second try.
- Browser app: a code pasted over an old one was added to it, and the two were then called damaged. It replaces it now.
- Browser app: a code over the size limit is called too big, not damaged.
- Browser app: a comparison that fails after a report no longer loses that report. The error card has a "Back to the report" button, and the browser's Back does the same.
- Browser app: Compare pressed before the guide's stages were listed, on a guide saved on an Early Access stage, asked for another code. It now says to pick another stage.
- Browser app: links open in a new tab, so that they never take the place of the page with your codes.
- The card of a passive names the passive its number belongs to and gives the figures of its whole path apart.
- A skill that comes with a guide item says which item, instead of looking like a gem to add.
- An item measured with your own anoint has the same number in the ranked list, on its card and in the Checklist. The list and the card had counted the guide's anoint too.
- When nothing that differs has a measured effect, the report says so instead of "No nonzero differences".
- A row that would read +0.0 % twice is no longer ranked.
- "Twice Corrupted" and "Mirrored" are no longer listed as mods of an item.
- Layout: long names on tablets, "(disabled)" next to its gem, empty sockets, contrast of small text.
- A paste with line breaks no longer answers the next questions of the guided window by itself and closes it. Codes broken into several lines now work.
- MCP: an unknown `guideSets` key is an error; it used to compare the default stage without a word.
- MCP: two builds that differ in very many things no longer end in an error ("exceed budget"). The summary leaves out the least useful details first and counts them.
- MCP: the summary of two builds that differ a lot lists the mods of more items. Text that repeats itself in `units` (such as a `kind` that the `id` already has) goes before an item's mods do.
- A guide `.build` file that is cut short or broken is refused as that, not as a bad code. The MCP tool asks for the file's text when it gets its path.
- A build from a newer patch is no longer told that builds from "1.0 or earlier" work: Early Access ones don't.
- Text files saved as UTF-16 (Windows PowerShell 5) are read; `--out` pointing at a file is refused at once.
- A character with Kalandra's Touch stopped the report when the guide left a ring slot empty.
- The same unique on a "Runemastered" base was listed twice, with the same number.
- Anoints that Path of Building marks as custom or unscalable are now read as anoints. Before, the amulet's number included the passive it allocates, and the anoint was not listed.
- When a calculation takes too long and is stopped, the message now says so. Before, it could read "unknown token".
- Swapping out a jewel that keeps passives allocated (From Nothing, Split Personality) is now measured without those passives, and the row says how many depend on the jewel, also when a guide jewel is tried in its place. Before, it said 0.0 %.
- The HTML report knows the two-handed weapons of game version 1.0 (29 swords, 14 traps, 11 staves and 5 crossbows were missing), so it no longer draws an empty off-hand next to them.
- When Path of Building crashes while it calculates one change, that change says "not measured". Before, it said 0.0 %.
- When your weapon sets are the other way round from the guide's and a skill no longer fits the new weapon, the report could stop with an internal error ("loopMeasure changed group"). It is now measured.
- The guide's focus was recommended next to your two-handed staff, a pair the game does not allow without Instruments of Power. A guide off-hand your build cannot hold next to the guide's weapon now has no number, and a note names the keystone it needs.
- Swapping an item now removes the skill it grants and brings the one the new item grants. A staff that grants Sigil of Power kept giving its bonus after you replaced it, so a guide's staff could read as a gain when it was really a loss. If the skill that leaves is your main skill, the row says which one takes its place and is never a change to adopt.
- A `.build` guide's staff, wand or sceptre now has the skill its base always grants, at level 20; the file does not list it.
- Replacing gloves or a jewel that give Giant's Blood no longer reads as if your shield could stay next to a two-handed weapon: the row counts the shield that leaves and says so.
- Replacing your weapon with a one-handed one kept a quiver on, and a guide sceptre, or a two-hander with Giant's Blood from an item, dropped a shield you could keep. The defence shown was wrong in both cases.
- A saved passive that Path of Building 2's tree does not have (a build from a newer or older version of the same tree) is now named in the "did not allocate" warning. It was left out of the numbers without a word.
- A code that leaves the character's level to Path of Building ("Auto") could stop the report with an internal error ("restore mismatch"), and the report showed the level saved in the code. Both builds are now compared at the level Path of Building shows for them, and the report shows that level. If your code says another one, a warning at the top tells you which level the numbers are for.

## [1.4.0] - 2026-12-22

### Changed

- The "In short" Spirit sentence now states the total reserved and the Spirit available ("reserves 201 Spirit but has only 160 available") instead of the amount over, which read as if it were the sum of the listed skills.
- Item cards and tooltips show the real rolls and only the chosen variant of a unique, instead of roll ranges and the mods of every variant.
- Passives that belong to one weapon set say so ("weapon set 2"), and when your sets are numbered differently from the guide's, the report says which one matches which.

### Added

- A notice when the guide was saved on a levelling stage (for example "Level 1-6") and your character is far above it, with the other stages its code holds and how to compare one of them.
- Passives with several options (for example Projectile Proximity Specialisation: Point Blank or Far Shot) are now compared: when you and the guide chose different options, the difference is listed and measured. Quest reward choices are listed without a number, since they are picked once.

### Fixed

- A guide passive that belongs to one weapon set was measured as if it were always active, which could show a gain you would not get.
- Replacing your weapon with the guide's two-handed one also removed the off-hand of your other weapon set, which showed a defence loss that was not real.
- When your weapon sets match the guide's equally well both ways, the main skill's set now decides. The same character saved with its sets exchanged could lose real differences.
- A report card could name one change and print another's number (paired rings, a skill group with a support swap). Each card now describes one change, and a combined change has its own line, with a warning when its advice is the opposite.
- Support gems that one side has disabled are now compared. Switching on a support you have disabled is measured and ranked, and its card says "(disabled)"; before, the report could say "No nonzero differences". A support disabled in the guide could show a gain where following the guide is a loss.
- Disabled supports no longer count as taking a socket, so a disabled spare in a group no longer marks a valid support as not legal.
- A card no longer says "EHP +0.0 %" when the change's EHP was not measured.
- The same charm or jewel worn in another slot or socket is no longer a difference, and a different one is compared with its real counterpart ("Charm 1 / guide Charm 2").
- Charm slots 4 to 6 and jewels stored in sockets you have not allocated are now read, and an empty charm slot of yours that was unticked no longer hides what the guide's charm would give.
- A charm the guide wears past its own charm limit is measured when you have a slot for it, with a note that the guide's build does not count it.
- MCP summary: rows that change the main skill now say so.
- Browser app: the time left no longer starts far too high (it could still read about 2 minutes when the report was ready).

## [1.3.0] - 2026-12-21

### Changed

- Browser engine memory cap raised from 2 GiB to 4 GiB.
- The Profiles table and the "In short" DPS percentage now use the same DPS stat as the ranked rows (the one Path of Building's sidebar shows for the skill, e.g. TotalDPS), so the guide's "own settings" profile matches its main-skill line; the separate "Ranked rows use ..." note is gone. Minion damage is counted the way the ranked rows count it.
- When a build reserves more Spirit than it has, the "In short" line says by how much and lists the reserving skills, largest first, and the Spirit notice comes first in the attention box.

### Fixed

- Report: a ranked gem-level row reads "Gem level: <gem>" like its card and the HTML header is more compact on phones; the main-skill lines say "(its own saved settings, not Realistic)".
- Skill groups with the same active skill and equal gem overlap now pair with the group in the same weapon sets first, so the two per-weapon-set "Default Attack" groups no longer cross-pair and give spurious "weapon-set-group ... not measured" lines.
- Ranked table: a support gem swapped alone and the same gem inside its group's support-set row now point at each other ("also in the support-set row #N" / "single-swap rows: #N (Gem)"); ranks and values are unchanged.

## [1.2.0] - 2026-12-21

### Added

- The report says which profile the ranked rows are measured under (Realistic), so their numbers are not read against the main-skill figures, which use each build's own saved settings.

### Removed

- Early Access (0.x) builds are no longer supported: a guide or character whose compared passive tree is a 0.x one is refused (older tree sets a 1.0 guide keeps are fine) before any calculation, in the CLI, the MCP server, the web API and the browser app, with a message asking to re-import the character in Path of Building 2 (or use a guide build made for 1.0). The report's "Quest rewards are not counted on 0.5 passive trees" warning goes with it.

## [1.1.0] - 2026-12-20

### Changed

- Path of Building 2 v0.27.0 (was v0.26.0). DPS and EHP numbers move where Path of Building 2 itself changed them.
- Quest rewards are passive tree nodes of the 1.0 tree (Path of Building 2 v0.27.0). Under `pinnacle-boss` and `mapping` both builds get the fixed quest rewards; choice rewards stay as each build has them. On a 0.5 passive tree quest rewards are not counted, and the report says so.

### Fixed

- Radius jewels (for example a Time-Lost jewel): the first passive in the jewel's radius could miss the jewel's mods in the per-socket rows, and the browser and desktop versions could disagree (Path of Building 2 issue #2991, patched at load until fixed upstream).
- Item text that depends on Path of Building's unique database (for example a unique's level requirement) no longer varies with how busy the computer is at startup.
- Report: ranked table merges same-group loop + Compare support duplicates within 0.1 pp with a trace (`mergedFrom` / `(also the Compare row)` / `(also the loop row)`), and HTML attention banner lines use consistent warning styling without a stray `⚠` prefix.
- Report: a main-skill side whose own PoB sidebar shows no DPS line prints `DPS not measured` (and notes unmodelled minions when the skill creates a minion and PoB built no minion actor) instead of `<stat>: 0`; Limits and README note that DPS counts only the main skill (or Full DPS).

## [1.0.3] - 2026-12-17

### Added

- Three weapon sets: when both builds' main skill is computed in weapon set 3 (for example a set-3-only Pounce with a talisman), the set-3 weapons are measured and EHP is taken in set 3. A pair where only one main skill is in set 3 is still refused.
- A warning when your main skill deals no damage of a type (from the skill itself or a support such as Pure Brutality): item mods and runes that add that damage measure 0 % for it.
- The "Guide's own settings" profile lists the conditions the guide's saved config turns on that yours does not, since rows measured under it can differ from Realistic because of them.

### Changed

- Top differences: the same support gem no longer takes two cards (one card names the other group with "also in group X"); the next idea moves up.

### Fixed

- Report: with no measurable damage stat, the summary and the Spirit note no longer print "DPS stat: none" or promise higher DPS.
- Report: the profiles footnote says which DPS the ranked rows use; weapon-set wording names the third set; long item names no longer break mid-word in narrow windows.

## [1.0.2] - 2026-12-16

### Fixed

- Skills that Path of Building shows as "Average Damage" instead of DPS (for example Liberator's Chariot, Engage and Freezing Explosion): the report measured no DPS and printed "DPS +0.0 %" on every row. Every damage figure now uses Path of Building's average hit (damage per use; attack speed not counted) and says so.
- Report: when no damage stat can be measured, rows, loop flags, the headline and the profiles say "DPS not measured" instead of "+0.0 %", and verdicts rank by EHP only.

## [1.0.1] - 2026-12-16

### Changed

- Builds with a third weapon set (Master at Arms "Manifold Master") are now compared with set 3 left inactive (its weapon slots are not measured and the tree table shows set-3 points); only a build whose main skill is used in set 3 alone is refused.

### Fixed

- `.build` guides from a Master at Arms with Manifold Master: passives placed in the third weapon set are now read (they were refused with "must be 1 or 2").
- `.build` guides with a support gem Path of Building does not know yet: a guide skill group you do not have is flagged as possibly understated, and the group row of a skill group you share leaves the ranking (it carried the skipped support's difference).
- Report: when several "Top differences" cards come from one group of passives, each card now names its own passive instead of repeating the group's long title.
- Browser version: a build whose main skill is used only in the third weapon set gets its own message card instead of a generic failure.
- HTML report: the detail panel now explains the `partial-guide-skipped-support` and `partial-guide-understated` flags in plain words, and a text value such as "EHP not measured" now fits the stat box instead of being cut off.

## [1.0.0] - 2026-12-14

### Added

- Path of Exile 2 1.0 support: builds on the 1.0 passive tree are accepted (Path of Building 2 v0.26.0).
- A guide can be a game `.build` file (the in-game Build Planner export) in the CLI, the MCP server and the browser version (file button, drop on the guide box, or pasted text). The report is a partial-guide report: what the file does not carry (gem levels, jewels, anoints, config, item rolls) is listed as not measured instead of being compared.
- A warning when Path of Building leaves saved passives unallocated.

### Changed

- Calculations now come from Path of Building 2 v0.26.0; some numbers move where Path of Building 2 fixed its calculations.
- Plainer report wording from two first-visitor walkthroughs: config, weapon-set, profile and flag wording, readable weapon-swap labels, one weapon-sets notice, and long names that no longer break mid-word.
- When the two builds use different stat sets, the DPS ratio is marked as not comparable instead of being shown. The browser page lists the tool's limits.
- Builds with a third weapon set (Master at Arms "Manifold Master") are refused with an explanation; full comparison comes in a later release.

### Fixed

- The realistic preset no longer takes Raise Shield or other non-hit skills as an Ignite, Shock or Freeze source.
- A `.build` guide that names a support gem Path of Building does not know yet is no longer refused: the support is skipped, and the support rows of that skill group are not measured instead of reading as "the guide does not use this".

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
