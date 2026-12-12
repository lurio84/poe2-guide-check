import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";

// R-32a: real game `.build` files (Mobalytics/Maxroll downloads, seen on 9 files 2026-12-12) differ from
// PoB's exporter output: charms on `Charm1` slot_x 0..2 (exporter: `Flask1` slot_x 2..4), no
// `weapon_set` on base nodes (exporter: 0), no `slot_y`. Rewriting the F2 guide's export into that
// dialect must rebuild the same build.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
type Slot = { inventory_id: string; slot_x: number; slot_y?: number };
type Raw = {
	passives: { id: string; weapon_set?: number }[];
	inventory_slots: Slot[];
};

function toGameDialect(json: string): { text: string; charms: number } {
	const raw = JSON.parse(json) as Raw;
	let charms = 0;
	for (const p of raw.passives) if (p.weapon_set === 0) delete p.weapon_set;
	for (const s of raw.inventory_slots) {
		delete s.slot_y;
		if (s.inventory_id === "Flask1" && s.slot_x >= 2) {
			s.inventory_id = "Charm1";
			s.slot_x -= 2;
			charms++;
		}
	}
	return { text: JSON.stringify(raw), charms };
}

describe("R-32a real-dialect .build files", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-32] F2 guide export rewritten as a game file (Charm1, no weapon_set 0, no slot_y) rebuilds the same XML", async () => {
		const orig = await host.call<{ buildId: number }>("load", {
			xml: xmlOf("F2/guide.txt"),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const game = toGameDialect(out.json);
		expect(game.charms).toBeGreaterThan(0);
		const a = await host.call<{ xml: string }>("fromBuildFile", {
			build: parseBuildFile(out.json),
		});
		const b = await host.call<{ xml: string }>("fromBuildFile", {
			build: parseBuildFile(game.text),
		});
		expect(b.xml).toBe(a.xml);
	}, 120_000);
});
