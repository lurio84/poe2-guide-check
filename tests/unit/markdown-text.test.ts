import { describe, expect, test } from "vitest";
import { oneLineNames } from "../../src/parse.ts";
import { textAsText } from "../../src/report/markdown-text.ts";

// R-11k (spec/R-11.md): the text of a build is written as text in the Markdown files.

describe("[R-11k] text of a build in the Markdown files", () => {
	test("[R-11k] the tool's own Markdown comes back unchanged", () => {
		const own = [
			"# PoE2 Guide Check",
			"",
			"> ⚠ Path of Building 2 does not recognise: your gem X.",
			"- **DPS stat:** CombinedDPS",
			"1. The Fall of the Axe, Charm 3 (config `buffOnslaught`)",
			"   - Mod: You have: +12 % to Fire Resistance",
			"| Row | Guide -> You | DPS % |",
			"|---|---|---:|",
			"| **Available** | 160 | 110 |",
			"| `config:conditionEnemyShocked` | a \\| b, Silver & Gold | +1.0 % |",
			"| `multiplier_x_y*` | `a \\| b` | n/a |",
		].join("\n");
		expect(textAsText(own)).toBe(own);
	});

	test.each([
		["<img src=x>", "\\<img src=x>"],
		["[a](http://e.vil)", "\\[a](http:\\/\\/e.vil)"],
		["![a](//e.vil)", "!\\[a](\\/\\/e.vil)"],
		["see www.e.vil", "see www\\.e.vil"],
		["a@e.vil", "a\\@e.vil"],
		["&lt;b&gt;", "\\&lt;b\\&gt;"],
		["5 < 6 & 7", "5 \\< 6 & 7"],
		["a\\b", "a\\\\b"],
		["*a* __b__ ~~c~~", "\\*a\\* \\_\\_b\\_\\_ \\~\\~c\\~\\~"],
	])("[R-11k] %s is written as text", (text, written) => {
		const line = (t: string) => `- item (Helmet): ${t}`;
		expect(textAsText(line(text))).toBe(line(written));
	});

	test("[R-11k] a code span that holds such text, or has no end, is text too", () => {
		expect(textAsText("- `slot:Ring 1`: na`me")).toBe(
			"- `slot:Ring 1`: na\\`me",
		);
		expect(textAsText("| `a <b>` | x |")).toBe("| \\`a \\<b>\\` | x |");
		// Some viewers end the cell inside this one and read the rest as Markdown.
		expect(textAsText("| `\\\\|<img src=x>` | x |")).toBe(
			"| \\`\\\\\\|\\<img src=x>\\` | x |",
		);
	});

	test("[R-11k] bold stays only where the tool writes it: a label that opens the line or the cell", () => {
		expect(textAsText("| **Available** | a **x** |")).toBe(
			"| **Available** | a \\*\\*x\\*\\* |",
		);
		expect(textAsText("- item: **x**")).toBe("- item: \\*\\*x\\*\\*");
	});

	test("[R-11k] nothing that opens a tag, a link or an address is left, whatever is mixed", () => {
		const pieces = [..."<[`\\|@*_~x ", "``", "\\|", "//", "www.", "&lt;"];
		let seed = 7;
		const next = () => {
			seed = (seed * 1103515245 + 12345) % 2147483648;
			return pieces[Math.floor(seed / 65536) % pieces.length] ?? "";
		};
		for (let i = 0; i < 20_000; i++) {
			const text = Array.from({ length: 9 }, next).join("");
			for (const lead of ["- x ", "| x "]) {
				const out = textAsText(`${lead}${text}`);
				const even = String.raw`(?<!\\)(?:\\\\)*`;
				expect(out, text).not.toMatch(new RegExp(`${even}[<[@]`));
				expect(out, text).not.toMatch(/\/\/|www\./);
			}
		}
	});

	test("[R-11k] a line ending of another kind inside a line is a space", () => {
		expect(textAsText("- a\r# b\u2028c\u0085d")).toBe("- a # b c d");
	});
});

describe("[R-11k] the names of a build are one line", () => {
	test("[R-11k] a line break in a gem's, a group's or a set's name is a space", () => {
		expect(
			oneLineNames(
				'<Skill label="a\n# b"><Gem level="1" nameSpec="c\r\n- d > e&#10;f&#x0A;g" quality="0"/></Skill><ItemSet title=\'h\n\ni\' id="1">',
			),
		).toBe(
			'<Skill label="a # b"><Gem level="1" nameSpec="c - d > e f g" quality="0"/></Skill><ItemSet title=\'h i\' id="1">',
		);
	});

	test("[R-11k] nothing else changes: item text, notes, custom mods", () => {
		const xml =
			'<Notes>\n<Gem nameSpec="a\nb"/>\n</Notes><Item id="1">\nRarity: RARE\ntitle="x\ny"\n</Item><Input name="customMods" string="a\nb"/><Spec\n title="Default"/>';
		expect(oneLineNames(xml)).toBe(xml);
	});
});
