import { describe, expect, test } from "vitest";
import { DecodeError } from "../../src/decode.ts";
import { runComparison } from "../../src/web/pipeline.ts";

describe("web pipeline input", () => {
	test("[R-21] invalid and empty codes throw DecodeError", async () => {
		await expect(
			runComparison({ guide: "not a code!!", mine: "x" }),
		).rejects.toBeInstanceOf(DecodeError);
		await expect(runComparison({ guide: "", mine: "" })).rejects.toBeInstanceOf(
			DecodeError,
		);
	});
});
