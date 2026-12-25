/** R-03: guide vs user version check and supported passive-tree version guard. */
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runtimePaths } from "./engine/paths.ts";
import {
	type BuildInfo,
	parseBuild,
	type SetSelection,
	selectSets,
} from "./parse.ts";

export type VersionPair = { guide: string; user: string; same: boolean };
export type VersionCheck = {
	tree: VersionPair;
	target: VersionPair;
	ok: boolean;
	warnings: string[];
};

/** A version as shown in a message. The text comes from the build: one that cannot be a version is not quoted. */
const display = (v: string) => (/^[\w.]{1,24}$/.test(v) ? v : "unknown");

// Derived from runtime/pob2/src/GameVersions.lua (line 11) at pinned PoB2 commit 60e8e7c4 (pins.json).
// Used only as a fallback when runtime/ is absent (e.g. fast unit tests in CI without the PoB2 checkout).
const FALLBACK_SUPPORTED_TREE_VERSIONS: readonly string[] = [
	"0_1",
	"0_2",
	"0_3",
	"0_4",
	"0_5",
	"1_0",
];

/**
 * R-34: tree versions held back even when the pinned PoB2 ships them. `loadSupportedTreeVersions()`
 * leaves them out on both paths, so every reader (R-03 guard, R-32c `.build` gate) refuses them like
 * any newer version. Empty since the 1_0 lift; the mechanism stays in place for future versions.
 */
export const HELD_TREE_VERSIONS: readonly string[] = [];

/**
 * R-34 item 7: Early Access passive trees (major version 0: `0_1`..`0_5` in the pinned PoB2) are
 * dropped from comparison. The tool compares Path of Exile 2 1.0 builds only. They stay loadable
 * (`loadSupportedTreeVersions()`, the every-spec R-03 guard), because real 1.0 guides keep old
 * levelling trees as inactive specs; only the spec each side compares is refused
 * (`assertComparedTreeVersion(s)`, with `earlyAccessMessage`).
 */
export const DROPPED_TREE_VERSIONS: readonly string[] = [
	"0_1",
	"0_2",
	"0_3",
	"0_4",
	"0_5",
];

const EARLY_ACCESS_RE = /^0_\d+$/;

/** True for an Early Access tree version (`0_<minor>`), listed or not: every one of them is dropped. */
export function isDroppedTreeVersion(version: string): boolean {
	return (
		DROPPED_TREE_VERSIONS.includes(version) || EARLY_ACCESS_RE.test(version)
	);
}

const withoutHeld = (
	versions: readonly string[],
	held: readonly string[] = HELD_TREE_VERSIONS,
): string[] => versions.filter((v) => !held.includes(v));

/** The versions a build can be compared on: loadable ones minus the dropped Early Access trees. */
const comparableOf = (versions: readonly string[]): string[] =>
	versions.filter((v) => !isDroppedTreeVersion(v));

const TREE_VERSION_LIST_RE = /\btreeVersionList\s*=\s*\{([^}]*)\}/;
const QUOTED_STRING_RE = /"([^"]+)"/g;

const supportedTreeVersionsCache = new Map<string, readonly string[]>();
let cachedPob2Commit: string | undefined;

/** The PoB2 commit from pins.json (fallback: the pinned default). */
export function loadPob2Commit(): string {
	if (cachedPob2Commit !== undefined) return cachedPob2Commit;
	try {
		const pinsPath = fileURLToPath(new URL("../pins.json", import.meta.url));
		const pins = JSON.parse(readFileSync(pinsPath, "utf8")) as {
			pob2?: { commit?: string };
		};
		if (typeof pins.pob2?.commit === "string" && pins.pob2.commit.length > 0) {
			cachedPob2Commit = pins.pob2.commit;
			return cachedPob2Commit;
		}
	} catch {
		// fall through to pinned default
	}
	cachedPob2Commit = "60e8e7c4b761f12421c6b883e17cf6fa7a94ab65";
	return cachedPob2Commit;
}

/** Parses `treeVersionList = { ... }` from PoB2's `src/GameVersions.lua`. */
export function parseSupportedTreeVersions(source: string): string[] {
	const body = TREE_VERSION_LIST_RE.exec(source)?.[1];
	if (body === undefined) return [];
	return Array.from(body.matchAll(QUOTED_STRING_RE), (m) => m[1]).filter(
		(v): v is string => Boolean(v),
	);
}

