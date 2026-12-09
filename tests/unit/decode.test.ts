import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import {
	DecodeError,
	decodeShareCode,
	MAX_CODE_CHARS,
	MAX_DECODED_BYTES,
} from "../../src/decode.ts";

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
	test("rejects a zip bomb quickly with a clear message and low memory", () => {
		const bomb = encode(
			`<PathOfBuilding2>${"A".repeat(MAX_DECODED_BYTES * 4)}</PathOfBuilding2>`,
		);
		expect(bomb.length).toBeLessThan(MAX_CODE_CHARS);
		const before = process.memoryUsage().rss;
		const t0 = Date.now();
		expect(() => decodeShareCode(bomb)).toThrow(
			/PoB code too large after decompression \(limit 16 MiB\)/,
		);
		expect(Date.now() - t0).toBeLessThan(2000);
		expect(process.memoryUsage().rss - before).toBeLessThan(
			MAX_DECODED_BYTES * 3,
		);
	});
	test("rejects an over-long input string", () => {
		expect(() => decodeShareCode("A".repeat(MAX_CODE_CHARS + 1))).toThrow(
			/PoB code too long/,
		);
		expect(() => decodeShareCode(`${"A".repeat(MAX_CODE_CHARS * 2)}`)).toThrow(
			DecodeError,
		);
	});
	test("every committed fixture code still decodes", () => {
		const walk = (d: string): string[] =>
			readdirSync(d).flatMap((n) => {
				const p = join(d, n);
				return statSync(p).isDirectory() ? walk(p) : [p];
			});
		const files = walk("tests/fixtures").filter((f) => f.endsWith(".txt"));
		expect(files.length).toBeGreaterThan(0);
		for (const f of files) {
			const raw = readFileSync(f, "utf8");
			if (raw.trim().startsWith("<")) continue;
			expect(decodeShareCode(raw)).toContain("<PathOfBuilding2");
		}
	});
});
