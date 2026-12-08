import { inflateSync } from "node:zlib";

export class DecodeError extends Error {}

/** R-01: PoB2 share code (URL-safe base64 of zlib-deflated XML) → XML text. */
export function decodeShareCode(code: string): string {
	const trimmed = code.trim();
	if (trimmed === "")
		throw new DecodeError(
			"Empty PoB code: paste the code exported from Path of Building 2.",
		);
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
		xml = inflateSync(Buffer.from(b64, "base64")).toString("utf8");
	} catch {
		throw new DecodeError(
			"Corrupt PoB code: it does not decompress. Copy it again from Path of Building 2.",
		);
	}
	if (!xml.includes("<PathOfBuilding2")) {
		throw new DecodeError("This is not a Path of Building 2 (PoE2) code.");
	}
	return xml;
}
