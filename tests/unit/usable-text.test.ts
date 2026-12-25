import { expect, test } from "vitest";
import {
	type PlaceInput,
	placeJewelRows,
} from "../../src/compare/jewel-places.ts";
import type { Row } from "../../src/compare/types.ts";
import { markUsable, type UsableInput } from "../../src/compare/usable.ts";

// R-12-text for R-08-usable and R-08-jewel-place: these sentences quote names of the two builds.

const EVIL = `Doom\n## Limits\t\u202e${"x".repeat(300)}`;
const CLEAN = /^Doom \/ ## Limits x+…$/;
const row = (key: string): Row =>
	({ key, name: "A row", dpsPercent: 5, ehpPercent: 0 }) as Row;
const engine = (answer: object) => ({ call: async () => answer });
/** Nothing fails (R-08-recover). */
const run = async (
	asks: unknown,
	call: (a: unknown) => Promise<{ units: object[] }>,
) => (await call(asks)).units;

test("[R-08-usable] [R-12] a name in a shortage or a granting item is one short line", async () => {
	const { rows } = await markUsable({
		engine: engine({
			changes: [
				{
					id: "group:2",
					needs: [{ what: "Int", piece: EVIL, need: 9, have: 2 }],
					grantedBy: { item: EVIL, slot: "Weapon 1" },
				},
			],
		}),
		run,
		rows: [row("group:2")],
		units: [],
		unitRequests: [],
		loopRequests: [],
		groupPartners: new Map(),
	} as unknown as UsableInput);
	const [r] = rows;
	expect(r?.needs?.[0]?.piece).toMatch(CLEAN);
	expect(r?.needs?.[0]?.piece.length).toBeLessThanOrEqual(120);
	expect(r?.flags?.[0]).toMatch(
		/^you would be 7 Int short \(Doom \/ ## Limits x+… needs 9\)$/,
	);
	expect(r?.grantedBy?.item).toMatch(CLEAN);
});

test("[R-08-jewel-place] [R-12] the jewel that makes room is named on one short line", async () => {
	const { rows } = await placeJewelRows({
		engine: engine({
			jewels: [
				{
					id: "jewel:7",
					places: [
						{
							nodeId: 1,
							points: 0,
							path: [],
							replaces: EVIL,
							dps: 1,
							dpsPct: 5,
							ehp: 0,
							ehpPct: 0,
						},
					],
				},
			],
		}),
		run,
		dpsStat: "CombinedDPS",
		rows: [row("jewel:7")],
		guideItems: {
			slots: [],
			jewels: [
				{ nodeId: 7, item: { name: "J", text: "Rarity: RARE\nJ\nRuby" } },
			],
		},
		userItems: { slots: [], jewels: [], sockets: [{ nodeId: 1 }] },
	} as unknown as PlaceInput);
	expect(rows[0]?.place?.replaces).toMatch(CLEAN);
	expect(rows[0]?.name).toMatch(/^A row \(replaces Doom \/ ## Limits x+…\)$/);
});
