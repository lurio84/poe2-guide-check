// What the page is told about a failed run (browser/page/protocol.md, `error`): one of a fixed set of
// codes, by the kind of the error and never by guessing from the build.

import { MainSkillNameError } from "../../src/compare/main-skill-choice.ts";
import { BuildFileGuideError } from "../../src/input/build-file-guide.ts";
import { ParseError } from "../../src/parse.ts";
import { UnsupportedTreeVersionError } from "../../src/version.ts";
import {
	UnsupportedMainSkillWeaponSetError,
	UnsupportedWeaponSetError,
} from "../../src/weapon-set-format.ts";
import { DownloadError } from "./download.ts";
import {
	buildFileErrorCode,
	GuideSetChoiceError,
	UnsupportedBuildFileError,
} from "./guide-input.ts";
import { DecodeError } from "./shims/decode.ts";
import {
	ENGINE_MEMORY_LIMIT,
	ENGINE_TIMEOUT,
	EngineError,
} from "./shims/host.ts";

/**
 * Lua says "not enough memory" (inside a plain engine error, with Path of Building's own text around
 * it); browsers say "Out of memory", "could not allocate memory", "Array buffer allocation failed".
 */
const OUT_OF_MEMORY =
	/\b(?:not enough|out of|allocate|enlarge) memory\b|allocation failed|\boom\b/i;

/** The page's code for an error that stopped a run. */
export function errorCode(err: unknown): string {
	const message = err instanceof Error ? err.message : String(err);
	if (err instanceof DecodeError) return "bad_code";
	if (err instanceof BuildFileGuideError) return buildFileErrorCode(err);
	if (err instanceof UnsupportedBuildFileError) return "unsupported_build_file";
	if (err instanceof UnsupportedTreeVersionError) return "unsupported_tree";
	if (err instanceof UnsupportedWeaponSetError) return "weapon_set_3";
	if (err instanceof UnsupportedMainSkillWeaponSetError)
		return "main_skill_weapon_set_3";
	if (err instanceof GuideSetChoiceError) return "bad_set";
	if (err instanceof MainSkillNameError) return "bad_skill";
	if (err instanceof ParseError)
		return /guide .* (matches|ambiguous)/i.test(message)
			? "bad_set"
			: "bad_code";
	if (err instanceof DownloadError)
		return err.damaged ? "download_damaged" : "download";
	if (OUT_OF_MEMORY.test(message)) return "too_heavy";
	if (err instanceof EngineError) {
		if (err.code === ENGINE_TIMEOUT) return "timeout";
		if (err.code === ENGINE_MEMORY_LIMIT) return "too_heavy";
	}
	// the downloaded engine is checked, so one that does not compile is one this browser cannot run
	if (err instanceof WebAssembly.CompileError) return "unsupported_browser";
	return "internal";
}
