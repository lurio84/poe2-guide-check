import { describe, expect, test } from "vitest";
import {
	BrowserWasmEngineHost,
	type EmscriptenModule,
} from "../../browser/worker/browser-wasm-host.ts";
import { errorCode } from "../../browser/worker/run-errors.ts";

// R-38 (spec/R-38.md), memory: Path of Building catches errors, so an engine that ran out of memory
// can still answer. The engine here is a stand-in that answers every call; `spent(call)` says whether
// memory had run out by then. The heap itself: browser/scripts/parity.mjs and app-failures.mjs.

function hostOf(spent: (call: number) => boolean, aborts = false) {
	let call = 0;
	let sent = "";
	let starts = 0;
	const mod: EmscriptenModule = {
		FS: { mkdirTree: () => {}, writeFile: () => {} },
		HEAP8: new Int8Array(8),
		HEAPU8: new Uint8Array(8),
		lengthBytesUTF8: (text: string) => text.length,
		stringToUTF8: (text: string) => {
			sent = text;
		},
		ccall: () => {
			mod.outOfMemory = starts === 1 && spent(call);
			return 0;
		},
		_malloc: () => 8,
		_free: () => {},
		_wasm_engine_send_line: () => {
			call += 1;
			mod.outOfMemory = starts === 1 && spent(call);
			if (aborts && mod.outOfMemory)
				throw new Error("Aborted(). Build with -sASSERTIONS for more info.");
			const { id } = JSON.parse(sent);
			// a second engine knows nothing of what the first one did
			const answer =
				starts > 1
					? { error: { code: -32000, message: "unknown token 12" } }
					: { result: { ok: true } };
			mod.onProtoStdout?.(`${JSON.stringify({ id, ...answer })}\n`);
			return 0;
		},
		_wasm_engine_destroy: () => {},
	} as unknown as EmscriptenModule;
	return new BrowserWasmEngineHost({
		createLuaEngine: async () => {
			starts += 1;
			return mod;
		},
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

	test("[R-38] what the caller asks for afterwards does not start another engine or hide the reason", async () => {
		const host = hostOf((call) => call === 1);
		const run = async () => {
			try {
				await host.call("mutate");
			} finally {
				await host.call("restore"); // as the comparison does after a failure
			}
		};
		await host.boot();
		expect(await failure(run())).toBe("too_heavy");
		expect(host.isAlive).toBe(false);
	});

	test("[R-38] memory that ends while the request is handed to Lua, which aborts, is no other failure", async () => {
		const host = hostOf((call) => call === 1, true);
		await host.boot();
		expect(await failure(host.call("load"))).toBe("too_heavy");
		expect(host.isAlive).toBe(false);
	});

	test("[R-38] nor is an engine that ran out of memory while it started", async () => {
		expect(await failure(hostOf(() => true).boot())).toBe("too_heavy");
	});
});
