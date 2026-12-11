// Which builds a tree-version refusal is about, for the page's 1.0 card (protocol.md `tree10`).
// Reporting only: the guard in src/version.ts decides what is refused.

import { ParseError, parseBuild } from "../../src/parse.ts";
import { extractSpecTreeVersions } from "../../src/version.ts";

export type Tree10 = "guide" | "user" | "both";

/** Every spec treeVersion in a build, read the way the guard reads it (parsed, raw-XML fallback). */
function specTreeVersions(xml: string): string[] {
	try {
		return parseBuild(xml).specs.map((s) => s.treeVersion);
	} catch (err) {
		if (err instanceof ParseError) return extractSpecTreeVersions(xml);
		return [];
	}
}

/** True when the build has a Path of Exile 2 1.0 passive tree (`1_x`) that is not supported. */
function hasRefused10(xml: string, supported: readonly string[]): boolean {
	return specTreeVersions(xml).some(
		(v) => v.startsWith("1_") && !supported.includes(v),
	);
}

/** Which of the two builds use an unsupported 1.0 passive tree, or null when neither does. */
export function tree10Builds(
	guideXml: string,
	userXml: string,
	supported: readonly string[],
): Tree10 | null {
	const guide = hasRefused10(guideXml, supported);
	const user = hasRefused10(userXml, supported);
	if (guide && user) return "both";
	if (guide) return "guide";
	if (user) return "user";
	return null;
}
