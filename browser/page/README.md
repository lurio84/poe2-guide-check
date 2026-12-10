# Browser page (static, no backend)

`index.html` computes the report in the user's browser through a Web Worker. Protocol: see `protocol.md`.

- `index.html?mock=1` uses `mock-worker.js` (fake progress, returns `sample-report.html`, generated with the CLI from `tests/fixtures/F1`, preset `pinnacle-boss`).
- Without the flag it loads `engine-worker.js` (the real engine, built separately).
- Serve over http (file:// blocks workers): `npx http-server browser/page -p 9190`, then open `http://localhost:9190/?mock=1`.
- No network calls besides same-origin files; no analytics. A CSP meta tag enforces it.
