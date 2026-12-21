// Which builds a tree-version refusal is about, for the page's own cards (protocol.md `tree10`,
// `treeOld`). Reporting only: the guard in src/version.ts decides what is refused.

import { ParseError, parseBuild } from "../../src/parse.ts";
import {
	extractSpecTreeVersions,
	isDroppedTreeVersion,
	UnsupportedTreeVersionError,
} from "../../src/version.ts";

export type Tree10 = "guide" | "user" | "both";
export type TreeOld = Tree10;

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

/** True when the build has an Early Access passive tree (`0_x`) that is not supported (R-34 item 7). */
function hasRefusedOld(xml: string, supported: readonly string[]): boolean {
	return specTreeVersions(xml).some(
		(v) => isDroppedTreeVersion(v) && !supported.includes(v),
	);
}

function sides(guide: boolean, user: boolean): Tree10 | null {
	if (guide && user) return "both";
	if (guide) return "guide";
	if (user) return "user";
	return null;
}

/** Which of the two builds use an unsupported 1.0 passive tree, or null when neither does. */
export function tree10Builds(
	guideXml: string,
	userXml: string,
	supported: readonly string[],
): Tree10 | null {
	return sides(
		hasRefused10(guideXml, supported),
		hasRefused10(userXml, supported),
	);
}

/** Which of the two builds use an Early Access (0.x) passive tree, or null when neither does. */
export function treeOldBuilds(
	guideXml: string,
	userXml: string,
	supported: readonly string[],
): TreeOld | null {
	return sides(
		hasRefusedOld(guideXml, supported),
		hasRefusedOld(userXml, supported),
	);
}

/**
 * The page field for a tree-version refusal, one at most: `treeOld` when either build is on an Early
 * Access (0.x) tree (it wins: re-importing is needed whatever else is wrong), else `tree10` when
 * either is on a refused 1.x tree, else nothing (the page's generic card).
 */
export function treeRefusalFields(
	err: unknown,
	guideXml: string,
	userXml: string,
): { tree10: Tree10 } | { treeOld: TreeOld } | undefined {
	if (!(err instanceof UnsupportedTreeVersionError)) return undefined;
	const treeOld = treeOldBuilds(guideXml, userXml, err.supported);
	if (treeOld) return { treeOld };
	const tree10 = tree10Builds(guideXml, userXml, err.supported);
	return tree10 ? { tree10 } : undefined;
}
