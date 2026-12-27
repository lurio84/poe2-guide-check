# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.5.3] - 2026-12-27

### Changed

- A card in the top 3 that is only about support gems draws them large; before, each was one small line in a tall, dark box.

### Fixed

- Jewels that work as a set, where one opens the sockets for the others, no longer say "Keep yours" or "Only one fits" one by one while the report recommends the whole set: each one's row points to the set, with the set's numbers. When one of those jewels alone does as well as the set or better, the set's row says so. The panel of a jewel in a set shows the jewel of yours it would replace instead of "Empty slot".
- A condition the guide gets from an item, such as Onslaught from a charm, says to equip that item and where the report lists it, or that it was not measured because you have no charm slot left. Before, the report could send you to the row of a charm that had none, because the charm by itself measures +0.0 %.

## [1.5.2] - 2026-12-26

### Added

- Ranked differences has a Verdict column: every row says what to do with that change (Adopt, Keep yours, Not usable yet and so on), as the cards already did. Guide jewels that would replace the same jewel of yours say "Only one fits".

### Changed

- Checklist: a guide jewel that was tried in place of one of yours, because you don't have its socket, is written as that swap ("Heart of the Well -> Prism of Belief") and no longer as "empty"; the lines of jewels measured together as one swap stay as they were. When several would replace the same jewel, the first line names the others and says that only one of them fits there. The HTML report shows your jewel there instead of "Empty slot".

### Fixed

- A card for a change you can't use yet says "adopt the guide's version once you can use it".
- A ring that is worse alone but better together with the guide's other ring no longer has a "yours is better, keep it" card. "Both rings" is now a change of its own, with its numbers, and each ring's row says so. The same goes for support gems that only pay off as a whole swap.
- A skill that comes with a passive you don't have is listed once in the Checklist, also when the guide's author wrote it down as a gem too.
- A code with no skills in it, or saved with a skill set that has none, no longer gets DPS numbers: they were your basic attack's, and adding any of the guide's skills could read -100 %. The report now says why there is no DPS and what to do; the EHP numbers stay. The same goes for a code saved with no main skill selected, until you pick one.
- A guide charm you have no slot left for can now replace a charm of yours that alone gives you Onslaught, Rage or charges when the report measures that these do nothing for you. Before, it was tried only in place of your other charms, so a small gain could read as a loss.
- The first line of the report also compares your damage with the guide's when your code may be saved on another skill than the one you play, and says which skill the damage is for.
- Ranked differences: conditions and Path of Building settings, such as Rage or a shocked enemy, are now in a group of their own under the changes. They are not changes to make, so they have no number and no box to tick, and "done" counts only the changes.
- On the web app, ticking a change as done no longer undoes itself. The marks last while the page is open; the downloaded report keeps them.
- Ranked differences: "not measured" no longer runs out of its column, on screen or on paper.

## [1.5.1] - 2026-12-26

### Changed

- The card of a jewel that needs a new socket says what the passive points cost, and when two cards use the same socket, the second says that only one of them fits there.
- Checklist: a change of several pieces shows its number once, on its first line, with how many pieces it is for, instead of on every line.
- The line under "Yours is better" no longer says that the guide's version would not improve your build: it can raise one number and cost you more in the other.
- Spirit: the line "Unreserved without them" is now a sentence, shown only when you would lack Spirit without the quest rewards.
- A guide charm you have no slot left for is measured in place of each of yours, and the report says which one it would replace; before, it was only listed without a number. A charm of yours that is your only source of Onslaught, Rage or charges is replaced only when there is no other. When two cards use the same charm slot, the second says that only one of them fits there.
- Reports of builds with many jewels are ready sooner: a jewel is no longer tried in every socket of the tree when only one counts, and each change is calculated once for DPS and EHP.
- A whole skill you can't use yet because of its gem's level is also measured at the highest level that works for you today, as single gem levels already were.

### Fixed

