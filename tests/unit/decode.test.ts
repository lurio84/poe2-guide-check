import { deflateSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { DecodeError, decodeShareCode } from "../../src/decode.ts";

const encode = (xml: string) =>
	deflateSync(Buffer.from(xml))
		.toString("base64")
		.replaceAll("+", "-")
		.replaceAll("/", "_");
const XML =
	'<?xml version="1.0"?><PathOfBuilding2><Build level="90"/></PathOfBuilding2>';

describe("decodeShareCode", () => {
	test("[R-01] decodes a valid URL-safe share code", () => {
		expect(decodeShareCode(encode(XML))).toBe(XML);
	});
	test("[R-01] tolerates surrounding whitespace and line breaks", () => {
		const code = encode(XML);
		expect(decodeShareCode(`  ${code.slice(0, 10)}\n${code.slice(10)}\n`)).toBe(
			XML,
		);
	});
	test("[R-01] rejects empty input", () => {
		expect(() => decodeShareCode("   ")).toThrow(/Empty PoB code/);
	});
	test("[R-01] rejects corrupt input", () => {
		expect(() => decodeShareCode(encode(XML).slice(0, 20))).toThrow(
			DecodeError,
		);
		expect(() => decodeShareCode("not a code!")).toThrow(/outside base64/);
	});
	test("[R-01] rejects a PoE1 code", () => {
		expect(() =>
			decodeShareCode(encode("<PathOfBuilding><Build/></PathOfBuilding>")),
		).toThrow(/Path of Building 2/);
	});
});