/**
 * Filters parsed `treeVersionList` entries to those whose `TreeData/<version>` directory
 * exists under `treeDataDir`. If `treeDataDir` itself does not exist, returns `versions`
 * unchanged.
 */
export function filterInstalledTreeVersions(
	versions: readonly string[],
	treeDataDir: string,
): string[] {
	if (!existsSync(treeDataDir)) return [...versions];
	return versions.filter((v) => {
		try {
			return statSync(join(treeDataDir, v)).isDirectory();
		} catch {
			return false;
		}
	});
}

/**
 * Returns the passive tree versions supported by the bundled PoB2 runtime, read from
 * `runtime/pob2/src/GameVersions.lua` and filtered to versions whose `TreeData/<v>`
 * directory exists in the runtime, cached per PoB2 path. Held versions (R-34) are left out; the
 * dropped Early Access ones stay (loadable), see `loadComparableTreeVersions`.
 */
export function loadSupportedTreeVersions(
	pob2Dir: string = runtimePaths().pob2,
	held: readonly string[] = HELD_TREE_VERSIONS,
): readonly string[] {
	const filePath = join(pob2Dir, "src", "GameVersions.lua");
	const treeDataDir = join(pob2Dir, "src", "TreeData");
	let installed = supportedTreeVersionsCache.get(pob2Dir);
	if (!installed) {
		try {
			const parsed = parseSupportedTreeVersions(readFileSync(filePath, "utf8"));
			if (parsed.length > 0) {
				installed = filterInstalledTreeVersions(parsed, treeDataDir);
				supportedTreeVersionsCache.set(pob2Dir, installed);
			}
		} catch {
			// Fall back to the pinned list when runtime/ is not present (e.g. unit-only CI).
		}
	}
	return withoutHeld(installed ?? FALLBACK_SUPPORTED_TREE_VERSIONS, held);
}

/** R-34 item 7: the versions a compared spec may use (loadable minus the dropped 0.x trees). */
export function loadComparableTreeVersions(
	pob2Dir?: string,
	held: readonly string[] = HELD_TREE_VERSIONS,
): readonly string[] {
	return comparableOf(loadSupportedTreeVersions(pob2Dir, held));
}

export class UnsupportedTreeVersionError extends Error {
	readonly version: string;
	readonly supported: readonly string[];

	constructor(version: string, supported: readonly string[], message: string) {
		super(message);
		this.name = "UnsupportedTreeVersionError";
		this.version = version;
		this.supported = supported;
	}
}

const MAJOR_MINOR_RE = /^(\d+)_(\d+)$/;

/** Plain-English guidance appended when a build's tree version is newer than every supported one. */
export function newerTreeVersionNotice(
	newest: readonly [number, number],
): string {
	const label =
		newest[0] === 0
			? `Early Access 0.${newest[1]}`
			: `game version ${newest[0]}.${newest[1]}`;
	return `This build is from a newer game version than this release supports. Support needs a later release of this tool that pins a Path of Building 2 version with that game version's data; until then you can compare builds from ${label}.`;
}

/** R-34 item 7: the guidance appended when a build of unknown side is on an Early Access (0.x) tree. */
export const DROPPED_TREE_NOTICE =
	"Early Access (0.x) builds are no longer supported: this tool compares Path of Exile 2 1.0 builds. Re-import your character in Path of Building 2 (or use a guide build made for 1.0), then copy the code again.";

/** Which of the two builds a message is about. */
export type BuildSide = "guide" | "user";

const ONLY_1_0 = "This tool compares Path of Exile 2 1.0 builds only.";

/** `0_4` as players write it: `0.4`. */
const plainVersion = (version: string) => display(version).replace("_", ".");

/**
 * R-34 item 7: the refusal when the tree a build compares is an Early Access one. It names the build
 * to replace (the guide, the character or both), because what the player has to do differs.
 */
