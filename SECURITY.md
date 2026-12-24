# Security Policy

## Reporting a vulnerability

Please report security issues privately using GitHub's private vulnerability reporting:

https://github.com/lurio84/poe2-guide-check/security/advisories/new

Do not open a public issue for a suspected security vulnerability. Include steps to reproduce, the affected version or commit, and any input files needed to trigger the issue.

## Scope

`poe2-guide-check` is a local tool (Windows) and a static web app on GitHub Pages that runs the same engine in the visitor's browser. No server of ours receives builds, and there is no Path of Exile account authentication or `POESESSID` handling. The local tool makes no runtime network requests, except fetching a pobb.in link you pass to it; the web app loads its own files and an anonymous visit counter (see Privacy in `README.md`).

Both decode untrusted Path of Building 2 share codes (base64 and zlib-compressed XML) and game `.build` files (JSON), run the pinned Path of Building 2 engine on them and produce Markdown, JSON and HTML reports. The web app does it all in the page. The local tool runs a headless LuaJIT process and writes the reports to disk: `<temp>/poe2gc` by default, the `--out` directory for the CLI, or a `reports` folder next to `poe2gc.cmd` for its guided window.

**In scope:**
- Arbitrary code execution, Lua host/process escape, or command injection triggered by crafted PoB2 share codes, `.build` files or CLI arguments.
- Script injection in the web app or in an HTML report through a crafted build.
- Arbitrary file read, overwrite, or path traversal when decoding inputs or writing reports.
- Packaging or release-script issues affecting the distributed `.mcpb` or `.zip` archives.

**Out of scope:**
- Vulnerabilities in upstream Path of Building 2, LuaJIT, Node.js, or MCP clients (report those to the respective upstream projects unless specifically caused by our wrapper).
- Data you choose to send to a third-party LLM provider through your MCP client.
