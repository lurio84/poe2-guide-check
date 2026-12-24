/** R-26: turns one answer of the guided window into the text to compare, or says in plain words what is wrong. */
import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import { DecodeError, decodeShareCode, MAX_DECODED_BYTES } from "../decode.ts";
import { parseBuildFile } from "../input/build-file.ts";
import {
	assertBuildFileGuidesSupported,
	BUILD_FILE_AS_MINE_MESSAGE,
	BuildFileGuideError,
	looksLikeBuildFile,
	NOT_A_BUILD_FILE_MESSAGE,
} from "../input/build-file-guide.ts";
import { resolveBuildInput } from "../input/resolve.ts";
import { textOf } from "../input/text-file.ts";
import {
	assertComparedTreeVersion,
	assertSupportedTreeVersions,
} from "../version.ts";
import { assertNoActiveWeaponSet3 } from "../weapon-set-format.ts";
import type { AnswerSide } from "./interactive.ts";

export const NOT_A_CODE_MESSAGE =
	"That does not look like a complete Path of Building code. Copy it again.";

/** PoB2 XML from a share code, or from XML given as is. Throws a DecodeError. */
export function xmlFromCode(text: string): string {
	const trimmed = text.trim();
	return trimmed.startsWith("<") && trimmed.includes("<PathOfBuilding2")
		? trimmed
		: decodeShareCode(text);
}

/** The path when the answer is a `.build` file: typed, or dragged onto the window (quoted if it has spaces). */
function buildFilePath(answer: string): string | undefined {
	const path = answer.trim().replace(/^(["'])(.*)\1$/, "$2");
	const isUrl = /^[a-z][a-z0-9+.-]+:\/\//i.test(path);
	return !isUrl && /^[^\r\n]+\.build$/i.test(path) ? path : undefined;
}

async function readBuildFile(path: string): Promise<string> {
	let text: string;
	try {
		if ((await stat(path)).size > MAX_DECODED_BYTES)
			throw new BuildFileGuideError("That .build file is too large.");
		text = textOf(await readFile(path));
	} catch (err) {
		if (err instanceof BuildFileGuideError) throw err;
		throw new BuildFileGuideError(`Could not open the file ${basename(path)}`);
	}
	if (!looksLikeBuildFile(text))
		throw new BuildFileGuideError(NOT_A_BUILD_FILE_MESSAGE);
	return text;
}

/**
 * Checks what a build needs before the engine runs: a readable code, pobb.in link or `.build` file
 * (guide only), on a 1.0 tree, without weapon set 3 active. A link is fetched here, once.
 */
export async function checkAnswer(
	side: AnswerSide,
	answer: string,
): Promise<string> {
	const path = buildFilePath(answer);
	if (side === "mine" && (path !== undefined || looksLikeBuildFile(answer)))
		throw new BuildFileGuideError(BUILD_FILE_AS_MINE_MESSAGE);
	const text = path === undefined ? answer : await readBuildFile(path);
	if (looksLikeBuildFile(text)) {
		assertBuildFileGuidesSupported();
		parseBuildFile(text);
		return text;
	}
	const code = await resolveBuildInput(text);
	let xml: string;
	try {
		xml = xmlFromCode(code);
	} catch (err) {
		if (err instanceof DecodeError && err.incomplete)
			throw new DecodeError(NOT_A_CODE_MESSAGE);
		throw err;
	}
	const options =
		side === "guide"
			? ({ label: "Guide build", side: "guide" } as const)
			: ({ label: "User build", side: "user" } as const);
	assertComparedTreeVersion(xml, options);
	assertSupportedTreeVersions(xml, options);
	assertNoActiveWeaponSet3(xml, options);
	return code;
}
