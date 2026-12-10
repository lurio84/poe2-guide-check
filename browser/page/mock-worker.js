// MOCK engine worker: speaks the protocol in protocol.md, returns a pre-rendered sample report.
let cancelled = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (m) => self.postMessage(m);

async function run() {
	cancelled = false;
	for (let i = 0; i <= 10 && !cancelled; i++) {
		post({ type: "progress", stage: "download", done: i, total: 10 });
		await sleep(120);
	}
	for (let i = 0; i <= 5 && !cancelled; i++) {
		post({ type: "progress", stage: "boot", done: i, total: 5 });
		await sleep(100);
	}
	for (let i = 0; i <= 2 && !cancelled; i++) {
		post({ type: "progress", stage: "load", done: i, total: 2 });
		await sleep(150);
	}
	for (let i = 0; i <= 40 && !cancelled; i++) {
		post({ type: "progress", stage: "measure", done: i, total: 40 });
		await sleep(100);
	}
	if (cancelled) return;
	post({ type: "progress", stage: "render", done: 0, total: 1 });
	try {
		const r = await fetch(new URL("sample-report.html", self.location.href));
		if (!r.ok) throw new Error(`HTTP ${r.status}`);
		const html = await r.text();
		if (!cancelled) post({ type: "result", html });
	} catch (e) {
		post({
			type: "error",
			code: "internal",
			message: String(e?.message || e),
		});
	}
}

self.onmessage = (ev) => {
	const m = ev.data || {};
	if (m.type === "run") run();
	else if (m.type === "cancel") cancelled = true;
};
