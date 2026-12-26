# PoE2 Guide Check

Following a Path of Exile 2 build guide? Paste the guide's Path of Building code and your character's, and see which differences cost you the most damage or survivability.

**[Open it in your browser](https://lurio84.github.io/poe2-guide-check/app/)** (free, nothing to install, desktop only) · [What a report looks like](https://lurio84.github.io/poe2-guide-check/report-sample.html)

> Compares Path of Exile 2 1.0 builds, calculated with Path of Building 2 v0.28.1. Early Access (0.x) builds are refused (see [Limits](#limits)).

## Try it in your browser

**[lurio84.github.io/poe2-guide-check/app/](https://lurio84.github.io/poe2-guide-check/app/)**: nothing to install. It runs the same Path of Building 2 engine as the download, in a desktop browser (Chrome, Edge or Firefox) with about 1 GB of free memory, and a report takes about a minute. If the guide's code holds several stages (levelling, endgame), pick the one to compare under "Guide stage"; if your code was saved with another skill selected than the one you play, pick yours under "Main skill". pobb.in links are not fetched there: open the link and copy the code. The Windows download below adds pobb.in links, the MCP server and the command line.

Your codes never leave your browser. An anonymous counter, no cookies, records visits, how far you get, why a code fails and your feedback. GitHub can see the gem, item and passive icons a report loads ([details](#privacy)).

The guide can also be the game's own `.build` file (the "Download Build File" button on guide sites). That report is partial: the file has no gem levels, jewels, anoints or item rolls, so those are listed as not measured.

![Top of a sample report: your DPS and EHP against the guide's, and cards with the guide's changes that help you most](docs/sample-report.png)

## What it does and does not do

**Does:**
- Compares the passive tree, items, jewels, anoints, skill and support gems, weapon sets and configuration of the two builds.
- Ranks the differences by how much DPS and EHP (effective HP) each one is worth on your build, measured with the Path of Building 2 engine on your own computer.
- Puts the three changes you can make now on top, and says when one needs a level, Str, Dex, Int or Spirit you don't have.
- Measures both builds in the same kind of fight, a pinnacle boss (default) or mapping, and says where each configuration option comes from.
- Lists what it could not measure, instead of leaving it out.
- Works from an AI assistant too (MCP server), which can explain the report next to guide text you paste.

**Does not:**
- Read build guides or web pages. The only thing the Windows download fetches is a pobb.in build you pass as a link.
- Log in to your Path of Exile account or use `POESESSID`.
- Calculate game mechanics that Path of Building 2 itself does not.

## Install (Windows)

Release archives target Windows (`win32`). The standalone CLI `.zip` (about 80 MiB) includes its own Node.js runtime, so no separate Node installation is required.

Which file to download: the `.mcpb` only for Claude Desktop; the `.zip` for everything else (double-click use, the command line, and other AI clients).

- **Claude Desktop (`.mcpb`):** download `poe2-guide-check-<version>-win32.mcpb` from [Releases](https://github.com/lurio84/poe2-guide-check/releases) and open it for one-click install.
- **CLI (`.zip`):** download and extract `poe2-guide-check-<version>-win32.zip` from [Releases](https://github.com/lurio84/poe2-guide-check/releases), into a new, empty folder (the archive has no top-level folder), then double-click `poe2gc.cmd`. A window asks for the guide's Path of Building code or pobb.in link (or drag its `.build` file onto the window), then your character's (poe.ninja: your character, the copy icon next to "Import code for Path of Building"), then to pick a preset (just press Enter for the default). The report opens in your browser and is also saved in a `reports` folder next to `poe2gc.cmd`. A comparison takes up to a minute, while Path of Building 2 runs. If a code or link cannot be read, the window says why and asks for that one again. The command line described in [CLI](#cli) is optional.

### Other MCP clients

The `.zip` also contains the stdio MCP server. Extract it and point your client at `<extract dir>\poe2gc-mcp.cmd`; the launcher uses the bundled Node.js and the `runtime` folder next to it. The snippets below follow each client's own docs; replace `C:\tools\poe2gc` with your extract directory (in JSON, backslashes are doubled).

- **Claude Code** ([docs](https://code.claude.com/docs/en/mcp)):

  ```cmd
  claude mcp add --transport stdio poe2gc -- C:\tools\poe2gc\poe2gc-mcp.cmd
  ```

- **Cursor** ([docs](https://cursor.com/docs/mcp), which currently redirects to `docs.grok.com/build/agents-window/mcp`), `~/.cursor/mcp.json` or `.cursor/mcp.json`:

  ```json
  {
    "mcpServers": {
      "poe2gc": { "type": "stdio", "command": "C:\\tools\\poe2gc\\poe2gc-mcp.cmd" }
    }
  }
  ```

- **VS Code (Copilot agent mode)** ([docs](https://code.visualstudio.com/docs/agents/reference/mcp-configuration)), `.vscode/mcp.json`:

  ```json
  {
    "servers": {
      "poe2gc": { "type": "stdio", "command": "C:\\tools\\poe2gc\\poe2gc-mcp.cmd" }
    }
  }
  ```

- **OpenAI Codex CLI** ([docs](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)), `~/.codex/config.toml`:

  ```toml
  [mcp_servers.poe2gc]
  command = 'C:\tools\poe2gc\poe2gc-mcp.cmd'
  tool_timeout_sec = 300
  ```

  Codex stops a tool call after 60 seconds by default, and a comparison can take longer on a slow PC; the last line raises that limit.

- **Gemini CLI** ([docs](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md)), `~/.gemini/settings.json`:

  ```json
  {
    "mcpServers": {
      "poe2gc": { "command": "C:\\tools\\poe2gc\\poe2gc-mcp.cmd" }
    }
  }
  ```

- **opencode** ([docs](https://opencode.ai/docs/mcp-servers/)), from your project folder (add `--global` for every project):

  ```cmd
  opencode mcp add poe2gc -- C:\tools\poe2gc\poe2gc-mcp.cmd
  ```

  This writes `"mcp": { "servers": { "poe2gc": { "type": "local", "command": ["C:\\tools\\poe2gc\\poe2gc-mcp.cmd"] } } }` to `opencode.json`; check it with `opencode mcp list`.

- **Google Antigravity** ([docs](https://antigravity.google/docs/mcp)), `~/.gemini/config/mcp_config.json` or `<workspace>/.agents/mcp_config.json`:

  ```json
  {
    "mcpServers": {
      "poe2gc": { "command": "C:\\tools\\poe2gc\\poe2gc-mcp.cmd" }
    }
  }
  ```

- **Zed** ([docs](https://zed.dev/docs/ai/mcp)), in Zed's `settings.json`:

  ```json
  {
    "context_servers": {
      "poe2gc": { "command": "C:\\tools\\poe2gc\\poe2gc-mcp.cmd", "args": [] }
    }
  }
  ```

**ChatGPT:** OpenAI's developer-mode documentation lists only "SSE and streaming HTTP" as supported MCP protocols and asks for a server URL, so a local stdio server like this one is not documented as usable from ChatGPT. Use the CLI instead.

These snippets were written from the docs and have not been tested in every client; the Claude Code and opencode commands (opencode 2.4.3, `opencode mcp list` shows it connected) and the launcher itself (MCP `initialize` and `tools/list` over stdio) were tested.

## CLI

Advanced use; most people only need the double-click flow above (running `poe2gc.cmd` with no arguments in a terminal starts the same guided mode).

Compare two PoB2 share-code text files (or raw PoB2 XML files) directly without an LLM. Either argument can also be a pobb.in link (`https://pobb.in/<id>`), and the MCP tool `compare_builds` accepts links in place of codes. `<guide>` can also be a `.build` file (the MCP tool takes its text).

In PowerShell (the default Windows terminal) type `.\poe2gc.cmd`; in Command Prompt `poe2gc.cmd` works as is.

```cmd
poe2gc.cmd <guide> <mine> [--preset <name>] [--out <dir>] [--main-skill <name>] [--guide-tree <set>] [--guide-skills <set>] [--guide-items <set>] [--guide-config <set>]
```

Options:
- `--preset <name>`: `pinnacle-boss` (default), `mapping`, or `none` (each build's loaded config)
- `--out <dir>`: output directory for `report.md`, `report.json` and `report.html` (default: `<temp>/poe2gc`)
- `--main-skill <name>`: which of your skills to compare on. By default it is the one your code was saved with, which may not be the one you play. The start of the name is enough when only one skill begins that way; an unknown name lists your skills. In the browser app, pick it under "Main skill", below your code or above the report. The report tells you when the guide's main skill is another one that you also have.
- `--version`: show the version of this tool and of Path of Building 2 (`-h` lists the options)
- `--guide-tree <set>`, `--guide-skills <set>`, `--guide-items <set>`, `--guide-config <set>`: which of the guide's passive trees, skill sets, item sets or config sets to compare, for guides that keep several stages (leveling, endgame) in one code. Give the set's id (for the tree, its position: 1, 2, ...) or its title (case-insensitive). A kind left out uses the guide's active set; an unknown or ambiguous value is an error that lists the guide's sets. When the guide has several sets, the report names the compared stage and lists the sets with the compared one marked.

If an error message is not enough, set the environment variable `POE2GC_DEBUG=1` to print its full detail, folders on your PC included (check it before you paste it anywhere public).

The MCP tool `compare_builds` takes `--main-skill` as `main_skill`, and the guide's sets as an optional `guideSets` object (`{ "tree": "2", "items": "Endgame" }`, keys `tree`, `skills`, `items`, `config`).

From a source checkout:

```sh
npm run cli -- tests/fixtures/F4/guide.txt tests/fixtures/F4/user.txt --preset pinnacle-boss --out ./out
```

The command writes `report.md`, `report.json` and `report.html` (a self-contained page with the same facts) and prints the three paths to stdout. Open `report.html` in a browser. Nothing is printed while Path of Building 2 runs (up to a minute), so the command can look stuck at first.

`report.html` shows game art (items, gems, passives). The art ships with the tool in `assets/art/` and is embedded into the page, so generating or opening a report makes no network request. The browser version downloads the pictures from its own site while it makes the report; the file you download from it makes no request either.

## Supported game patch

Path of Exile 2 1.0 (passive tree `1_0`), calculated with Path of Building 2 v0.28.1 (commit `60e8e7c4` in `pins.json`). Early Access (0.x) builds are refused. The download also holds the 0.5 tree data, only so that 1.0 guides that still carry an old levelling tree can be opened.

## Privacy

- **Browser version:** the comparison runs in your browser. Your codes never leave the page: they are not sent to any server, stored or put in the page address. The report's pictures are downloaded one by one, so GitHub, which hosts the site, can see some gem, item and passive names from the builds, but never the codes. Your browser keeps those pictures and the engine's files in its cache for your next visit, until you clear it. An anonymous visit counter (GoatCounter, no cookies) records page views (with the referring site's domain, or the word `reddit` when you come from a link in our own Reddit posts; GoatCounter also sees your country and browser, as any website does) and, for reports, whether one started, finished, failed (and the error type), was cancelled or was left by closing the page (and at which of its four steps), the preset, downloads and your answer to "Was this useful?" (Yes or No and, for No, which of three fixed reasons you pick). It also records why the form refused a code (one of eight fixed reasons, such as a link, a code cut short or an Early Access guide) and that the app was opened on a phone or tablet. Each of these is a fixed name; never your codes, anything read from them or error text.
- **CLI and MCP server:** no network calls at runtime, except fetching a pobb.in build when you pass a pobb.in link (see Limits).
- No `POESESSID`, OAuth, or account login.
- PoB2 share codes are decoded and evaluated locally on your machine.
- Default report paths:
  - **CLI:** `report.md`, `report.json` and `report.html` in `<temp>/poe2gc` (`%TEMP%\poe2gc` on Windows), or the directory passed to `--out`.
  - **MCP server:** `<hash>.md`, `<hash>.json` and `<hash>.html` (16-character SHA-256 prefix of the inputs) in `<temp>/poe2gc` (`%TEMP%\poe2gc` on Windows).
- With an AI chat (the MCP server in a client such as Claude Desktop, or an assistant that runs the command line for you), what you paste in the chat, build codes and guide text included, and the summary it gets back go to that chat's provider as part of your conversation.

## Limits

Every report (Markdown and JSON) also carries a short Limits block listing what is not measured (leech, regeneration, movement speed, unmodelled mechanics).

- **`not measured` rows:** the report's Checklist marks differences that neither PoB2's Compare nor the mutate/restore loop measures, along with the reason (such as `swap-slot`, `ambiguous-replacement`, `group-merged`, `granted`, `main-group`, user-only passive tree paths, or `other`). They remain listed so differences are not silently dropped.
- **pobb.in links:** pobb.in links are fetched from pobb.in when you pass one (one request per link, to its public `/raw` URL); nothing else goes online. Links to other sites are refused: paste the Path of Building code instead.
- **Unmodelled mechanics:** all numbers come from the pinned Path of Building 2 engine. Skills, Spirit effects, or situational mechanics that PoB2 does not model (or evaluates as 0%) cannot be measured accurately here.
- **Weapon and off-hand pairs:** which two hands can be held together is decided by Path of Building 2. It allows some pairs the game's own item text forbids (two sceptres; a claw with anything but a claw; a spear or a flail with another one-handed martial weapon), so a change to one of those pairs can be measured here although the game refuses it.
- **Main skill only:** damage is measured for the main skill only, as Path of Building's sidebar shows it; other skills, including triggered and item-granted ones, are not counted, so a change that only affects them reads +0.0 %. The exception is Full DPS: when your code and the guide's tick the same skills for it, their total is compared.
- **Weapon sets:** when your main skill can be used from either set, each build's DPS is read in the set where it does more, and the report says so when that is not the set the code was saved on.
- **One change at a time:** each number is that change alone, so they don't add up.
- **Level and attribute requirements:** Path of Building ignores them, so the numbers do too; the report names what you lack next to the number.
- **Newer game versions:** gems and items the pinned PoB2 does not recognise (for example after a game patch renames them) are listed in a warning at the top of the report; numbers involving them are missing or wrong.
- **Newer passive trees:** a build on a passive tree version newer than the pinned Path of Building 2 knows is refused until a later release of this tool pins one that has it.
- **Early Access builds:** only Path of Exile 2 1.0 builds are compared. A build whose compared passive tree is an Early Access (0.x) one, guide or yours, is refused with a message that says which one (a guide may keep older trees as other tree sets). Use a version of the guide made for 1.0, or import your character again in Path of Building 2 and copy the new code.
- **Third weapon set (1.0):** with a third weapon set (Master at Arms "Manifold Master"), set 3 is measured only when both builds use their main skill only there. Otherwise its items and passives are listed but not measured. A pair where just one main skill is used only in set 3, or a build saved with set 3 active, is refused for now.
- **Average-hit skills:** when Path of Building shows your main skill's "Average Damage" or "Average Hit" instead of a DPS line (for example Liberator's Chariot or Engage), the report measures that average hit per use. Attack or cast speed is not part of it, so a speed-only change reads +0.0 %.
- **Quest rewards:** quest rewards are passive tree nodes of the 1.0 tree. Under `pinnacle-boss` and `mapping`, both builds get the fixed quest rewards; choice rewards (tattoos, Venom Draught and the like) stay as each build has them, and a difference there is listed but not measured. With preset `none`, a code saved by an older Path of Building can lose its quest rewards when it is loaded; the report then says which.
- **Charge-consuming skills:** when a build ticks charge use in its configuration, Path of Building assumes maximum charges on every use (for example Eviscerate with Frenzy charges), so DPS depends on how the build actually generates them.
- **Codes exported from poe.ninja:** a character code exported from poe.ninja carries the character's allocated passives (quest rewards included on 1.0 trees), but its condition toggles (for example enemy bleeding, chilled or ignited, crit recently, nearby enemies) are set by the export, not by the player. Ranked differences under the `pinnacle-boss` and `mapping` presets do not use them (those presets apply the tool's own rules). They do drive the "Guide's own settings" profile when the guide itself is a poe.ninja export, and both builds' config under `--preset none`.

## Something wrong or unclear?

[Report a problem](https://github.com/lurio84/poe2-guide-check/issues/new?template=bug.yml) or [ask a question](https://github.com/lurio84/poe2-guide-check/discussions). Both need a free GitHub account, and what you post there is public.

## How it compares to other tools

- **PoB2's built-in Compare:** runs in the PoB2 GUI, omits differences it cannot evaluate (such as weapon swap slots, same-name items, and zero-impact rows), and does not trace config provenance or ground results in guide text.
- **poe2brain:** MCP server providing two-slot comparison, a config-inflation audit, a 3-scenario what-if, and an HTML card of top upgrades per Divine.
- **Savecraft:** hosted MCP service that compares your live character against a guide's link, with gear and socket differences and tree audits ranked by calc deltas.
- **poe2-build-companion:** compares a target build with your gear slot by slot and labels found items better, worse or a trade-off.
- **pob4agents:** headless PoB2 CLI.
- **poe2-guide-check:** local guide-vs-character comparison ranked by impact on your build, with a verdict per difference (such as adopt, worth trying or keep yours), grounded in the guide text you supply, explicit reporting of differences PoB2's Compare leaves unmeasured, and per-build config provenance.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, test gates, and contribution rules. The full specification is in [SPEC.md](SPEC.md).

## License

MIT. Path of Building Community (PoE2) and LuaJIT are fetched at build time from the commits pinned in `pins.json` and are not committed to this repository; release archives bundle them with their notices in `THIRD_PARTY_NOTICES.md`.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

Item, gem and passive art © Grinding Gear Games, used in a free non-commercial tool.

If the tool helps you, you can support it on [Ko-fi](https://ko-fi.com/lurio84).
