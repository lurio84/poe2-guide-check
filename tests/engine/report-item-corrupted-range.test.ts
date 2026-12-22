import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-11-item-lines: a corruption's multiplier (`{corruptedRange:x}`) is part of the value, with or without a
// range on the line. The truth is PoB's own build exporter.

const RING = `Rarity: RARE
Corrupt Loop
Ruby Ring
Implicits: 1
{range:0.5}{corruptedRange:1.2}+(20-30)% to Fire Resistance
{corruptedRange:1.22}+100 to maximum Life
{corruptedRange:1.22}{range:1}+(30-40)% to Cold Resistance
+50 to maximum Mana
Corrupted`;

let host: EngineHost;
beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

test("[R-11-item-lines] a corrupted roll is shown with its multiplier, as PoB shows it", async () => {
	const xml = decodeShareCode(
		readFileSync("tests/fixtures/F4/user.txt", "utf8"),
	)
		.replace(/(itemId=")\d+("[^>]* name="Ring 1"\/>)/g, "$1901$2")
		.replace(
			/<ItemSet id="1"/,
			`<Item id="901">\n${RING}\n</Item>\n<ItemSet id="1"`,
		);
	const { buildId } = await host.call<{ buildId: number }>("load", { xml });
	const facts = await host.call<BuildFacts>("facts", { buildId });
	const { json } = await host.call<{ json: string }>("exportBuildFile", {});
	const pob = (
		JSON.parse(json) as {
			inventory_slots: { inventory_id: string; additional_text: string }[];
		}
	).inventory_slots.find((s) => s.inventory_id === "Ring1")?.additional_text;
	const text = facts.items.slots.find((s) => s.slot === "Ring 1")?.item?.text;
	const shown = (text ?? "").split("\n");
	expect(shown).toContain("+122 to maximum Life");
	for (const line of shown.slice(
		shown.findIndex((l) => l.startsWith("Implicits:")) + 1,
		-1,
	))
		expect(pob).toContain(`{${line}}`);
}, 120_000);
