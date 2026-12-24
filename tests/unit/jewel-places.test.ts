import { describe, expect, test } from "vitest";
import { choosePlace, placeText } from "../../src/compare/jewel-places.ts";

const at = (nodeId: number, dpsPct: number, ehpPct: number, points = 0) => ({
	nodeId,
	points,
	path: [],
	dps: dpsPct,
	dpsPct,
	ehp: ehpPct,
	ehpPct,
});

describe("which socket a guide jewel is measured in (R-08-jewel-place)", () => {
	test("[R-08-jewel-place] the best of the user's own sockets when it is a gain", () => {
		const own = [at(1, 3, 0), at(2, 5, -1), at(3, 4, -3)];
		expect(choosePlace(own, [at(9, 50, 0, 1)])?.nodeId).toBe(2);
	});

	test("[R-08-jewel-place] the nearest new socket when the own one is no gain and the new one is", () => {
		expect(choosePlace([at(1, -5, 1)], [at(9, 2, 0, 4)])?.nodeId).toBe(9);
		expect(choosePlace([], [at(8, 1, 0, 4), at(9, 2, 0, 4)])?.nodeId).toBe(9);
	});

	test("[R-08-jewel-place] no gain anywhere: the user's own socket; no socket at all: nothing", () => {
		expect(choosePlace([at(1, -5, 1)], [at(9, -2, 0, 4)])?.nodeId).toBe(1);
		expect(choosePlace([], [at(9, -2, 0, 4)])?.nodeId).toBe(9);
		expect(choosePlace([], [])).toBeUndefined();
	});

	test("[R-08-jewel-place] the place in words", () => {
		const place = (points: number, replaces?: string) =>
			placeText({ nodeId: 1, points, ...(replaces ? { replaces } : {}) });
		expect(place(0, "Heart of the Well")).toBe("replaces Heart of the Well");
		expect(place(0)).toBe("in your empty socket");
		expect(place(1)).toBe("1 point to a new socket");
		expect(place(4)).toBe("4 points to a new socket");
	});
});
