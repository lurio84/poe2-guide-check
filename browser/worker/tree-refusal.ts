// Which builds a tree-version refusal is about, for the page's own cards (protocol.md `tree10`,
// `treeOld`). Reporting only: the guard in src/version.ts decides what is refused.

import { ParseError, parseBuild } from "../../src/parse.ts";
import {
	comparedTreeVersion,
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

/**
 * True when the spec the build compares (its active spec) is on an Early Access tree (`0_x`, or no
 * treeVersion, which PoB2 reads as 0_1), the same spec the R-34 item 7 check reads. Inactive 0.x
 * specs (a 1.0 guide's old levelling trees) do not count.
 */
function hasRefusedOld(xml: string): boolean {
	try {
		return isDroppedTreeVersion(comparedTreeVersion(xml));
	} catch {
		return false;
	}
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

/** Which of the two builds compare an Early Access (0.x) passive tree, or null when neither does. */
export function treeOldBuilds(
	guideXml: string,
	userXml: string,
): TreeOld | null {
	return sides(hasRefusedOld(guideXml), hasRefusedOld(userXml));
}

/**
 * The page field for a tree-version refusal, one at most: `treeOld` when either build compares an
 * Early Access (0.x) tree (it wins: re-importing is needed whatever else is wrong), else `tree10` when
 * either is on a refused 1.x tree, else nothing (the page's generic card).
 */
export function treeRefusalFields(
	err: unknown,
	guideXml: string,
	userXml: string,
): { tree10: Tree10 } | { treeOld: TreeOld } | undefined {
	if (!(err instanceof UnsupportedTreeVersionError)) return undefined;
	const treeOld = treeOldBuilds(guideXml, userXml);
	if (treeOld) return { treeOld };
	const tree10 = tree10Builds(guideXml, userXml, err.supported);
	return tree10 ? { tree10 } : undefined;
}