export function earlyAccessMessage(old: {
	guide?: string;
	user?: string;
}): string {
	const { guide, user } = old;
	if (guide !== undefined && user !== undefined) {
		return `Both builds were made for Early Access (passive trees: guide ${plainVersion(guide)}, your character ${plainVersion(user)}). ${ONLY_1_0} Use a version of the guide made for 1.0. Import your character again in Path of Building 2, then copy the new code.`;
	}
	if (guide !== undefined) {
		return `The guide's passive tree was made for Early Access (${plainVersion(guide)}). ${ONLY_1_0} Use a version of the guide made for 1.0.`;
	}
	return `Your character's code was made for Early Access (passive tree ${plainVersion(user ?? "")}). ${ONLY_1_0} Import your character again in Path of Building 2, then copy the new code.`;
}

/**
 * R-34 item 7: the refusal when the compared tree is fine but the code also keeps an Early Access tree
 * this release has no data for (release packages ship the last two tree versions, R-03).
 */
export function oldExtraTreeMessage(side: BuildSide, version: string): string {
	const whose = side === "guide" ? "The guide's code" : "Your character's code";
	return `${whose} also holds an old Early Access passive tree (${plainVersion(version)}) that this tool cannot open. In Path of Building 2, import the code, open "Manage trees" in the Tree tab, delete that tree, then copy the new code.`;
}

function parseMajorMinor(version: string): readonly [number, number] | null {
	const match = MAJOR_MINOR_RE.exec(version);
	if (!match) return null;
	return [Number(match[1]), Number(match[2])];
}

/** The newest supported version when `version` is newer than all of them, else null. */
function newestIfNewer(
	version: string,
	supported: readonly string[],
): readonly [number, number] | null {
	const parsed = parseMajorMinor(version);
	if (!parsed) return null;
	let newest: readonly [number, number] | null = null;
	for (const candidate of supported) {
		const c = parseMajorMinor(candidate);
		if (!c) continue;
		if (
			newest === null ||
			c[0] > newest[0] ||
			(c[0] === newest[0] && c[1] > newest[1])
		) {
			newest = c;
		}
	}
	if (!newest) return null;
	return parsed[0] > newest[0] ||
		(parsed[0] === newest[0] && parsed[1] > newest[1])
		? newest
		: null;
}

function formatSupportedRange(supported: readonly string[]): string {
	if (supported.length === 0) return "none";
	if (supported.length === 1) return supported[0] as string;
	return `${supported[0]}..${supported[supported.length - 1]}`;
}

const SPEC_TAG_RE = /<Spec(?=[\s/>])[^<>]*>/g;
const TREE_VERSION_ATTR_RE = /(?<=\s)treeVersion\s*=\s*(?:"([^"]*)"|'([^']*)')/;

export type AssertSupportedTreeVersionsOptions = {
	supported?: readonly string[];
	held?: readonly string[];
	pob2Commit?: string;
	label?: string;
	/** Whose build it is: an Early Access tree is then refused with that side's own text. */
	side?: BuildSide;
};

/** Extracts every non-empty `treeVersion` attribute from `<Spec ...>` tags in raw XML. */
export function extractSpecTreeVersions(xml: string): string[] {
	const versions: string[] = [];
	for (const match of xml.matchAll(SPEC_TAG_RE)) {
		const attr = TREE_VERSION_ATTR_RE.exec(match[0]);
		const version = attr?.[1] ?? attr?.[2] ?? "";
		if (version !== "") versions.push(version);
	}
	return versions;
}

/** The notice after the base sentence: Early Access (dropped) first, else newer-tree, else none. */
function refusalNotice(
	version: string,
	supported: readonly string[],
): string | undefined {
	if (isDroppedTreeVersion(version)) return DROPPED_TREE_NOTICE;
	const newest = newestIfNewer(version, supported);
	return newest ? newerTreeVersionNotice(newest) : undefined;
}

function checkTreeVersions(
	versions: Iterable<string>,
	options?: AssertSupportedTreeVersionsOptions,
): void {
	const supported =
		options?.supported ?? loadSupportedTreeVersions(undefined, options?.held);
	const known = new Set(supported);
	for (const version of versions) {
		if (version === "") continue;
		if (!known.has(version))
			throw refusal(version, comparableOf(supported), options);
	}
}

