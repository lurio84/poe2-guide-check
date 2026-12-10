#!/usr/bin/env node
// Web e2e: node packaging/web/e2e.mjs <baseUrl> <guide.txt> <mine.txt> <cli-report.html>
// Posts the two codes, polls until done, requires the HTML to equal the CLI's report.html (R-21).
import { readFileSync } from "node:fs";

const [base, guideFile, mineFile, cliHtml] = process.argv.slice(2);
if (!cliHtml) {
	console.error(
		"usage: e2e.mjs <baseUrl> <guide.txt> <mine.txt> <cli-report.html>",
	);
	process.exit(2);
}
const guide = readFileSync(guideFile, "utf8").trim();
const mine = readFileSync(mineFile, "utf8").trim();
const fail = (m) => {
	console.error(`e2e: FAIL: ${m}`);
	process.exit(1);
};
const json = { "Content-Type": "application/json" };
const body = JSON.stringify({ guide, mine, preset: "pinnacle-boss" });

const health = await fetch(`${base}/api/health`);
if (!health.ok) fail(`health ${health.status}`);

// R-27 with WEB_MISSING_IP=reject: no CF-Connecting-IP, no job.
const noIp = await fetch(`${base}/api/report`, {
	method: "POST",
	headers: json,
	body,
});
if (noIp.status !== 400)
	fail(`request without CF-Connecting-IP gave ${noIp.status}, want 400`);

const t0 = Date.now();
const sub = await fetch(`${base}/api/report`, {
	method: "POST",
	headers: { ...json, "CF-Connecting-IP": "203.0.113.7" },
	body,
});
if (sub.status !== 202) fail(`submit gave ${sub.status}`);
const { job } = await sub.json();
let html;
while (Date.now() - t0 < 300_000) {
	const r = await fetch(`${base}/api/report/${job}`);
	if (
		r.status === 200 &&
		(r.headers.get("content-type") ?? "").startsWith("text/html")
	) {
		html = await r.text();
		break;
	}
	if (r.status !== 200) fail(`poll gave ${r.status}`);
	await new Promise((res) => setTimeout(res, 1000));
}
if (html === undefined) fail("timed out after 300 s");
const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`e2e: F1 done in ${secs} s, ${html.length} chars`);
const cli = readFileSync(cliHtml, "utf8");
if (html !== cli)
	fail(
		`HTML differs from the CLI's (web ${html.length} chars, cli ${cli.length})`,
	);
console.log("e2e: OK, web HTML equals the CLI's report.html");
