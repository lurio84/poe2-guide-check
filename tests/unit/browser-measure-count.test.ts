import { expect, test } from "vitest";
import {
	BrowserWasmEngineHost,
	type EmscriptenModule,
} from "../../browser/worker/browser-wasm-host.ts";

// R-38: the page's bar goes by the checks ahead. DPS and EHP read from the same calculations are one pass.

test.each([
	["DPS and EHP from the same calculations", ["TotalDPS"], { also: "x" }, 2],
	["DPS and EHP each on their own", ["TotalDPS"], {}, 4],
	["a build without DPS", [], {}, 2],
])("[R-38] checks ahead: %s", async (_, sidebar, more, units) => {
	let sent = "";
	const mod: EmscriptenModule = {
		FS: { mkdirTree: () => {}, writeFile: () => {} },
		HEAP8: new Int8Array(8),
		HEAPU8: new Uint8Array(8),
		lengthBytesUTF8: (s: string) => s.length,
		stringToUTF8: (s: string) => {
			sent = s;
		},
		_malloc: () => 8,
		_free: () => {},
		ccall: () => 0,
		_wasm_engine_send_line: () => {
			const { id, method } = JSON.parse(sent);
			const result =
				method === "compareCandidates"
					? {
							candidates: [true, true, false].map((evaluated) => ({
								evaluated,
							})),
							sidebar,
						}
					: {};
			mod.onProtoStdout?.(`${JSON.stringify({ id, result })}\n`);
			return 0;
		},
		_wasm_engine_destroy: () => {},
	} as unknown as EmscriptenModule;
	const steps: [string, number][] = [];
	const host = new BrowserWasmEngineHost({
		createLuaEngine: async () => mod,
		wasmBinary: new Uint8Array(),
		vfsEntries: [],
		onMeasureStep: (step, n) => steps.push([step, n]),
	});
	await host.boot();
	await host.call("compareCandidates", {});
	await host.call("comparePower", { stat: "TotalDPS", ...more });
	await host.call("comparePower", { stat: "TotalEHP" });
	expect(steps).toEqual([
		["candidates", 0],
		["power", units],
	]);
});
