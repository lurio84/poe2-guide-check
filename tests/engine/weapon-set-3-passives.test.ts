import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { replaceChecked } from "./_synthetic-weapons.ts";

// R-33f rule 3 (spec/R-33.md): with both main skills in weapon set 3 its passives are measured (R-17q).
// User: the F5 user on Pounce (group 9, set 3 only) without its set-3 passives. Guides: that same build plus
// one Strength passive next to its tree, in set 3 or in set 1.

/** Percentage points, as tests/engine/loop-items.test.ts. */
const TOL = 0.01;
const STRENGTH = 38876;

const USER = (() => {
	const xml = replaceChecked(
		decodeShareCode(readFileSync("tests/fixtures/F5/user.txt", "utf8")),
		/mainSocketGroup="\d+"/,
		'mainSocketGroup="9"',
	);
	const set3 = /<WeaponSet3 nodes="([^"]+)"/.exec(xml)?.[1]?.split(",") ?? [];
	if (!set3.includes(String(STRENGTH))) throw new Error("fixture changed");
	const kept = /<Spec [^>]*\bnodes="([^"]*)"/
		.exec(xml)?.[1]
		?.split(",")
		.filter((id) => !set3.includes(id));
	return replaceChecked(
		replaceChecked(xml, /<WeaponSet3 nodes="[^"]*"/, '<WeaponSet3 nodes=""'),
		/(<Spec [^>]*\bnodes=")[^"]*"/,
		`$1${kept?.join(",")}"`,
	);
})();
const withStrength = (set: 1 | 3) =>
	replaceChecked(
		replaceChecked(USER, /(<Spec [^>]*\bnodes=")/, `$1${STRENGTH},`),
		new RegExp(`(<WeaponSet${set} nodes=")([^"]*)"`),
		set === 3 ? `$1${STRENGTH}"` : `$1${STRENGTH},$2"`,
	);

describe("set-3 passives with both main skills in set 3 (R-33f rule 3)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	async function ehp(xml: string): Promise<number> {
		const { buildId } = await host.call<{ buildId: number }>("load", { xml });
		const { output } = await host.call<{ output: { TotalEHP: number } }>(
			"calc",
			{ buildId, keys: ["TotalEHP"] },
		);
		return output.TotalEHP;
	}

	test.each([3, 1] as const)(
		"[R-33f] a passive of set %i gives the EHP it really gives in set 3",
		async (set) => {
			const guide = withStrength(set);
			const real = ((await ehp(guide)) / (await ehp(USER)) - 1) * 100;
			if (set === 3) expect(real).toBeGreaterThan(0.1);
			else expect(real).toBe(0);

			const r = await compareReport(host, guide, USER);
			expect(r.basis.mainSkillWeaponSet).toBe(3);
			const row = r.rows.find((x) => x.key === `node:${STRENGTH}`);
			expect(row?.weaponSet).toBe(set);
			expect(
				Math.abs((row?.ehpPercent ?? Number.NaN) - real),
				`got ${row?.ehpPercent}, really ${real}`,
			).toBeLessThan(TOL);
			const unit = r.units.find((u) => u.kind === "tree" && u.op === "add");
			expect(unit).toMatchObject({ measuredBy: "compare", weaponSet: set });
		},
		300_000,
	);
});
