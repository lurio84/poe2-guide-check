// Browser share-code decoder using native DecompressionStream("deflate").
// Matches src/decode.ts limits and error messages exactly, with zero runtime dependencies.

export class DecodeError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "DecodeError";
	}
}

export const MAX_CODE_CHARS = 512 * 1024;
export const MAX_DECODED_BYTES = 2 * 1024 * 1024;

function base64ToBytes(b64: string): Uint8Array {
	const pad = b64.length % 4;
	const padded = pad === 0 ? b64 : b64 + "=".repeat(4 - pad);
	const bin = atob(padded);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) {
		out[i] = bin.charCodeAt(i);
	}
	return out;
}

async function inflateZlibLimited(
	compressed: Uint8Array,
	maxBytes: number,
): Promise<Uint8Array> {
	const ds = new DecompressionStream("deflate");
	const writer = ds.writable.getWriter();
	const writePromise = writer
		.write(compressed as BufferSource)
		.then(() => writer.close())
		.catch(() => {});

	const reader = ds.readable.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			total += value.byteLength;
			if (total > maxBytes) {
				await reader.cancel().catch(() => {});
				const err = new Error("BUFFER_TOO_LARGE") as Error & { code?: string };
				err.code = "ERR_BUFFER_TOO_LARGE";
				throw err;
			}
			chunks.push(value);
		}
	} finally {
		await writePromise;
	}

	const out = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}

export async function decodeShareCode(code: string): Promise<string> {
	if (code.length > MAX_CODE_CHARS + 1024) {
		throw new DecodeError(
			`PoB code too long (limit ${MAX_CODE_CHARS / 1024} KiB of text).`,
		);
	}
	const trimmed = code.trim();
	if (trimmed === "") {
		throw new DecodeError(
			"Empty PoB code: paste the code exported from Path of Building 2.",
		);
	}
	if (trimmed.length > MAX_CODE_CHARS) {
		throw new DecodeError(
			`PoB code too long (limit ${MAX_CODE_CHARS / 1024} KiB of text).`,
		);
	}
	if (!/^[A-Za-z0-9_\-+/=\s]+$/.test(trimmed)) {
		throw new DecodeError(
			"Not a PoB code: it contains characters outside base64.",
		);
	}
	const b64 = trimmed
		.replace(/\s+/g, "")
		.replaceAll("-", "+")
		.replaceAll("_", "/");

	let xml: string;
	try {
		const compressed = base64ToBytes(b64);
		const inflated = await inflateZlibLimited(compressed, MAX_DECODED_BYTES);
		xml = new TextDecoder("utf-8").decode(inflated);
	} catch (err) {
		if ((err as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") {
			throw new DecodeError(
				`PoB code too large after decompression (limit ${MAX_DECODED_BYTES / 1024 / 1024} MiB).`,
			);
		}
		throw new DecodeError(
			"Corrupt PoB code: it does not decompress. Copy it again from Path of Building 2.",
		);
	}
	if (!xml.includes("<PathOfBuilding2")) {
		throw new DecodeError("This is not a Path of Building 2 (PoE2) code.");
	}
	return xml;
}
