import { loadToolInfo, shortPob2 } from "../version.ts";

/** What `--version` prints: this tool's version and the pinned Path of Building 2. */
export function versionLine(): string {
	const { version, pob2Commit } = loadToolInfo();
	return `poe2-guide-check ${version} (Path of Building 2 ${shortPob2(pob2Commit)})`;
}
