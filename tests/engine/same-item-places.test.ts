import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import {
	addItems,
	itemBench,
	pct,
	slots,
	socket,
	TOL,
	xmlOf,
} from "./_item-edits.ts";

const trees = { guide: "1_0", user: "1_0", same: true };
const okVersion: VersionCheck = {
	tree: trees,
	target: trees,
	ok: true,
	warnings: [],
};

// spec/R-07.md "Same item in another slot": the same-named jewel in another socket, and the places the texts name.
const jewel = (id: number, name: string, base: string, mod: string) =>
	`<Item id="${id}">\nRarity: RARE\n${name}\n${base}\nImplicits: 0\n${mod}\n</Item>\n`;
const LOW = 981;
const HIGH = 982;
const OTHER = 983;
// F4 guide: jewel sockets 29123 and 38615; charm limit 2; charms 8 Stone, 17 Thawing, 15 Silver.
const BASE = addItems(
	xmlOf("F4/guide.txt"),
	jewel(LOW, "Fire Eye", "Ruby", "4% increased maximum Life") +
		jewel(HIGH, "Fire Eye", "Ruby", "15% increased maximum Life") +
		jewel(OTHER, "Cold Eye", "Sapphire", "9% increased maximum Energy Shield"),
);
const jewels = (xml: string, a: number, b: number) =>
	socket(socket(xml, 29123, a), 38615, b);

describe("the places of a paired item", () => {
	let host: EngineHost;
	const { report, oracle } = itemBench(() => host);
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-07] a same-named jewel in another socket is measured in the user's socket, and the texts name both places", async () => {
		const guide = jewels(BASE, HIGH, OTHER);
		const user = jewels(
			slots(BASE, { "Charm 1": 17, "Charm 2": 15, "Charm 3": 0 }),
			OTHER,
			LOW,
		);
		const r = await report(guide, user, "none");
		const units = r.units.filter((u) => u.kind === "jewel");
		expect(units).toMatchObject([
			{ nodeId: 38615, guideNodeId: 29123, measuredBy: "loop" },
		]);
		const expected = pct(
			await oracle(r, user, "ehp"),
			await oracle(r, jewels(user, OTHER, HIGH), "ehp"),
		);
		expect(expected).toBeGreaterThan(0.1);
		const got = units[0]?.measuredBy === "loop" ? units[0].ehpPct : Number.NaN;
		expect(Math.abs(got - expected)).toBeLessThan(TOL);
		// The guide's Stone charm (Charm 1) against the user's Silver one (Charm 2).
		expect(r.rows.find((x) => x.key === "slot:Charm 2")?.name).toMatch(
			/, Charm 2 \(guide: Charm 1\)$/,
		);
		const text = renderMarkdown(buildFullReport(r, okVersion));
		expect(text).toContain(
			"jewel (socket 38615 / guide socket 29123): Fire Eye",
		);
		expect(text).toContain("item (Charm 2 / guide Charm 1): ");
	});
});
