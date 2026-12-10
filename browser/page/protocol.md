# Page <-> worker protocol

The page (`index.html`) starts a dedicated Web Worker (`engine-worker.js`, or `mock-worker.js` with `?mock=1`) and talks to it with `postMessage`. The worker is reused across runs (assets and booted engine stay loaded); the page terminates it on cancel, on failure, and when a `result` carries `recycle:true` (or an `error` lacks `reusable:true`). Cancel = the page calls `worker.terminate()` (it also sends `cancel` first, as a courtesy).

## main -> worker
- `{type:"run", guide:string, user:string, preset:"pinnacle-boss"|"mapping"|"none"}`: `guide` and `user` are PoB2 share codes (whitespace stripped).
- `{type:"cancel"}`

## worker -> main
- `{type:"progress", stage:"download"|"boot"|"load"|"measure"|"render", done:number, total:number, label?:string, step?:"candidates"|"power"|"loop", units?:number}`: `done/total` counts bytes (download), boot steps, loaded builds, or measure ticks (the measure `total` can grow when a `loop` pass starts). Optional `step` (measure stage only) marks the start of a long engine step: `candidates` (listing the differences), `power` (`units` = measure ticks ahead), `loop` (one opaque pass over `units` differences; a run usually has two). The page does not map stages to fixed slices: it estimates the share of the run's time that is done from these events plus per-step durations measured on fixture F1, and creeps on smoothly between events (never backwards, never 100% before `result`). With `label` the page shows it as the step line; otherwise it shows a plain-English step name.
- `{type:"result", html:string, json?:object, peakMemoryBytes?:number}`: the full report page; shown in `<iframe sandbox="allow-scripts" srcdoc>` (no same-origin). Optional `json` is the structured report JSON (same shape as CLI `report.json`); optional `memoryBytes` (current wasm heap), `runsServed` and `recycle` (worker asks to be replaced after 8 runs or 1.5 GiB) accompany it; optional `peakMemoryBytes` is the peak WebAssembly linear memory observed (`Module.HEAP8.buffer.byteLength` max).
- `{type:"error", code:string, message:string}`: `code` is one of `bad_code`, `bad_request`, `bad_set`, `unsupported_tree`, `timeout`, `too_heavy`, `download`, `unsupported_browser`, `internal` (unknown codes show as `internal`); `message` is shown as a detail line.
