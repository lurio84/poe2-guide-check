import { loadToolInfo } from "../version.ts";

/** What `--version` prints: this tool's version and the pinned Path of Building 2 commit. */
export function versionLine(): string {
	const { version, pob2Commit } = loadToolInfo();
	return `poe2-guide-check ${version} (Path of Building 2 ${pob2Commit})`;
}
