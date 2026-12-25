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

// R-19: every code guide gets this list, a .build file none (one set of each kind). Same shape as
// the real worker's answer; "Levelling" has an Early Access tree and the loose item set needs "each".
const KINDS = ["tree", "skills", "items", "config"];
const same = (id) => Object.fromEntries(KINDS.map((k) => [k, id]));
const named = (names) =>
	names.map((name, i) => ({ id: String(i + 1), name, earlyAccess: false }));
const NAMES = ["Early maps", "Levelling", "Endgame"];
const STAGES = {
	saved: same("1"),
	stages: NAMES.map((name, i) => ({
		name,
		sets: same(String(i + 1)),
		saved: i === 0,
		earlyAccess: i === 1,
	})),
	kinds: KINDS.map((kind) => ({
		kind,
		sets: named(kind === "items" ? [...NAMES, "Budget gear"] : NAMES).map(
			(s) => ({ ...s, earlyAccess: kind === "tree" && s.id === "2" }),
		),
	})),
	pickEach: true,
};

// R-17w: every character's code gets these, and a report the longer list of Path of Building.
const SKILLS = {
	names: ["Sunder", "Earthshatter", "Seismic Cry"],
	saved: "Sunder",
};
function reportSkills(picked) {
	const main = picked ?? SKILLS.saved;
	const names = ["Earthshatter", "Sunder", "Magma Spray", "Seismic Cry"];
	const group = (name) => names.indexOf(name) + 1;
	return {
		playerSkills: names.map((name) => ({
			group: group(name),
			skill: 1,
			name,
			...(name === main ? { main: true } : {}),
		})),
		...(picked
			? {
					mainSkillChoice: {
						group: group(picked),
						name: picked,
						saved: { group: group(SKILLS.saved), name: SKILLS.saved },
					},
				}
			: {}),
	};
}

/** [code, message] when the run is refused, else null. */
function refusal(m) {
	if (isJsonObject(m.user)) {
		return [
			"bad_request",
			"Your character must be a Path of Building code (from poe.ninja or Path of Building 2); a game .build file is only accepted as the guide.",
		];
	}
	for (const [kind, id] of Object.entries(m.guideSets ?? {})) {
		const known = STAGES.kinds.find((k) => k.kind === kind)?.sets ?? [];
		if (!known.some((s) => s.id === id))
			return ["bad_set", `No guide ${kind} set matches "${id}".`];
	}
	return null;
}

async function run(mainSkill) {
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
		if (!cancelled)
			post({ type: "result", html, json: reportSkills(mainSkill) });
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
	if (m.type === "stages") {
		const stages = isJsonObject(m.guide) ? null : STAGES;
		post({ type: "stages", id: m.id, stages });
	} else if (m.type === "skills")
		post({ type: "skills", id: m.id, skills: SKILLS });
	else if (m.type === "run") {
		const no = refusal(m);
		if (no)
			post({ type: "error", code: no[0], message: no[1], reusable: true });
		else run(m.mainSkill);
	} else if (m.type === "cancel") cancelled = true;
};
