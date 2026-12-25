import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { PRESETS } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

// R-09u (spec/R-09.md): which supports break Armour with the skill's own hits and give an Endurance Charge for
// it, read from PoB2. F5's user with one more support on Rending Dash, a Physical attack.
type Skill = { name: string; breakChargeSupports?: string[] };
const f5 = decodeShareCode(readFileSync("tests/fixtures/F5/user.txt", "utf8"));
const gem = (id: string, name: string) =>
	`<Gem level="1" quality="0" enabled="true" count="1" nameSpec="${name}" skillId="${id}"/>`;
const THREE = gem("SupportArmourBreakPlayerThree", "Armour Break III");
/** The build with `gems` after the named skill's own gem, wherever it is enabled. */
function withSupports(skill: string, gems: string, xml = f5): string {
	const out = xml.replaceAll(
		new RegExp(`<Gem [^>]*nameSpec="${skill}"[^>]*/>`, "g"),
		(m) => m + gems,
	);
	expect(out).not.toBe(xml);
	return out;
}

describe("supports that give Endurance Charges for breaking Armour (R-09u)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const breakers = async (xml: string, skill: string) => {
		await host.call("load", { xml });
		const { signals } = await host.call<{ signals: { skills: Skill[] } }>(
			"configSignals",
			{ values: PRESETS["pinnacle-boss"] },
		);
		const found = signals.skills.filter((s) => s.name === skill);
		expect(found.length).toBeGreaterThan(0);
		return [...new Set(found.flatMap((s) => s.breakChargeSupports ?? ["?"]))];
	};

	test("[R-09u] in PoB2's data only Armour Break II and III hold both the stat and the text", () => {
		const dir = join(runtimePaths().pob2, "src", "Data", "Skills");
		const gems = readdirSync(dir).flatMap((f) =>
			readFileSync(join(dir, f), "utf8")
				.split(/^skills\[/m)
				.filter(
					(t) =>
						t.includes(
							"endurance_charge_per_monster_power_on_full_armour_break",
						) && /description = ".*causing those Hits to Break Armour/.test(t),
				)
				.map((t) => /\n\tname = "([^"]+)"/.exec(t)?.[1]),
		);
		expect(gems.sort()).toEqual(["Armour Break II", "Armour Break III"]);
	});

	test("[R-09u] read on a Physical attack; not from the first tier, nor with a support that cannot break Armour", async () => {
		expect(await breakers(f5, "Rending Dash")).toEqual([]);
		expect(
			await breakers(withSupports("Rending Dash", THREE), "Rending Dash"),
		).toEqual(["Armour Break III"]);
		expect(
			await breakers(
				withSupports(
					"Rending Dash",
					gem("SupportArmourBreakPlayer", "Armour Break"),
				),
				"Rending Dash",
			),
		).toEqual([]);
		expect(
			await breakers(
				withSupports(
					"Rending Dash",
					THREE + gem("SupportArmourImplosionPlayer", "Armour Implosion"),
				),
				"Rending Dash",
			),
		).toEqual([]);
	}, 300_000);

	test("[R-09u] two weapons: Physical damage in either hand is enough, in none it is not", async () => {
		const sword = (lines: string) =>
			`Rarity: RARE\nTest\nGreatsword\nQuality: 0\nLevelReq: 0\nImplicits: 0\n${lines}`;
		const fire = sword("No Physical Damage\nAdds 50 to 60 Fire Damage");
		const physical = sword("Adds 50 to 80 Physical Damage");
		// F5's user holds item 6 in the main hand and item 8 in the off hand; other pieces add Physical damage to both.
		const bare = f5.replace(/^.*Adds \d+ to \d+ Physical Damage.*$/gm, "");
		const holding = (main: string, off: string) =>
			withSupports("Rending Dash", THREE, bare).replace(
				/(<Item\b[^>]*\bid="(6|8)"[^>]*>)[^<]*/g,
				(_, tag: string, id: string) => `${tag}\n${id === "6" ? main : off}\n`,
			);
		for (const [main, off, expected] of [
			[physical, fire, ["Armour Break III"]],
			[fire, physical, ["Armour Break III"]],
			[fire, fire, []],
		] as const)
			expect(await breakers(holding(main, off), "Rending Dash")).toEqual(
				expected,
			);
	}, 300_000);

	test("[R-09u] the player's profile switches the charges on, and a fresh load has them", async () => {
		// Charge Profusion II on Engage gives a charge of any kind, so without it the build has no other source.
		const plain = f5.replace(
			/<Gem [^>]*nameSpec="Charge Profusion II"[^>]*\/>/g,
			"",
		);
		const xml = withSupports("Rending Dash", THREE, plain);
		const report = await compareReport(host, plain, xml, {
			preset: "pinnacle-boss",
		});
		const { realisticConfig } = report;
		if (!realisticConfig) throw new Error("no profile");
		const { guide, user } = realisticConfig;
		expect(guide.values.useEnduranceCharges).toBeUndefined();
		expect(user.values.useEnduranceCharges).toBe(true);
		expect(user.rows.find((r) => r.key === "useEnduranceCharges")?.source).toBe(
			"Endurance Charges from Armour Break III",
		);
		const { buildId } = await host.call<{ buildId: number }>("load", { xml });
		await host.call("mutate", {
			buildId,
			kind: "configBatch",
			reset: true,
			values: user.values,
			questNodes: true,
			customMods: [],
			flasksAndCharms: "all",
		});
		const { output } = await host.call<{
			output: { EnduranceCharges: number };
		}>("calc", { buildId, keys: ["EnduranceCharges"] });
		expect(output.EnduranceCharges).toBeGreaterThan(0);
	}, 300_000);
});
