import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, test } from "vitest";
import {
	buildFileErrorCode,
	classifyGuide,
} from "../../browser/worker/guide-input.ts";
import {
	BUILD_FILE_AS_MINE_MESSAGE,
	BuildFileGuideError,
} from "../../src/input/build-file-guide.ts";

// R-32d (spec/R-32.md): `.build` guides in the browser app. The page helpers are read from the
// page's own script; the mock worker runs in a vm with a fake `self`; the worker's input
// classification is called directly. The engine side is in tests/engine/browser-build-file.test.ts.

const page = readFileSync(
	new URL("../../browser/page/index.html", import.meta.url),
	"utf8",
);
const mockSource = readFileSync(
	new URL("../../browser/page/mock-worker.js", import.meta.url),
	"utf8",
);
const protocol = readFileSync(
	new URL("../../browser/page/protocol.md", import.meta.url),
	"utf8",
);

const MIN_BUILD = JSON.stringify({ version: 1, name: "x" });

const helpers = (() => {
	const m =
		/BUILD-FILE-HELPERS:start\r?\n([\s\S]*?)\/\/ BUILD-FILE-HELPERS:end/.exec(
			page,
		);
	if (!m) throw new Error("page helpers not found");
	return new Function(
		"MAX_BUILD_FILE",
		`${m[1]}\nreturn { looksLikeBuildText, tooBig };`,
	)(2 * 1024 * 1024) as {
		looksLikeBuildText: (t: string) => boolean;
		tooBig: (t: string) => boolean;
	};
})();

function runMock(msg: unknown): Promise<Array<Record<string, unknown>>> {
	const posted: Array<Record<string, unknown>> = [];
	return new Promise((resolve) => {
		const self: Record<string, unknown> = {
			location: { href: "http://localhost/mock-worker.js" },
			postMessage: (m: Record<string, unknown>) => {
				posted.push(m);
				if (m.type === "result" || m.type === "error") resolve(posted);
			},
		};
		runInNewContext(mockSource, {
			self,
			URL,
			Promise,
			String,
			setTimeout: (f: () => void) => {
				f();
				return 0;
			},
			fetch: async () => ({
				ok: true,
				text: async () => "<html>sample</html>",
			}),
		});
		(self.onmessage as (ev: unknown) => void)({ data: msg });
	});
}

describe("R-32d page: a .build guide in the guide slot", () => {
	test("[R-32d] the page tells a .build text from a code by shape, as the worker does", () => {
		expect(helpers.looksLikeBuildText(MIN_BUILD)).toBe(true);
		expect(helpers.looksLikeBuildText(`\uFEFF \n${MIN_BUILD}\n`)).toBe(true);
		expect(helpers.looksLikeBuildText("eNrtfWtz2ziy6OfR")).toBe(false);
		expect(helpers.looksLikeBuildText("[1]")).toBe(false);
		expect(helpers.looksLikeBuildText("{ not json")).toBe(false);
	});

	test("[R-32d] a file over 2 MiB is too big, one just under is not", () => {
		expect(helpers.tooBig("a".repeat(2 * 1024 * 1024))).toBe(false);
		expect(helpers.tooBig("a".repeat(2 * 1024 * 1024 + 1))).toBe(true);
		// bytes, not characters
		expect(helpers.tooBig("\u00e9".repeat(1024 * 1024 + 1))).toBe(true);
	});

	test("[R-32d] the page wires the file button, the drop, the paste, the size and text checks", () => {
		expect(page).toContain('id="guide-file"');
		expect(page).toContain('id="guide-file-btn"');
		expect(page).toContain('id="guide-clear"');
		expect(page).toContain('gslot.addEventListener("drop"');
		expect(page).toContain('new TextDecoder("utf-8", { fatal: true })');
		expect(page).toContain("larger than 2 MiB");
		expect(page).toContain("not a text file");
		// the file text goes out unchanged; codes keep today's whitespace stripping
		expect(page).toContain(
			'const guide = guideFile ? guideFile.text : $("guide").value.replace(/\\s+/g, "");',
		);
	});

	test("[R-32d] a .build in the character slot is a field error with R-32c's message", () => {
		expect(page).toContain(BUILD_FILE_AS_MINE_MESSAGE);
		expect(page).toContain(
			'id === "mine" && looksLikeBuildText(raw)) return [false, "warn", BUILD_AS_MINE]',
		);
	});

	test("[R-32d] a file guide shows its name and the assumed-values note instead of the code", () => {
		expect(page).toContain(
			"Game build file: some guide values are assumed (see the report's warnings)",
		);
		expect(page).toContain('$("guide-file-name").textContent = guideFile.name');
		expect(page).toContain('$("guide").hidden = Boolean(guideFile)');
		expect(page).toMatch(/id="guide-clear"[^>]*><span>Clear<\/span>/);
	});

	test("[R-32d] step 1 names the download-build option and keeps the links line", () => {
		const step1 =
			/<h2>Copy the guide's code<\/h2><p>([^<]*(?:&[a-z]+;[^<]*)*)<\/p>/.exec(
				page,
			);
		expect(step1?.[1]).toContain("download build");
		expect(step1?.[1]).toContain("Links can't be opened from the browser.");
	});
});

