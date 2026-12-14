// MOCK engine worker: speaks the protocol in protocol.md, returns a pre-rendered sample report.
let cancelled = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (m) => self.postMessage(m);

// R-32d: a guide that is the text of a .build file (a JSON object) is accepted like a code and
// gets the sample result; a .build as the character, or JSON that is not an object, is refused.
function isJsonObject(text) {
	const t = String(text)
		.replace(/^\uFEFF/, "")
		.trim();
	if (!t.startsWith("{")) return false;
	try {
		const j = JSON.parse(t);
		return typeof j === "object" && j !== null && !Array.isArray(j);
	} catch {
		return false;
	}
}

function refusal(m) {
	if (isJsonObject(m.user)) {
		return "Your character must be a Path of Building code, XML or pobb.in link; a game .build file is only accepted as the guide.";
	}
	return "";
}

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
	if (m.type === "run") {
		const why = refusal(m);
		if (why)
			post({
				type: "error",
				code: "bad_request",
				message: why,
				reusable: true,
			});
		else run();
	} else if (m.type === "cancel") cancelled = true;
};
