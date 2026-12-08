import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PRESET, type PresetName } from "../config/presets.ts";

/**
 * Report file paths for a compare_builds call (R-10c). An omitted preset means
 * DEFAULT_PRESET; explicit "none" keeps the hash of guide and user only.
 */
export function reportPathsFor(
	guide: string,
	user: string,
	preset: "none" | PresetName = DEFAULT_PRESET,
): { jsonPath: string; mdPath: string; htmlPath: string } {
	const key =
		preset !== "none" ? `${guide}\n${user}\n${preset}` : `${guide}\n${user}`;
	const hash = createHash("sha256").update(key).digest("hex").slice(0, 16);
	const dir = join(tmpdir(), "poe2gc");
	return {
		jsonPath: join(dir, `${hash}.json`),
		mdPath: join(dir, `${hash}.md`),
		htmlPath: join(dir, `${hash}.html`),
	};
}
