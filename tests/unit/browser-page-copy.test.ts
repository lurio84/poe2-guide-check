import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const html = readFileSync(
	new URL("../../browser/page/index.html", import.meta.url),
	"utf8",
);

describe("browser page first-visitor copy", () => {
	test("[R-06] a truncated code is caught by unpacking it before Compare", () => {
		expect(html).toContain("DecompressionStream");
		expect(html).toContain("looks cut short or damaged");
	});
	test("[R-06] download confirms with Saved, never an alert", () => {
		expect(html).toContain("Saved \\u2713");
		expect(html).not.toMatch(/\balert\(|\bconfirm\(/);
	});
	test("[R-06] the embedded report hides its duplicate header", () => {
		expect(html).toContain("<style>.bar{display:none}</style></head>");
	});
	test("[R-06] the supported game versions are stated with the shared wording", () => {
		expect(html).toContain(
			"Path of Exile 2 1.0 and Early Access (0.5) builds.",
		);
		expect(html).not.toContain("1.0 support comes once");
	});
});
