#!/usr/bin/env node
// Smoke: pins match, the engine host starts, stdout carries only protocol, Inflate round-trips.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const rt = process.env.POE2GC_RUNTIME ?? join(root, "runtime");
const pins = JSON.parse(readFileSync(join(root, "pins.json"), "utf8"));
const fail = (m) => {
	console.error(`smoke: FAIL: ${m}`);
	process.exit(1);
};
const exe = join(
	rt,
	"bin",
	process.platform === "win32" ? "luajit.exe" : "luajit",
);
if (!existsSync(exe)) fail(`${exe} missing; run init.ps1`);
const pob2Dir = join(rt, "pob2");
const pinFile = join(pob2Dir, "PIN");
let head;
if (existsSync(join(pob2Dir, ".git"))) {
	head = execFileSync("git", ["-C", pob2Dir, "rev-parse", "HEAD"], {
		encoding: "utf8",
	}).trim();
} else if (existsSync(pinFile)) {
	head = readFileSync(pinFile, "utf8").trim();
} else {
	fail(`${pinFile} missing (no .git in ${pob2Dir})`);
}
if (!head.startsWith(pins.pob2.commit))
	fail(`PoB2 at ${head}, pinned ${pins.pob2.commit}`);

const stamp = join(rt, "bin", "luajit.commit");
const built = existsSync(stamp) ? readFileSync(stamp, "utf8").trim() : "";
if (built !== pins.luajit.commit)
	fail(
		`luajit.exe built from "${built}", pinned ${pins.luajit.commit}; run init.ps1`,
	);

const reqs = [
	{ jsonrpc: "2.0", id: 1, method: "ping" },
	{ jsonrpc: "2.0", id: 2, method: "selftest" },
	{ jsonrpc: "2.0", id: 3, method: "shutdown" },
];
const stagedBridge = join(rt, "lua", "bridge.lua");
const bridge = existsSync(stagedBridge)
	? stagedBridge
	: join(root, "lua", "bridge.lua");
const r = spawnSync(exe, [bridge, pob2Dir, join(rt, "bin")], {
	cwd: join(rt, "pob2", "src"),
	input: `${reqs.map((x) => JSON.stringify(x)).join("\n")}\n`,
	encoding: "utf8",
	timeout: 120_000,
});
if (r.status !== 0) fail(`bridge exit ${r.status}\n${r.stderr.slice(-2000)}`);
const lines = r.stdout.split("\n").filter(Boolean);
let parsed;
try {
	parsed = lines.map((l) => JSON.parse(l));
} catch {
	fail(`non-protocol stdout:\n${r.stdout.slice(0, 500)}`);
}
if (parsed.length !== 3) fail(`expected 3 responses, got ${parsed.length}`);
if (parsed[1].result?.inflateRoundTrip !== true)
	fail(`Inflate round-trip: ${JSON.stringify(parsed[1])}`);
console.log(
	`smoke: OK (PoB2 ${head.slice(0, 7)}, LuaJIT ${built}, host up, stdout clean, Inflate OK)`,
);
