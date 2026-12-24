/** R-04b, R-26: full paths of the operating system's own programs; a bare name is never started. */
import { existsSync } from "node:fs";
import { win32 } from "node:path";

/** Used when the environment does not say where Windows is, or says something unusable. */
const DEFAULT_WINDOWS_DIR = "C:\\Windows";

/** Full path on a local drive; a relative, drive-relative (`C:x`, `\x`) or network path does not match. */
const LOCAL_PATH_RE = /^[A-Za-z]:[\\/]/;

/**
 * Full path of a program inside the Windows folder, e.g. `System32\tasklist.exe`, or undefined when
 * it is not there. The folder is `SystemRoot`, then `windir`, then `C:\Windows`; a value that is not
 * a full local path is skipped.
 */
export function windowsProgram(
	relativePath: string,
	env: Record<string, string | undefined> = process.env,
	exists: (path: string) => boolean = existsSync,
): string | undefined {
	for (const dir of [env.SystemRoot, env.windir, DEFAULT_WINDOWS_DIR]) {
		if (dir === undefined || !LOCAL_PATH_RE.test(dir)) continue;
		const file = win32.join(dir, relativePath);
		if (exists(file)) return file;
	}
	return undefined;
}
