import { describe, expect, test } from "vitest";
import {
	BrowserWasmEngineHost,
	type EmscriptenModule,
} from "../../browser/worker/browser-wasm-host.ts";
import { errorCode } from "../../browser/worker/run-errors.ts";

// R-38 (spec/R-38.md), memory: Path of Building catches errors, so an engine that ran out of memory
// can still answer. The engine here is a stand-in that answers every call; `spent(call)` says whether
// memory had run out by then. The heap itself: browser/scripts/parity.mjs and app-failures.mjs.

function hostOf(spent: (call: number) => boolean) {
	let call = 0;
	let sent = "";
	const mod: EmscriptenModule = {
		FS: { mkdirTree: () => {}, writeFile: () => {} },
		HEAP8: new Int8Array(8),
		HEAPU8: new Uint8Array(8),
		lengthBytesUTF8: (text: string) => text.length,
		stringToUTF8: (text: string) => {
			sent = text;
		},
		ccall: () => {
			mod.outOfMemory = spent(call);
			return 0;
		},
		_malloc: () => 8,
		_free: () => {},
		_wasm_engine_send_line: () => {
			call += 1;
			mod.outOfMemory = spent(call);
			const { id } = JSON.parse(sent);
			mod.onProtoStdout?.(`${JSON.stringify({ id, result: { ok: true } })}\n`);
			return 0;
		},
		_wasm_engine_destroy: () => {},
	} as unknown as EmscriptenModule;
	return new BrowserWasmEngineHost({
		createLuaEngine: async () => mod,
		wasmBinary: new Uint8Array(),
		vfsEntries: [],
	});
}
const failure = (run: Promise<unknown>) =>
	run.then(
		() => "answered",
		(err) => errorCode(err),
	);

describe("R-38 out of memory", () => {
	test("[R-38] an answer given after memory ran out is not used", async () => {
		const host = hostOf((call) => call === 2);
		await host.boot();
		expect(await failure(host.call("stats"))).toBe("answered");
		expect(await failure(host.call("stats"))).toBe("too_heavy");
		expect(host.isAlive).toBe(false);
	});

	test("[R-38] nor is an engine that ran out of memory while it started", async () => {
		expect(await failure(hostOf(() => true).boot())).toBe("too_heavy");
	});
});
