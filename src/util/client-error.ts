/** R-12-error: an error as the player or an AI client sees it: what went wrong, without this computer's folders. */
import { inspect } from "node:util";
import { ParseError } from "../parse.ts";
import { LINE_MAX } from "./text.ts";

/** A character of a folder name: a space can be one; a separator, a quote or a colon cannot. */
const NAME = `[^\\\\/\\r\\n"'<>|:*?]`;
/** `C:\…\`, `file:///C:/…/`, `\\server\share\…\`, up to the last separator before the file name. */
const WINDOWS_FOLDERS = new RegExp(
	`(?:(?:file:/*|\\\\\\\\[?.]\\\\)?(?<![A-Za-z])[A-Za-z]:|(?<![\\\\/:\\w])\\\\\\\\${NAME}+)(?:[\\\\/]+${NAME}+)*[\\\\/]+`,
	"g",
);
/** `/home/…/`; not a link's path, a ratio or a lone slash. */
const POSIX_FOLDERS =
	/(?:file:\/\/)?(?<![\w:/.~<\\])\/(?:[^\\/\s"'<>|:*?]+\/)+/g;
/** Lua shortens a long script path at its start: `...e\folder\lua/file.lua:12:`. */
const LUA_FOLDERS = new RegExp(
	`\\.{3}${NAME}*(?:[\\\\/]+${NAME}+)*[\\\\/](?=[\\w.-]+\\.lua\\b)`,
	"g",
);
/** A home folder that ends the path: here the last part is the account's name. */
const HOME_AT_END = new RegExp(
	`(?:[A-Za-z]:)?[\\\\/]+(?:Users|home)[\\\\/]+${NAME}+[\\\\/]*(?=$|["'<>|:*?\\r\\n])`,
	"gi",
);

/** Node's wording for a file it cannot read: `ENOENT: no such file or directory, open 'x.txt'`. */
const READ_FAILURE =
	/\b(ENOENT|EISDIR|EACCES|EPERM|EBUSY): [^,\r\n]*, (?:open|read)\b(?: '[^'\r\n]*')?/g;
const READ_FAILURES: Readonly<Record<string, string>> = {
	ENOENT: "file not found",
	EISDIR: "it is a folder, not a file",
	EACCES: "no permission to read it",
	EPERM: "no permission to read it",
	EBUSY: "another program is using it",
};

/** `text` with every local path cut down to its file name, and a failed read in plain words. */
export function hideFolders(text: string): string {
	return text
		.replace(
			READ_FAILURE,
			(found, code: string) => READ_FAILURES[code] ?? found,
		)
		.replace(HOME_AT_END, "the home folder")
		.replace(LUA_FOLDERS, "")
		.replace(WINDOWS_FOLDERS, "")
		.replace(POSIX_FOLDERS, "");
}

/**
 * The first line of an error's message (a trace or an engine log may follow it), without folders.
 * A `ParseError` is about the build and may list its sets: it comes whole.
 */
export function clientMessage(err: unknown): string {
	const message = err instanceof Error ? err.message : String(err);
	if (err instanceof ParseError) return message;
	const first = message.trim().split(/[\r\n]/, 1)[0] ?? "";
	const plain = hideFolders(first).trim();
	return plain.length > LINE_MAX ? `${plain.slice(0, LINE_MAX - 1)}…` : plain;
}

/**
 * What to tell the player when the engine program itself did not start; undefined when it did. Node
 * reports a missing program later (`EngineHost.startError`) and throws at once for one it cannot run.
 */
export function engineStartMessage(
	startError: Error | undefined,
	thrown: unknown,
): string | undefined {
	const err = (startError ?? thrown) as NodeJS.ErrnoException | undefined;
	if (!err?.syscall?.startsWith("spawn")) return undefined;
	return err.code === "ENOENT"
		? "The Path of Building engine could not start: its program (luajit) was not found. Extract the download again, and check that your antivirus has not removed the file."
		: `The Path of Building engine could not start (${err.code}). Check that your antivirus is not blocking its program (luajit).`;
}

/** With `POE2GC_DEBUG=1`, the whole error on stderr, local paths included. */
export function printDebugDetail(err: unknown): void {
	if (process.env.POE2GC_DEBUG === "1") {
		process.stderr.write(`${inspect(err)}\n`);
	}
}
