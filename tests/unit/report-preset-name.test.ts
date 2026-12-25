import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PRESETS } from "../../src/config/presets.ts";
import { PRESET_NAMES } from "../../src/report/preset-name.ts";

// R-11 (spec/R-11.md): the report names the preset as the app's form does.
test("[R-11] every preset has the name the form shows", () => {
	const page = readFileSync(
		new URL("../../browser/page/index.html", import.meta.url),
		"utf8",
	);
	const form = Object.fromEntries(
		[
			...page.matchAll(
				/name="preset" value="([^"]+)"[^>]*><span class="pcard-t">([^<]+)</g,
			),
		].map((m) => [m[1], m[2]]),
	);
	expect(PRESET_NAMES).toEqual(form);
	expect(Object.keys(form)).toEqual([...Object.keys(PRESETS), "none"]);
});
