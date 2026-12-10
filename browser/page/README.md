# Browser page (static, no backend)

`index.html` computes the report in the user's browser through a Web Worker. Protocol: see `protocol.md`.

- `index.html?mock=1` uses `mock-worker.js` (fake progress, returns `sample-report.html`, generated with the CLI from `tests/fixtures/F1`, preset `pinnacle-boss`).
- Without the flag it loads `engine-worker.js` (the real engine, built separately).
- Serve over http (file:// blocks workers): `npx http-server browser/page -p 9190 -c-1` (`-c-1` turns off http-server's default 1-hour caching, which otherwise keeps serving an older `index.html` after a rebuild), then open `http://localhost:9190/?mock=1`.
- No network calls besides same-origin files; no analytics. A CSP meta tag enforces it.