- MCP: while a comparison runs, a client that asks for progress is told the server is still working, so a time limit on requests can be reset.
- MCP: two comparisons asked for at the same time no longer fail; the second one waits for the first.
- Master at Arms' Weapon Mastery passives put in another weapon set than the guide's are now listed.
- Browser app: a code pasted with quotes around it is accepted, and pasted words are no longer called a code that was cut short.
- A line about your enemies no longer counts as one about your EHP when a card says what Path of Building does not count.
- A mod the game breaks in two lines is one mod on a card, and the count of differing mods is right.
- A warning that only mentions a partial guide is no longer labelled "Partial guide".
- The guide's anoint is no longer missing when one of your ascendancy passives has the same name.
- A skill that one of the guide's passives grants (Virtuous Barrier from Essence of Virtue) is no longer advised as a gem to add when you don't have that passive: the Checklist says which passive it waits for, or which ascendancy alone can have it, and when an item can give it too.

## [1.5.0] - 2026-12-25

### Added

- The changes on top are ones you can make now: each says which level, Str, Dex or Int you still lack, a gem you can't use yet is also measured at the level that works today, and bigger changes that have to wait are named below the cards.
- A change that needs more Spirit than you have says so.
- Pick which of your skills to compare ("Main skill" in the browser app, `--main-skill`, `main_skill` in MCP); the report tells you when the guide's main skill is another one you also have.
- Browser app: pick the guide's stage (levelling, endgame) from a "Guide stage" list and compare again without pasting; the report says which stage it compared and how many are on an Early Access passive tree.
- A skill group that only one side has switched on is now measured; before, it had no number.
- A top card that depends on a fight condition (armour broken, full mana...) says so and its verdict is no longer "adopt", and a change that is mostly Culling Strike, or that reserves enemy Life, gives the number without that part.
- A change that loses EHP and resistances names the resistances and gives the EHP with those points back from other items.
- A card names a line of the item, passive or support that Path of Building does not count. When it is a line of the guide's that could turn the result, the card gives no verdict instead of "yours is better".
- The report works from the keyboard, prints in full, finds item mods in its search, and lists the differences measured at 0 %.
- When Path of Building sets your level from your passives, a warning says for which level your numbers are.
- A warning when you and the guide are far apart in level, and one when your main skill deals next to none of the guide's damage, in case it is not the skill you play.
- The report says when both codes hold the same build.
- A code saved on your weapon's basic attack gets a warning, since every number would be about that attack.
- The guided window takes a `.build` guide (drag the file onto it), `poe2gc.cmd --version` shows the version, and the zip has a `START HERE.txt`.
- The Spirit table says how much comes from quest rewards your build does not have, and without a preset a warning names the quest rewards an older save loses.
- Browser app: Back returns to the form with both codes still there, the browser asks before you leave a running comparison, and there is a "Was this useful?" question under the report.
- Browser app: the licences of everything it ships, linked at the foot of the page.

### Changed