describe("R-32d worker input and protocol", () => {
	test("[R-32d] a share code is a code, trimmed", () => {
		expect(classifyGuide("  eNrtfWtz2ziy6OfR  ", "eNrtfWtz2ziy6OfR")).toEqual({
			kind: "code",
			code: "eNrtfWtz2ziy6OfR",
		});
	});

	test("[R-32d] a .build as the character is refused with R-32c's message (bad_request)", () => {
		let err: unknown;
		try {
			classifyGuide(MIN_BUILD, MIN_BUILD);
		} catch (e) {
			err = e;
		}
		expect(err).toBeInstanceOf(BuildFileGuideError);
		expect((err as Error).message).toBe(BUILD_FILE_AS_MINE_MESSAGE);
		expect(buildFileErrorCode(err as BuildFileGuideError)).toBe("bad_request");
	});

	test("[R-32d] an unreadable .build is refused as bad_code with the 'Invalid .build file' message", () => {
		let err: unknown;
		try {
			classifyGuide(JSON.stringify({ nothing: true }), "eNrt");
		} catch (e) {
			err = e;
		}
		expect(err).toBeInstanceOf(BuildFileGuideError);
		expect((err as Error).message).toMatch(/^Invalid \.build file/);
		expect(buildFileErrorCode(err as BuildFileGuideError)).toBe("bad_code");
		expect(buildFileErrorCode(new BuildFileGuideError("1.0 data needed"))).toBe(
			"bad_request",
		);
	});

	test("[R-32d] protocol.md says run.guide is a share code or the text of a .build file", () => {
		expect(protocol).toContain("the text of a game `.build` file");
	});
});

describe("R-32d mock worker", () => {
	test("[R-32d] ?mock=1 accepts a .build guide text and returns the sample result", async () => {
		const out = await runMock({
			type: "run",
			guide: MIN_BUILD,
			user: "eNrtfWtz2ziy6OfR",
			preset: "none",
		});
		expect(out.at(-1)).toMatchObject({ type: "result" });
		expect(out.some((m) => m.type === "progress")).toBe(true);
	});

	test("[R-32d] ?mock=1 still accepts two codes, and refuses a .build as the character", async () => {
		const ok = await runMock({ type: "run", guide: "eNrt", user: "eNrt" });
		expect(ok.at(-1)).toMatchObject({ type: "result" });
		const bad = await runMock({ type: "run", guide: "eNrt", user: MIN_BUILD });
		expect(bad.at(-1)).toMatchObject({
			type: "error",
			code: "bad_request",
			message: BUILD_FILE_AS_MINE_MESSAGE,
		});
	});
});