/** The refusal for `version`; the message's range lists the comparable versions (R-34 item 7). */
function refusal(
	version: string,
	comparable: readonly string[],
	options?: AssertSupportedTreeVersionsOptions,
): UnsupportedTreeVersionError {
	if (options?.side && isDroppedTreeVersion(version)) {
		return new UnsupportedTreeVersionError(
			version,
			comparable,
			oldExtraTreeMessage(options.side, version),
		);
	}
	const commit = shortPob2(options?.pob2Commit ?? loadPob2Commit());
	const subject = options?.label ?? "Build";
	const base = `${subject} uses passive tree ${display(version)}, which is not included in this build (PoB2 ${commit}; supported: ${formatSupportedRange(comparable)}).`;
	const notice = refusalNotice(version, comparable);
	const message = notice ? `${base} ${notice}` : base;
	return new UnsupportedTreeVersionError(version, comparable, message);
}

/**
 * PoB2 loads a Spec with no `treeVersion` on `defaultTreeVersion` = `treeVersionList[1]` = `0_1`
 * (GameVersions.lua:15, TreeTab.lua:508), so a compared spec without one is a 0_1 build.
 */
const POB_DEFAULT_TREE_VERSION = "0_1";

/** The tree version PoB2 computes a build's compared spec on: its active spec (R-19 guide sets are already written into the XML). */
export function comparedTreeVersion(buildOrXml: BuildInfo | string): string {
	const info =
		typeof buildOrXml === "string" ? parseBuild(buildOrXml) : buildOrXml;
	const spec = info.specs.find((s) => s.id === info.active.specId);
	const version = spec?.treeVersion ?? "";
	return version === "" ? POB_DEFAULT_TREE_VERSION : version;
}

/**
 * R-34 item 7: refuses a build whose compared spec is on a dropped Early Access (0.x) tree, or has
 * no `treeVersion` (PoB2 reads it as 0_1). Inactive 0.x specs are fine. Throws
 * `UnsupportedTreeVersionError` with the Early Access notice, before any engine call; with
 * `options.side` the text is that side's own.
 */
export function assertComparedTreeVersion(
	buildOrXml: BuildInfo | string,
	options?: AssertSupportedTreeVersionsOptions,
): void {
	const version = comparedTreeVersion(buildOrXml);
	if (!isDroppedTreeVersion(version)) return;
	if (options?.side)
		throw earlyAccessRefusal({ [options.side]: version }, options);
	const supported =
		options?.supported ?? loadSupportedTreeVersions(undefined, options?.held);
	throw refusal(version, comparableOf(supported), options);
}

function earlyAccessRefusal(
	old: { guide?: string; user?: string },
	options?: AssertSupportedTreeVersionsOptions,
): UnsupportedTreeVersionError {
	const supported =
		options?.supported ?? loadSupportedTreeVersions(undefined, options?.held);
	return new UnsupportedTreeVersionError(
		old.guide ?? old.user ?? "",
		comparableOf(supported),
		earlyAccessMessage(old),
	);
}

/**
 * `assertComparedTreeVersion` for a pair: one error that names every build at fault. An empty guide
 * text (a `.build` guide not rebuilt yet) is not checked.
 */
export function assertComparedTreeVersions(
	guide: BuildInfo | string,
	user: BuildInfo | string,
): void {
	const old: { guide?: string; user?: string } = {};
	const guideVersion = guide === "" ? "1_0" : comparedTreeVersion(guide);
	const userVersion = comparedTreeVersion(user);
	if (isDroppedTreeVersion(guideVersion)) old.guide = guideVersion;
	if (isDroppedTreeVersion(userVersion)) old.user = userVersion;
	if (old.guide !== undefined || old.user !== undefined)
		throw earlyAccessRefusal(old);
}

/**
 * Verifies every passive-tree `<Spec>` in `buildOrXml` uses a `treeVersion` supported by the
 * bundled PoB2 runtime. Specs with no `treeVersion` attribute default in PoB2 (TreeTab.lua)
 * and are treated as supported. Throws `UnsupportedTreeVersionError` before any Lua host call.
 */
export function assertSupportedTreeVersions(
	buildOrXml: BuildInfo | string,
	options?: AssertSupportedTreeVersionsOptions,
): void {
	const info =
		typeof buildOrXml === "string" ? parseBuild(buildOrXml) : buildOrXml;
	checkTreeVersions(
		info.specs.map((spec) => spec.treeVersion),
		options,
	);
}

/**
 * Regex fallback for raw XML that fails `parseBuild` (e.g. missing `<Skills>` or `<Items>`):
 * checks every `<Spec ... treeVersion="...">` attribute and refuses unsupported versions.
 */