- Path of Building 2 v0.28.1 (was v0.27.0). DPS numbers move where Path of Building 2 itself changed them.
- The report opens with one plain sentence and the three cards; the technical data is under them, in "How this was measured", and each warning is one short line with the full text under "Details".
- Poison, bleed and ignite count in the DPS, and the report says which ones it includes. Before, they were left out, and a poison skill without hits had no DPS.
- DPS is measured in the weapon set where the compared skill does more, and Full DPS is used only when both builds count the same skills in it.
- A support the guide uses on another skill is marked "worth trying on your main skill", not "adopt".
- A weapon and an off-hand that only fit together are one change with one number.
- A guide jewel whose socket you don't have is measured where you can put it, with the points that costs; before, it was tried in every socket for free.
- A passive path is one change: its number is that of taking the whole path, with the points it costs in the title. Passives that do not connect to your tree are listed, not recommended; if another path of the guide's leads to them, the list says which. A passive that is locked until you take others (such as The Unseen Path) is listed too, with the ones you need first.
- A passive that two paths share is counted once.
- The report says that each number is one change alone and that they don't add up.
- Skills, supports, options and conditions go by their names in the game, the preset by its name in the form ("Pinnacle boss"), and a condition says which gem, item or passive gives it.
- A trade-off reads "you lose 28.2 % EHP" instead of "costs EHP -28.2 %", and the footer names the Path of Building 2 release.
- The Windows download is much smaller: the zip goes from 277 to 78 MiB and the `.mcpb` from 243 to 44 MiB.
- Browser app: a comparison needs about 1 GB of memory instead of up to 1.8 GB.
- Browser app: each kind of failure has its own message with what to do, and the report starts higher in a narrow window.
- Browser app: the anonymous counter also records where a comparison was cancelled or left, why a code was refused and visits from phones, as fixed names with nothing about your build.
- An Early Access build is refused by name (the guide, yours or both), with what to do, and a build from a newer patch gets its own message.
- The guided window checks each code as you paste it and asks again for that one only.
- MCP: what the tool does not measure is a second text block (the `limits` key is replaced by `limitsNote`), unmeasured passives without a name are counted in `unnamedPassives`, `measuredBy` is left out when nothing was measured, and a comparison takes `main_skill`. `report.json` does not change for these.
- MCP: the summary carries the report's Spirit and damage-type warnings and granted skills, lists more item mods, and no longer fails on very large differences.
- MCP: text written by a build's author reaches the AI cut short, on one line and marked as data; errors no longer show folders from your PC; an unknown `guideSets` key is an error; a `.build` file over 2 MiB is refused.

### Fixed

- Replacing an item now removes the skill it grants and adds the new item's; before, a guide's staff could read as a gain when it was a loss.
- A guide off-hand your build can't hold with the guide's weapon gets no number, and a quiver or shield now leaves or stays as it should when the weapon changes.
- Swapping a jewel that keeps passives allocated (From Nothing, Split Personality) now counts losing them.
- When Path of Building fails on one change, that change says "not measured" and the rest of the report is still made; before, it could read 0.0 % or cost the whole report.
- Codes with "Auto" level, weapon sets the other way round from the guide's, or Kalandra's Touch against an empty ring slot no longer stop the report.
- Support rows now come from the guide's group of your main skill, and removing the only Full DPS skill no longer reads as a gain.
- Your own anoint gives an item the same number everywhere, and anoints marked custom or unscalable are read as anoints.
- A weapon in the set your EHP is not measured in says "EHP not measured"; before, it read +0.0 %.
- A condition no longer says "no source found" about a gem that both builds have, and the card of an anoint names your own.
- Names and texts of a build show in `report.md` as they were written.
- The same unique on a "Runemastered" base is listed once.
- Armour Break sources: Eroding Sands, Armour Break II and III (also with Physical damage in the off hand) and six more gems now count.
- A `.build` guide's staff, wand or sceptre has its built-in skill, and a cut or broken `.build` file is refused as that.
- A saved passive that Path of Building's tree does not have is named in a warning.
- The levelling-stage notice reads the tree, not only a set's name.
- A card that leaves differing mods out says how many, and the card of a passive names the passive its number belongs to.
- Two-handed weapons of game version 1.0 no longer show an empty off-hand in the report.
- When nothing that differs has a measured effect the report says so, a row that reads +0.0 % twice is not ranked, "Twice Corrupted" and "Mirrored" are not listed as mods, and there are layout fixes on tablets and small text.
- Guided window: codes pasted with line breaks work; text files saved as UTF-16 are read, `--out` pointing at a file is refused at once, and a calculation stopped for taking too long says so.
- Browser app: damaged or stalled downloads are detected and retried, a code pasted over an old one replaces it, one over the size limit is called too big, a failed comparison keeps your last report, and links open in a new tab.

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
