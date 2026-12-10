// Minimal browser globals needed by src/ modules bundled into the Web Worker.
// Only Buffer.from(..., encoding?) -> .toString("base64"|"utf8") (used by src/report/html-art.ts)
// and process.env / process.platform (used by src/report/art.ts and Emscripten checks).

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
	let bin = "";
	const chunk = 0x8000;
	for (let i = 0; i < bytes.length; i += chunk) {
		bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
	}
	return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
	const bin = atob(b64);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) {
		out[i] = bin.charCodeAt(i);
	}
	return out;
}

class MiniBuffer extends Uint8Array {
	override toString(encoding = "utf8"): string {
		if (encoding === "base64") return bytesToBase64(this);
		return decoder.decode(this);
	}

	static from(
		input: string | ArrayLike<number> | ArrayBufferView | ArrayBuffer,
		encoding?: string,
	): MiniBuffer {
		if (typeof input === "string") {
			const bytes =
				encoding === "base64" ? base64ToBytes(input) : encoder.encode(input);
			return new MiniBuffer(bytes.buffer, bytes.byteOffset, bytes.byteLength);
		}
		if (input instanceof ArrayBuffer) {
			return new MiniBuffer(input);
		}
		if (ArrayBuffer.isView(input)) {
			return new MiniBuffer(input.buffer, input.byteOffset, input.byteLength);
		}
		return new MiniBuffer(input);
	}
}

const g = globalThis as Record<string, unknown>;
if (typeof g.Buffer === "undefined") {
	g.Buffer = MiniBuffer;
}
if (typeof g.process === "undefined") {
	g.process = {
		env: {},
		platform: "browser",
		versions: {},
	};
}
