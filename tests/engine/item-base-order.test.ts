import { afterAll, beforeAll, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { addItems, slots, xmlOf } from "./_item-edits.ts";

// R-07-base-order (spec/R-07.md). The order PoB writes them in changes from one engine to the next, so
// four items: all in order by chance is unlikely.

const WORN = {
	"Weapon 2": "Blacksteel Tower Shield",
	"Weapon 2 Swap": "Array Buckler",
	Gloves: "Torn Gloves",
	Helmet: "Lace Hood",
};
const SLOTS = Object.keys(WORN);
const BASES = Object.values(WORN);

const lines = (base: string) =>
	["", "Runeforged ", "Runemastered "].map(
		(p, i) => `{base:${i + 1}}${p}${base}`,
	);
const item = (base: string, id: number) => `<Item id="${id}">
Rarity: UNIQUE
Test ${base}
${base}
Base Variant: Regular Base
Base Variant: Runeforged
Base Variant: Runemastered
Selected Base Variant: 1
${lines(base).join("\n")}
Implicits: 0
+10 to maximum Life
</Item>`;

let host: EngineHost;
beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

test("[R-07] the base lines of a unique with several bases come in order of their number", async () => {
	const xml = slots(
		addItems(
			xmlOf("F6/user.txt"),
			BASES.map((b, i) => item(b, 901 + i)).join("\n"),
		),
		{
			"Weapon 1": 0,
			"Weapon 1 Swap": 0,
			...Object.fromEntries(SLOTS.map((s, i) => [s, 901 + i])),
		},
	);
	const { buildId } = await host.call<{ buildId: number }>("load", { xml });
	const facts = await host.call<{
		items: { slots: { slot: string; item: { text: string; raw?: string } }[] };
	}>("facts", { buildId });
	const worn = SLOTS.map((s) => {
		const it = facts.items.slots.find((x) => x.slot === s)?.item;
		return (it?.raw ?? it?.text ?? "")
			.split("\n")
			.filter((l) => l.startsWith("{base:"));
	});
	expect(worn).toEqual(BASES.map(lines));
});
