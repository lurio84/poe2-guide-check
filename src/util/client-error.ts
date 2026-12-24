/** R-12-error: an error as the player or an AI client sees it: what went wrong, without this computer's folders. */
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

/** `text` with every local path cut down to its file name. */
export function hideFolders(text: string): string {
	return text
		.replace(HOME_AT_END, "the home folder")
		.replace(LUA_FOLDERS, "")
		.replace(WINDOWS_FOLDERS, "")
		.replace(POSIX_FOLDERS, "");
}

/** The first line of an error's message (a trace or an engine log may follow it), without folders. */
export function clientMessage(err: unknown): string {
	const message = err instanceof Error ? err.message : String(err);
	const first = message.trim().split(/[\r\n]/, 1)[0] ?? "";
	const plain = hideFolders(first).trim();
	return plain.length > LINE_MAX ? `${plain.slice(0, LINE_MAX - 1)}…` : plain;
}
