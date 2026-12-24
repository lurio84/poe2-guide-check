import { inflateSync } from "node:zlib";

export class DecodeError extends Error {
	/** True when the text is not a whole share code: cut short, or something else was pasted. */
	readonly incomplete: boolean;

	constructor(message: string, incomplete = false) {
		super(message);
		this.incomplete = incomplete;
	}
}

/** Longest accepted pasted code (characters). Largest real code seen is ~16 KB. */
export const MAX_CODE_CHARS = 512 * 1024;
/** Largest accepted decompressed XML. Largest real one seen is ~100 KB. */
export const MAX_DECODED_BYTES = 2 * 1024 * 1024;

/** R-01: PoB2 share code (URL-safe base64 of zlib-deflated XML) → XML text. */
export function decodeShareCode(code: string): string {
	if (code.length > MAX_CODE_CHARS + 1024) {
		throw new DecodeError(
			`PoB code too long (limit ${MAX_CODE_CHARS / 1024} KiB of text).`,
		);
	}
	const trimmed = code.trim();
	if (trimmed === "")
		throw new DecodeError(
			"Empty PoB code: paste the code exported from Path of Building 2.",
		);
	if (trimmed.length > MAX_CODE_CHARS) {
		throw new DecodeError(
			`PoB code too long (limit ${MAX_CODE_CHARS / 1024} KiB of text).`,
		);
	}
	if (!/^[A-Za-z0-9_\-+/=\s]+$/.test(trimmed)) {
		throw new DecodeError(
			"Not a PoB code: it contains characters outside base64.",
			true,
		);
	}
	const b64 = trimmed
		.replace(/\s+/g, "")
		.replaceAll("-", "+")
		.replaceAll("_", "/");
	let xml: string;
	try {
		xml = inflateSync(Buffer.from(b64, "base64"), {
			maxOutputLength: MAX_DECODED_BYTES,
		}).toString("utf8");
	} catch (err) {
		if ((err as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") {
			throw new DecodeError(
				`PoB code too large after decompression (limit ${MAX_DECODED_BYTES / 1024 / 1024} MiB).`,
			);
		}
		throw new DecodeError(
			"Corrupt PoB code: it does not decompress. Copy it again from Path of Building 2.",
			true,
		);
	}
	if (!xml.includes("<PathOfBuilding2")) {
		throw new DecodeError("This is not a Path of Building 2 (PoE2) code.");
	}
	return xml;
}
