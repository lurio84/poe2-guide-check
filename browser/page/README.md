# Browser page (static, no backend)

`index.html` computes the report in the user's browser through a Web Worker. Protocol: see `protocol.md`.

- `index.html?mock=1` uses `mock-worker.js` (fake progress, returns `sample-report.html`, generated with the CLI from `tests/fixtures/F5` (1.0 passive trees), preset `pinnacle-boss`).
- Without the flag it loads `engine-worker.js` (the real engine, built separately).
- Serve over http (file:// blocks workers): `npx http-server browser/page -p 9190 -c-1` (`-c-1` turns off http-server's default 1-hour caching, which otherwise keeps serving an older `index.html` after a rebuild), then open `http://localhost:9190/?mock=1`.
- No network calls besides same-origin files and, on the live site only, the GoatCounter visit counter (`count()` in `index.html`: fixed paths and event names, among them the answer to "Was this useful?" and its reason, the step at which a run was cancelled or left, and why a code was refused, plus the referring site's origin on page views). A CSP meta tag enforces it. The same-origin files include one picture per gem, item and passive of the report (`art/`), so the host (GitHub) can see those names; the worker keeps every file it fetched in Cache Storage (`poe2gc-assets-<hash>`). The codes are never sent or stored.
- `node browser/scripts/app-flow.mjs` clicks through the built app (`browser/dist/app`) in headless Chromium: stage and main skill pickers, feedback, refused builds. `node browser/scripts/app-failures.mjs` breaks one thing at a time (downloads, memory, connection, time) and checks the card, the counted name and what is kept (spec/R-38.md).
- `licenses.txt` is written by `build-app.mjs` (texts in `browser/licenses/`, the vendor folders and the runtime) and must be published with the app.
- Cache-busting: `build-app.mjs` rewrites the built `index.html` to load `engine-worker.js?v=<hash of the built worker>`. The worker embeds the asset hash and fetches the wasm engine, data pack and art manifest/files with `?v=<asset hash>`, so any rebuild that changes a byte gets new URLs and an old worker never meets a new engine. `index.html` keeps its fixed URL.
