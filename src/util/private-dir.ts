import { lstat, mkdir, rm, writeFile } from "node:fs/promises";

/**
 * Creates `dir` (mode 0700 where the OS honours it) and refuses to use it unless it is a real
 * directory, not a symlink, and owned by the current user. Guards the shared temp location
 * against another local user pre-creating it as a symlink or a directory they control.
 */
export async function ensurePrivateDir(dir: string): Promise<void> {
	await mkdir(dir, { recursive: true, mode: 0o700 });
	const st = await lstat(dir);
	if (st.isSymbolicLink() || !st.isDirectory()) {
		throw new Error(`refusing to use ${dir}: not a real directory`);
	}
	if (typeof process.getuid === "function" && st.uid !== process.getuid()) {
		throw new Error(`refusing to use ${dir}: owned by another user`);
	}
}

/**
 * Writes a file without ever following a pre-existing link at `path`: exclusive create, and an
 * existing entry is removed (the link itself, not its target) and recreated.
 */
export async function writeFileFresh(
	path: string,
	data: string,
): Promise<void> {
	try {
		await writeFile(path, data, { encoding: "utf8", flag: "wx" });
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
		await rm(path, { force: true });
		await writeFile(path, data, { encoding: "utf8", flag: "wx" });
	}
}
