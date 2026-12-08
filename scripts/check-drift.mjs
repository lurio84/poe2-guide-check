#!/usr/bin/env node
// Spec-drift check (CI): every R-xx in SPEC.md has a features.json entry and at least one test
// whose name carries "[R-xx]", and features.json lists no ID that SPEC.md lacks.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ID = /\bR-\d{2}[a-z]?\b/g;
if (!existsSync("SPEC.md")) {
	console.log("check-drift: SPEC.md not present yet, skipped");
	process.exit(0);
}
const specIds = new Set(
	readFileSync("SPEC.md", "utf8")
		.split(/\r?\n/)
		.filter((l) => /^\|\s*R-\d{2}[a-z]?\s*\|/.test(l))
		.map((l) => l.match(ID)?.[0])
		.filter(Boolean),
);
const featureIds = new Set(
	JSON.parse(readFileSync("features.json", "utf8")).ids,
);

function walk(dir) {
	return readdirSync(dir).flatMap((n) => {
		const p = join(dir, n);
		return statSync(p).isDirectory()
			? walk(p)
			: p.endsWith(".test.ts")
				? [p]
				: [];
	});
}
const tested = new Set();
for (const f of walk("tests")) {
	for (const m of readFileSync(f, "utf8").matchAll(/\[(R-\d{2}[a-z]?)\]/g))
		tested.add(m[1]);
}
const problems = [];
for (const id of specIds) {
	if (!featureIds.has(id))
		problems.push(`${id}: in SPEC.md, missing from features.json`);
	if (!tested.has(id)) problems.push(`${id}: no test named "[${id}] ..."`);
}
for (const id of featureIds)
	if (!specIds.has(id))
		problems.push(`${id}: in features.json, not in SPEC.md`);
if (problems.length) {
	console.error("check-drift: FAIL");
	for (const p of problems) console.error(`  ${p}`);
	process.exit(1);
}
console.log(`check-drift: OK (${specIds.size} IDs)`);
