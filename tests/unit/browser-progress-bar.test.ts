import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// R-38 (spec/R-38.md): a download that stops must not look like one that goes on. The function is read
// from the page's own script (PROGRESS-MODEL blocks).

const page = readFileSync(
	new URL("../../browser/page/index.html", import.meta.url),
	"utf8",
);
const { ceiling, CAP } = new Function(
	`${/PROGRESS-MODEL:start.*\r?\n([\s\S]*?)\/\/ PROGRESS-MODEL:end/.exec(page)?.[1]}
	return { ceiling, CAP };`,
)() as {
	ceiling: (m: { phase: string; dlDone: number; dlTotal: number }) => number;
	CAP: number;
};

test("[R-38] while downloading, the bar goes no further than the bytes that arrived", () => {
	const at = (dlDone: number, dlTotal: number, phase = "download") =>
		ceiling({ phase, dlDone, dlTotal });
	expect(at(0, 100)).toBe(0);
	expect(at(25, 100)).toBe(CAP / 4);
	expect(at(100, 100)).toBe(CAP);
	expect(at(0, 0)).toBe(CAP); // the size is not known yet
	expect(at(25, 100, "boot")).toBe(CAP);
});

test("[R-38] the bar never goes back to meet that limit", () => {
	expect(page).toContain(
		"m.p = Math.min(Math.max(m.p, ceiling(m)), m.p + Math.max(0, step));",
	);
});