export function assertSupportedRawXmlTreeVersions(
	xml: string,
	options?: AssertSupportedTreeVersionsOptions,
): void {
	checkTreeVersions(extractSpecTreeVersions(xml), options);
}

function treeVersionOf(info: BuildInfo, sel?: SetSelection): string {
	const { specId } = selectSets(info, sel);
	const spec = info.specs.find((s) => s.id === specId);
	return spec?.treeVersion ?? "";
}

export function versionCheck(
	guide: BuildInfo,
	user: BuildInfo,
	sel?: { guide?: SetSelection; user?: SetSelection },
): VersionCheck {
	const guideTree = treeVersionOf(guide, sel?.guide);
	const userTree = treeVersionOf(user, sel?.user);
	const tree: VersionPair = {
		guide: guideTree,
		user: userTree,
		same: guideTree === userTree,
	};
	const target: VersionPair = {
		guide: guide.targetVersion,
		user: user.targetVersion,
		same: guide.targetVersion === user.targetVersion,
	};
	const warnings: string[] = [];
	if (!tree.same) {
		warnings.push(
			`Passive tree version differs: guide ${display(tree.guide)}, yours ${display(tree.user)}`,
		);
	}
	if (!target.same) {
		warnings.push(
			`Target game version differs: guide ${display(target.guide)}, yours ${display(target.user)}`,
		);
	}
	return {
		tree,
		target,
		ok: tree.same && target.same,
		warnings,
	};
}

declare const __POE2GC_VERSION__: string | undefined;

/** This tool's version (package.json; inlined by the release build) and the pinned PoB2 commit. */
export type ToolInfo = { version: string; pob2Commit: string };

/** This tool's version: set at build time in the bundles, package.json in a source checkout. */
export function toolVersion(): string {
	return typeof __POE2GC_VERSION__ === "string"
		? __POE2GC_VERSION__
		: (
				createRequire(import.meta.url)("../package.json") as {
					version: string;
				}
			).version;
}

export function loadToolInfo(): ToolInfo {
	return { version: toolVersion(), pob2Commit: loadPob2Commit() };
}

export const BUG_FORM_URL =
	"https://github.com/lurio84/poe2-guide-check/issues/new?template=bug.yml";
export const DISCUSSIONS_URL =
	"https://github.com/lurio84/poe2-guide-check/discussions";

/** The links without the scheme: the HTML report must contain no http(s):// text (R-11-html, offline page). */
export const BUG_FORM_TEXT = BUG_FORM_URL.replace(/^https:\/\//, "");
export const DISCUSSIONS_TEXT = DISCUSSIONS_URL.replace(/^https:\/\//, "");

/** The help line above the footer of the Markdown and HTML report. */
export const HELP_LINE = `Something wrong or unclear? Report a bug: ${BUG_FORM_TEXT} · Ask a question: ${DISCUSSIONS_TEXT}`;

/** PoB2 release of the pinned commit: change it together with pins.json. */
const POB2_RELEASES: Readonly<Record<string, string>> = {
	"60e8e7c4b761f12421c6b883e17cf6fa7a94ab65": "v0.28.1",
};

const releaseOf = (commit: string): string | undefined =>
	Object.hasOwn(POB2_RELEASES, commit) ? POB2_RELEASES[commit] : undefined;

/** A PoB2 commit in a text people read: its release and 8 characters. The JSON keeps the full hash. */
export function shortPob2(commit: string): string {
	const release = releaseOf(commit);
	const short = commit.slice(0, 8);
	return release ? `${release} ${short}` : short;
}

/** The footer line of the Markdown and HTML report: the PoB2 release players know, and its commit. */
export function toolFooter(tool: ToolInfo): string {
	const known = releaseOf(tool.pob2Commit);
	const short = tool.pob2Commit.slice(0, 8);
	const release = known ? `${known} (${short})` : short;
	return `poe2-guide-check ${tool.version} · Path of Building 2 ${release}`;
}

/** R-32e: the newest tree version the tool supports (R-34 hold applied), for `fromBuildFile`. */
export function newestSupportedTreeVersion(): string | undefined {
	const comparable = loadComparableTreeVersions();
	return comparable[comparable.length - 1];
}
