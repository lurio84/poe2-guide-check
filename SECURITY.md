# Security Policy

## Reporting a vulnerability

Please report security issues privately using GitHub's private vulnerability reporting:

https://github.com/lurio84/poe2-guide-check/security/advisories/new

Do not open a public issue for a suspected security vulnerability. Include steps to reproduce, the affected version or commit, and any input files needed to trigger the issue.

## Scope

`poe2-guide-check` is a local tool (Windows) with no hosted service, no runtime network requests, and no Path of Exile account authentication or `POESESSID` handling.

The MCP server and CLI decode untrusted Path of Building 2 share codes (base64 and zlib-compressed XML), run the pinned headless Path of Building 2 LuaJIT engine locally, and write Markdown and JSON reports to disk (`<temp>/poe2gc` by default, or the `--out` directory for the CLI).

**In scope:**
- Arbitrary code execution, Lua host/process escape, or command injection triggered by crafted PoB2 share codes or CLI arguments.
- Arbitrary file read, overwrite, or path traversal when decoding inputs or writing reports.
- Packaging or release-script issues affecting the distributed `.mcpb` or `.zip` archives.

**Out of scope:**
- Vulnerabilities in upstream Path of Building 2, LuaJIT, Node.js, or MCP clients (report those to the respective upstream projects unless specifically caused by our wrapper).
- Data you choose to send to a third-party LLM provider through your MCP client.
