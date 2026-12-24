import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// R-38 (spec/R-38.md): what the browser app counts besides reports and feedback: fixed names only.
// The functions are read from the page's own script; what is sent: browser/scripts/app-failures.mjs.

const read = (file: string) =>
	readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const page = read("browser/page/index.html");
const { stepName, newRefusals } = new Function(
	`${/const ORDER = .*;/.exec(page)?.[0]}
	${/const TRACK = .*;/.exec(page)?.[0]}
	${/COUNTED:start[^\n]*\n([\s\S]*?)\/\/ COUNTED:end/.exec(page)?.[1]}
	return { stepName: (phase) => stepName(phase), newRefusals };`,
)() as {
	stepName: (phase: string) => string;
	newRefusals: (kinds: string[], seen: Set<string>) => string[];
};

describe("R-38 counter", () => {
	test("[R-38] a run is cancelled or left at one of the four steps on screen", () => {
		const order = JSON.parse(/const ORDER = (\[.*\]);/.exec(page)?.[1] ?? "[]");
		expect([...new Set(order.map(stepName))]).toEqual([
			"engine",
			"builds",
			"differences",
			"report",
		]);
		expect(stepName("anything else")).toBe("engine");
	});

	test("[R-38] a failure is counted by a known kind, any other code as `other`", () => {
		const kinds = JSON.parse(
			/const FAIL_KINDS = (\[[^\]]*\]);/.exec(page)?.[1] ?? "[]",
		) as string[];
		const name = new Function(
			"FAIL_KINDS",
			"kindCode",
			`return ${/count\(("report-failed-" \+ .*), true\);/.exec(page)?.[1]};`,
		) as (known: string[], code: unknown) => string;
		expect(page.match(/"report-failed-/g)).toHaveLength(1);
		for (const kind of kinds)
			expect(name(kinds, kind)).toBe(`report-failed-${kind}`);
		for (const code of ["https://pobb.in/abc", "Error: x", "", undefined])
			expect(name(kinds, code)).toBe("report-failed-other");
	});

	test("[R-38] a refusal is counted once per kind and page load, by a known name", () => {
		const seen = new Set<string>();
		expect(newRefusals(["cut", "cut"], seen)).toEqual(["form-refused-cut"]);
		expect(newRefusals(["cut", "link"], seen)).toEqual(["form-refused-link"]);
		expect(newRefusals(["cut", "link"], seen)).toEqual([]);
		expect(newRefusals(["https://pobb.in/abc", ""], seen)).toEqual([]);
	});

	test("[R-38] every refusal of the form has a known kind", () => {
		const kinds = [
			...(/const REFUSALS = (\[.*\]);/
				.exec(page)?.[1]
				?.matchAll(/"([^"]+)"/g) ?? []),
		].map((m) => m[1]);
		const used = [
			...page.matchAll(/return \[false, "warn", [^\n]*, "([\w-]+)"\];/g),
		].map((m) => m[1]);
		expect(new Set(used)).toEqual(
			new Set(["link", "not-a-code", "cut", "too-big", "not-pob2"]),
		);
		for (const kind of [...used, "build-file", "early-access", "weapon-set-3"])
			expect(kinds).toContain(kind);
	});

	test("[R-38] only the counter's host may be reached, and only with a query of fixed names", () => {
		const csp = /Content-Security-Policy" content="([^"]*)"/.exec(page)?.[1];
		expect(csp).toContain("connect-src 'self' https://poe2gc.goatcounter.com;");
		expect(page.match(/sendBeacon\(/g)).toHaveLength(1);
		expect(page).toContain("navigator.sendBeacon(url)");
	});

	test("[R-38] the privacy texts name the new events", () => {
		for (const file of ["README.md", "browser/page/README.md"])
			expect(read(file), file).toMatch(
				/cancelled or left|cancelled or was left/,
			);
		expect(read("README.md")).toContain("why the form refused a code");
		expect(read("README.md")).toContain("on a phone or tablet");
	});
});
