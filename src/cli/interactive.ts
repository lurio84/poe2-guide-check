/** R-26: guided mode for double-clicking poe2gc.cmd (no arguments, stdin is a terminal). */
import { normalize } from "node:path";
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";

export type InteractivePreset = "pinnacle-boss" | "mapping" | "none";

export interface InteractiveRun {
	guide: string;
	mine: string;
	preset: InteractivePreset;
	outDir: string;
}

export type AnswerSide = "guide" | "mine";

export interface InteractiveDeps {
	input: Readable;
	output: Writable;
	/** Turns one answer into the text to compare; throws an Error with a plain message when it cannot be used. */
	check: (side: AnswerSide, answer: string) => string | Promise<string>;
	/** Runs the comparison and writes the report files; throws an Error with a plain message on failure. */
	runner: (run: InteractiveRun) => Promise<{ htmlPath: string }>;
	/** Opens a file in the default program; receives the path as a single argument. */
	opener: (path: string) => void | Promise<void>;
	/** Folder that holds one sub-folder per run, e.g. <zip folder>/reports. */
	reportsDir: string;
	now?: () => Date;
	/** Silence (ms) that ends a paste of several lines. */
	pasteQuietMs?: number;
}

export const GUIDE_PROMPT =
	"Paste the guide's Path of Building code or pobb.in link, or drag its .build file here, then press Enter: ";
export const MINE_PROMPT =
	'Paste your character\'s code or pobb.in link (poe.ninja: your character, the copy icon next to "Import code for Path of Building"), then press Enter: ';
export const PRESET_PROMPT =
	"Preset? [1] pinnacle boss (default) [2] mapping [3] none: ";
export const CLOSE_PROMPT = "Press Enter to close";
export const PRESET_AGAIN =
	"Type 1, 2 or 3 (or nothing for 1), then press Enter: ";
export const FINISH_PASTE_PROMPT =
	"That was more than one line. Press Enter to finish: ";
export const AGAIN: Readonly<Record<AnswerSide, string>> = {
	guide: "Paste the guide again, then press Enter: ",
	mine: "Paste your character's code again, then press Enter: ",
};

export function parsePresetChoice(text: string): InteractivePreset | undefined {
	const t = text.trim().toLowerCase();
	if (t === "" || t === "1" || t === "pinnacle boss" || t === "pinnacle-boss")
		return "pinnacle-boss";
	if (t === "2" || t === "mapping") return "mapping";
	if (t === "3" || t === "none") return "none";
	return undefined;
}

function stamp(d: Date): string {
	const p = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Lines of `input`; a paste with line breaks arrives as several of them, one right after the other. */
function lineReader(input: Readable, quietMs: number) {
	const rl = createInterface({ input, terminal: false });
	const queue: string[] = [];
	let lastLineAt = 0;
	let closed = false;
	let waiter: ((line: string | undefined) => void) | undefined;
	const settle = (line: string | undefined) => {
		const w = waiter;
		waiter = undefined;
		w?.(line);
	};
	rl.on("line", (line) => {
		lastLineAt = Date.now();
		if (waiter) settle(line);
		else queue.push(line);
	});
	rl.on("close", () => {
		closed = true;
		settle(undefined);
	});
	return {
		/** The next line, or undefined when the input is closed. */
		next(): Promise<string | undefined> {
			const line = queue.shift();
			if (line !== undefined || closed) return Promise.resolve(line);
			return new Promise((resolve) => {
				waiter = resolve;
			});
		},
		/** Drops the blank lines that came with the previous paste. */
		dropBlank(): void {
			while (queue[0]?.trim() === "") queue.shift();
		},
		/** Takes every line that is waiting or still arriving, until none has come for `quietMs`. */
		async rest(): Promise<string[]> {
			const lines: string[] = [];
			for (;;) {
				lines.push(...queue.splice(0));
				const wait = lastLineAt + quietMs - Date.now();
				if (closed || wait <= 0) return lines;
				await new Promise((resolve) => setTimeout(resolve, wait));
			}
		},
		close: () => rl.close(),
	};
}

/** Returns the process exit code. Never rejects: every failure ends with "Press Enter to close". */
export async function runInteractive(deps: InteractiveDeps): Promise<number> {
	const { output } = deps;
	const reader = lineReader(deps.input, deps.pasteQuietMs ?? 250);
	const line = async (): Promise<string> => {
		const next = await reader.next();
		if (next === undefined) throw new Error("No input was received.");
		return next;
	};
	const tryAnswer = async (
		side: AnswerSide,
		answer: string,
	): Promise<{ text: string } | { problem: string }> => {
		if (answer.trim() === "") return { problem: "Nothing was pasted." };
		try {
			return { text: await deps.check(side, answer.trim()) };
		} catch (err) {
			return { problem: err instanceof Error ? err.message : String(err) };
		}
	};
	/** One answer. A paste with line breaks belongs to this question whole, never to the next one. */
	const readAnswer = async (side: AnswerSide) => {
		let answer = await line();
		const single = await tryAnswer(side, answer);
		if ("text" in single) return single;
		const more = await reader.rest();
		if (more.length === 0) return single;
		answer = [answer, ...more].join("\n");
		const whole = await tryAnswer(side, answer);
		if ("text" in whole) return whole;
		// The last line of a paste stays in the window until Enter is pressed.
		output.write(`\n${FINISH_PASTE_PROMPT}`);
		answer = [answer, await line(), ...(await reader.rest())].join("\n");
		return tryAnswer(side, answer);
	};
	const askBuild = async (
		side: AnswerSide,
		prompt: string,
	): Promise<string> => {
		reader.dropBlank();
		output.write(prompt);
		for (;;) {
			const result = await readAnswer(side);
			if ("text" in result) return result.text;
			output.write(`\n${result.problem}\n${AGAIN[side]}`);
		}
	};
	const askPreset = async (): Promise<InteractivePreset> => {
		await reader.rest(); // a blank line left over from the paste is not a choice
		output.write(PRESET_PROMPT);
		for (;;) {
			const preset = parsePresetChoice(await line());
			if (preset) return preset;
			await reader.rest();
			output.write(PRESET_AGAIN);
		}
	};

	let code = 0;
	try {
		const guide = await askBuild("guide", GUIDE_PROMPT);
		const mine = await askBuild("mine", MINE_PROMPT);
		const preset = await askPreset();
		const outDir = `${deps.reportsDir}/${stamp((deps.now ?? (() => new Date()))())}`;
		output.write("\nComparing, this can take a minute...\n");
		const { htmlPath } = await deps.runner({ guide, mine, preset, outDir });
		output.write(`\nReport saved in ${normalize(outDir)}\n`);
		try {
			await deps.opener(htmlPath);
			output.write("Opening report.html in your browser.\n");
		} catch {
			output.write(`Could not open the browser. Open this file: ${htmlPath}\n`);
		}
	} catch (err) {
		code = 1;
		const message = err instanceof Error ? err.message : String(err);
		output.write(`\nSomething went wrong: ${message}\n`);
	}
	await reader.rest(); // only an Enter pressed after this line closes the window
	output.write(`\n${CLOSE_PROMPT}`);
	await reader.next();
	output.write("\n");
	reader.close();
	return code;
}
