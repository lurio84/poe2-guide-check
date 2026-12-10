/** R-26: guided mode for double-clicking poe2gc.cmd (no arguments, stdin is a terminal). */
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";

export type InteractivePreset = "pinnacle-boss" | "mapping" | "none";

export interface InteractiveRun {
	guide: string;
	mine: string;
	preset: InteractivePreset;
	outDir: string;
}

export interface InteractiveDeps {
	input: Readable;
	output: Writable;
	/** Runs the comparison and writes the report files; throws an Error with a plain message on failure. */
	runner: (run: InteractiveRun) => Promise<{ htmlPath: string }>;
	/** Opens a file in the default program; receives the path as a single argument. */
	opener: (path: string) => void | Promise<void>;
	/** Folder that holds one sub-folder per run, e.g. <zip folder>/reports. */
	reportsDir: string;
	now?: () => Date;
}

export const GUIDE_PROMPT =
	"Paste the guide's Path of Building code or pobb.in link, then press Enter: ";
export const MINE_PROMPT =
	'Paste your character\'s code or pobb.in link (poe.ninja: your character, the copy icon next to "Import code for Path of Building"), then press Enter: ';
export const PRESET_PROMPT =
	"Preset? [1] pinnacle boss (default) [2] mapping [3] none: ";
export const CLOSE_PROMPT = "Press Enter to close";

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

/** Returns the process exit code. Never rejects: every failure ends with "Press Enter to close". */
export async function runInteractive(deps: InteractiveDeps): Promise<number> {
	const { output } = deps;
	const rl = createInterface({ input: deps.input, terminal: false });
	const queue: string[] = [];
	let closed = false;
	let waiter: ((line: string | undefined) => void) | undefined;
	rl.on("line", (line) => {
		if (waiter) {
			const w = waiter;
			waiter = undefined;
			w(line);
		} else queue.push(line);
	});
	rl.on("close", () => {
		closed = true;
		if (waiter) {
			const w = waiter;
			waiter = undefined;
			w(undefined);
		}
	});
	const readLine = (): Promise<string | undefined> => {
		const next = queue.shift();
		if (next !== undefined) return Promise.resolve(next);
		if (closed) return Promise.resolve(undefined);
		return new Promise((resolve) => {
			waiter = resolve;
		});
	};
	const ask = async (prompt: string): Promise<string> => {
		output.write(prompt);
		const line = await readLine();
		if (line === undefined) throw new Error("No input was received.");
		return line.trim();
	};

	let code = 0;
	try {
		const guide = await ask(GUIDE_PROMPT);
		if (!guide) throw new Error("Nothing was pasted for the guide.");
		const mine = await ask(MINE_PROMPT);
		if (!mine) throw new Error("Nothing was pasted for your character.");
		const presetText = await ask(PRESET_PROMPT);
		const preset = parsePresetChoice(presetText);
		if (!preset)
			throw new Error(
				`"${presetText}" is not a preset choice. Type 1, 2 or 3.`,
			);
		const outDir = `${deps.reportsDir}/${stamp((deps.now ?? (() => new Date()))())}`;
		output.write("\nComparing, this can take a minute...\n");
		const { htmlPath } = await deps.runner({ guide, mine, preset, outDir });
		output.write(`\nReport saved in ${outDir}\n`);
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
	output.write(`\n${CLOSE_PROMPT}`);
	await readLine();
	output.write("\n");
	rl.close();
	return code;
}
