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

/** Node's wording for a file it cannot open: `ENOENT: no such file or directory, open 'x.txt'`. */
const READ_FAILURE =
	/\b(ENOENT|EISDIR|EACCES|EPERM|EBUSY): [^,\r\n]*, (?:open|read)\b(?: '[^'\r\n]*')?/g;
const READ_FAILURES: Readonly<Record<string, string>> = {
	ENOENT: "file not found",
	EISDIR: "it is a folder, not a file",
	EACCES: "no permission to read it",
	EPERM: "no permission to read it",
	EBUSY: "another program is using it",
};
const WRITE_FAILURES: Readonly<Record<string, string>> = {
	ENOENT: "its folder was not found",
	EISDIR: "it is a folder, not a file",
	EACCES: "no permission to write it",
	EPERM: "no permission to write it, or the file is read-only",
	EBUSY: "another program is using it",
	ENOSPC: "the disk is full",
};

/** `text` with every local path cut down to its file name. */
export function hideFolders(text: string): string {
	return text
		.replace(HOME_AT_END, "the home folder")
		.replace(LUA_FOLDERS, "")
		.replace(WINDOWS_FOLDERS, "")
		.replace(POSIX_FOLDERS, "");
}

/** A message about an input file, with the failed read in plain words. Not for a write: Node says "open" there too. */
export function plainReadFailure(text: string): string {
	return text.replace(
		READ_FAILURE,
		(found, code: string) => READ_FAILURES[code] ?? found,
	);
}

/** Waits for a write of the file at `path`; when it fails, the error names the file and says it is a write. */
export async function writing(
	path: string,
	write: Promise<void>,
): Promise<void> {
	try {
		await write;
	} catch (err) {
		const code = String((err as NodeJS.ErrnoException).code ?? "");
		const reason =
			WRITE_FAILURES[code.replace("ERR_FS_", "")] ??
			(err instanceof Error ? err.message : String(err));
		throw new Error(`Failed to write "${path}": ${reason}`, { cause: err });
	}
}

/** Path of Building's colour codes: `^1`, `^xFF9922`. */
const COLOUR_CODES = /\^(?:x[0-9A-Fa-f]{6}|\d)/g;
/** The engine stopped; what it printed before that follows, and the reason is in there. */
const ENGINE_EXIT = /\bengine exited with code \S+$/;
/** A line the engine program itself wrote, not the log: `luajit.exe: not enough memory`. */
const ENGINE_LAST_WORDS = /\bluajit(?:\.exe)?: |^PANIC: /;
/** What follows is a trace or a log, not a reason. */
const DETAIL_START = /^(?:stack traceback:|--- )/;

/** The line of `rest` that finishes `first`: a heading ("...:") or an engine exit says nothing alone. */
function reasonAfter(first: string, rest: readonly string[]): string {
	const exited = ENGINE_EXIT.test(first);
	if (!exited && !first.endsWith(":")) return "";
	const own = exited
		? rest.find((line) => ENGINE_LAST_WORDS.test(line))
		: undefined;
	const reason = own ?? rest[0] ?? "";
	if (reason === "" || DETAIL_START.test(reason)) return "";
	return `${exited ? ":" : ""} ${reason}`;
}

/**
 * An error's message on one line: its first line, with the next one when the first only announces it
 * (a trace or an engine log may follow), without folders or colour codes.
 * A `ParseError` is about the build and may list its sets: it comes whole.
 */
export function clientMessage(err: unknown): string {
	const message = err instanceof Error ? err.message : String(err);
	if (err instanceof ParseError) return message;
	const [first = "", ...rest] = message
		.replace(COLOUR_CODES, "")
		.split(/[\r\n]+/)
		.map((line) => line.trim())
		.filter((line) => line !== "");
	const plain = hideFolders(first + reasonAfter(first, rest)).trim();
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
