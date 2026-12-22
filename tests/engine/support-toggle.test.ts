import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { CLEAN_VERSION, field, render } from "./_cards.ts";

// R-08-toggle (spec/R-08.md). Both sides are the F4 user's build with edits to its main group (Thrashing
// Vines with Concentrated Area, Rapid Casting II, Heft and Physical Mastery), so every unit is one of the
// edits; one test uses the real F4 guide. Expected numbers are never pasted and never the tool's: the same
// change is written into the user's XML, loaded fresh and read with PoB's `calc`. No preset, so both sides
// keep the user's saved config.

/** Percentage points, as tests/engine/loop-items.test.ts. */
const TOL = 0.01;

const xmlOf = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8"));
const USER = xmlOf("user");
const REAL_GUIDE = xmlOf("guide");

const CONC = "Concentrated Area";
const HEFT = "Heft";
const MASTERY = "Physical Mastery";
const BRUTALITY = "Brutality II";
const PROLONGED = "Prolonged Duration II";
const ZENITH = "Zenith II";
const ENTANGLE = "Entangle";

type Edit = (group: string) => string;

/** Applies `edits` to the skill group whose active gem is `skillId`; each edit must change it. */
function inGroup(skillId: string, xml: string, edits: Edit[]): string {
	const groups = xml.match(/<Skill [\s\S]*?<\/Skill>/g) ?? [];
	const old = groups.find((g) => g.includes(`skillId="${skillId}"`));
	if (!old) throw new Error(`no group with ${skillId}`);
	const next = edits.reduce((g, edit) => {
		const out = edit(g);
		if (out === g) throw new Error("fixture edit changed nothing");
		return out;
	}, old);
	return xml.replace(old, () => next);
}
/** The build with its main group edited. */
const main = (xml: string, ...edits: Edit[]) =>
	inGroup("ThrashingVinesPlayer", xml, edits);
const mine = (...edits: Edit[]) => main(USER, ...edits);

const gemRe = (name: string) =>
	new RegExp(`<Gem [^>]*nameSpec="${name}"[^>]*>`);
const attr =
	(name: string, key: string, value: string): Edit =>
	(g) =>
		g.replace(gemRe(name), (m) =>
			m.replace(new RegExp(` ${key}="[^"]*"`), ` ${key}="${value}"`),
		);
const off = (name: string) => attr(name, "enabled", "false");
const on = (name: string) => attr(name, "enabled", "true");
const without =
	(name: string): Edit =>
	(g) =>
		g.replace(gemRe(name), "");
/** Adds the gem as `source` saves it, enabled or not. */
const plus =
	(source: string, name: string, enabled = true): Edit =>
	(g) => {
		const gem = gemRe(name).exec(source)?.[0];
		if (!gem) throw new Error(`no gem ${name}`);
		return g.replace(
			"</Skill>",
			() => `${gem.replace(/ enabled="\w+"/, ` enabled="${enabled}"`)}</Skill>`,
		);
	};

type Unit = {
	kind: string;
	op?: string;
	name?: string;
	measuredBy: string;
	reason?: string;
	note?: string;
	dpsPct?: number;
	ehpPct?: number;
	setKey?: string;
	outsideMetric?: boolean;
};
const supports = (r: CompareReport) =>
	(r.units as unknown as Unit[]).filter((u) => u.kind === "support");
const support = (r: CompareReport, name: string): Unit => {
	const found = supports(r).filter((u) => u.name === name);
	expect(found, name).toHaveLength(1);
	return found[0] as Unit;
};
const markdown = (r: CompareReport) =>
	renderMarkdown(buildFullReport(r, CLEAN_VERSION));
/** The checklist line of a support unit. */
const listed = (r: CompareReport, name: string) =>
	markdown(r)
		.split("\n")
		.find((l) => l.startsWith("- support") && l.includes(`: ${name}`)) ?? "";
const rankedLines = (r: CompareReport) =>
	(markdown(r).split("## Ranked differences")[1] ?? "")
		.split("\n## ")[0]
		?.split("\n")
		.filter((l) => l.startsWith("|")) ?? [];
const supportRow = (r: CompareReport, name: string) => {
	const row = r.rows.find((x) => x.key === `support:5:${name}`);
	expect(row, name).toBeDefined();
	return row as { dpsPercent: number; illegal?: true };
};

describe("supports one side has disabled (R-08-toggle)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	const calc = async (xml: string) => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml,
			name: "t",
		});
		return (
			await host.call<{ output: Record<string, number> }>("calc", { buildId })
		).output;
	};
	/** PoB's change, in percent, from the user's build to the same build saved as `changed`. */
	const pob = async (r: CompareReport, user: string, changed: string) => {
		const before = await calc(user);
		const after = await calc(changed);
		const pct = (stat: string) => {
			const from = before[stat] as number;
			return (((after[stat] as number) - from) / Math.abs(from)) * 100;
		};
		return { dps: pct(r.dpsStat), ehp: pct("TotalEHP") };
	};
	/** Every named support carries PoB's number for `changed`; several names share one set, one has none. */
	const expectMeasured = async (
		r: CompareReport,
		user: string,
		changed: string,
		names: string[],
	) => {
		const want = await pob(r, user, changed);
		// The change has to be a visible one, or a unit that measures nothing would pass.
		expect(Math.abs(want.dps)).toBeGreaterThan(1);
		const units = names.map((n) => support(r, n));
		for (const u of units) {
			expect(u.measuredBy, u.name).toBe("loop");
			expect(Math.abs((u.dpsPct ?? Number.NaN) - want.dps)).toBeLessThan(TOL);
			expect(Math.abs((u.ehpPct ?? Number.NaN) - want.ehp)).toBeLessThan(TOL);
		}
		const keys = new Set(units.map((u) => u.setKey));
		expect(keys.size).toBe(1);
		if (names.length > 1) expect(units[0]?.setKey).toBeTruthy();
		else expect(units[0]?.setKey).toBeUndefined();
	};
	const expectUnmeasured = (r: CompareReport, name: string) => {
		const u = support(r, name);
		expect(u.measuredBy, name).toBe("none");
		expect(u).not.toHaveProperty("dpsPct");
		expect(u).not.toHaveProperty("setKey");
		expect(listed(r, name)).toContain("not measured");
	};

	describe("rule 1: enabled in the guide, disabled in the user's group", () => {
		test.fails("[R-08-toggle] a main-skill support the user has disabled is measured alone", async () => {
			const user = mine(off(CONC));
			const r = await compareReport(host, USER, user);
			expect(supports(r)).toHaveLength(1);
			await expectMeasured(r, user, USER, [CONC]);
		}, 120_000);

		test.fails("[R-08-toggle] with one support only the user has enabled it is a swap", async () => {
			const user = mine(off(CONC));
			const r = await compareReport(host, mine(without(MASTERY)), user);
			await expectMeasured(r, user, main(user, on(CONC), without(MASTERY)), [
				CONC,
				MASTERY,
			]);
		}, 120_000);

		test.fails("[R-08-toggle] with two supports only the user has enabled it is a set swap", async () => {
			const user = mine(off(CONC));
			const r = await compareReport(
				host,
				mine(without(MASTERY), without(HEFT)),
				user,
			);
			await expectMeasured(
				r,
				user,
				main(user, on(CONC), without(MASTERY), without(HEFT)),
				[CONC, MASTERY, HEFT],
			);
		}, 120_000);

		test.fails("[R-08-toggle] against the real F4 guide it joins the set swap of the main group", async () => {
			const user = mine(off(CONC));
			const r = await compareReport(host, REAL_GUIDE, user);
			const inMain = (r.units as unknown as (Unit & { groupKey?: string })[])
				.filter(
					(u) => u.kind === "support" && u.groupKey === "ThrashingVinesPlayer",
				)
				.map((u) => u.name)
				.sort();
			expect(inMain).toEqual([BRUTALITY, CONC, MASTERY, PROLONGED].sort());
			const want = await pob(
				r,
				user,
				main(
					user,
					on(CONC),
					without(MASTERY),
					plus(REAL_GUIDE, BRUTALITY),
					plus(REAL_GUIDE, PROLONGED),
				),
			);
			const units = (
				r.units as unknown as (Unit & { groupKey?: string })[]
			).filter((u) => u.groupKey === "ThrashingVinesPlayer" && u.op);
			for (const u of units) {
				expect(u.measuredBy, u.name).toBe("loop");
				expect(Math.abs((u.dpsPct ?? Number.NaN) - want.dps)).toBeLessThan(TOL);
				expect(Math.abs((u.ehpPct ?? Number.NaN) - want.ehp)).toBeLessThan(TOL);
			}
			expect(new Set(units.map((u) => u.setKey)).size).toBe(1);
		}, 120_000);

		test.fails("[R-08-toggle] two supports disabled in one group are two units, each measured alone", async () => {
			const user = mine(off(CONC), off(HEFT));
			const r = await compareReport(host, USER, user);
			expect(supports(r)).toHaveLength(2);
			await expectMeasured(r, user, main(user, on(CONC)), [CONC]);
			await expectMeasured(r, user, main(user, on(HEFT)), [HEFT]);
		}, 120_000);

		test.fails("[R-08-toggle] in a group that is not the main one it is measured and marked outside the metric", async () => {
			const user = inGroup("EntanglePlayer", USER, [off(ZENITH)]);
			const r = await compareReport(host, USER, user);
			expect(await pob(r, user, USER)).toEqual({ dps: 0, ehp: 0 });
			expect(support(r, ZENITH)).toMatchObject({
				measuredBy: "loop",
				dpsPct: 0,
				ehpPct: 0,
				outsideMetric: true,
			});
		}, 120_000);
	});

	describe("rule 2: the user's own gem, and undo", () => {
		// PoB clamps every support gem to level 1 on load, so quality is the only difference a support can keep.
		const user = mine(attr(CONC, "quality", "20"), off(CONC));

		test.fails("[R-08-toggle] the user's gem of another quality is switched on as it is; the quality stays its own unit", async () => {
			const r = await compareReport(host, USER, user);
			await expectMeasured(r, user, main(user, on(CONC)), [CONC]);
			expect(
				(r.units as unknown as Unit[]).filter((u) => u.kind === "gem-level"),
			).toMatchObject([{ name: CONC, causes: ["quality"] }]);
		}, 120_000);

		test.fails.each([
			["alone", USER],
			["in a swap", mine(without(MASTERY))],
			["in a set swap", mine(without(MASTERY), without(HEFT))],
		])(
			"[R-08-toggle] measuring it %s leaves the user's build as it was",
			async (_n, guide) => {
				type State = { facts: BuildFacts; calc: unknown };
				const seen: [State, State][] = [];
				const spy = {
					call: async (method: string, params?: unknown) => {
						if (method !== "loopMeasure") return host.call(method, params);
						const { buildId } = params as { buildId: number };
						const state = async (): Promise<State> => ({
							facts: await host.call<BuildFacts>("facts", { buildId }),
							calc: await host.call("calc", { buildId }),
						});
						const before = await state();
						const result = await host.call(method, params);
						seen.push([before, await state()]);
						return result;
					},
				} as unknown as EngineHost;
				const r = await compareReport(spy, guide, user);
				expect(support(r, CONC).measuredBy).toBe("loop");
				expect(Math.abs(support(r, CONC).dpsPct ?? 0)).toBeGreaterThan(1);
				expect(seen.length).toBeGreaterThan(0);
				for (const [before, after] of seen) {
					expect(
						before.facts.skills.groups[4]?.gems.find((g) => g.name === CONC),
					).toMatchObject({ enabled: false, quality: 20 });
					expect(after).toEqual(before);
				}
			},
			120_000,
		);
	});

	describe("rule 3: enabled in the user's group, disabled in the guide", () => {
		test.fails("[R-08-toggle] alone it is not measured and says the guide has it disabled", async () => {
			const r = await compareReport(host, mine(off(CONC)), USER);
			expectUnmeasured(r, CONC);
			expect(listed(r, CONC)).toMatch(/guide/i);
			expect(listed(r, CONC)).toContain("disabled");
		}, 120_000);

		test.fails("[R-08-toggle] with one support only the guide has enabled it is a swap", async () => {
			const user = mine(without(MASTERY));
			const r = await compareReport(host, mine(off(CONC)), user);
			await expectMeasured(
				r,
				user,
				main(user, without(CONC), plus(USER, MASTERY)),
				[CONC, MASTERY],
			);
		}, 120_000);

		test.fails("[R-08-toggle] one support disabled on each side is a swap of the two", async () => {
			const user = mine(off(CONC));
			const r = await compareReport(host, mine(off(HEFT)), user);
			await expectMeasured(r, user, main(user, on(CONC), without(HEFT)), [
				CONC,
				HEFT,
			]);
		}, 120_000);
	});

	describe("rule 4: on one side only, and disabled there", () => {
		// Four enabled supports plus a disabled one: a full group only if the disabled one counts.
		const full = mine(plus(USER, ZENITH, false));

		test.fails("[R-08-toggle] the user's is no swap partner: the guide's support is measured as an add", async () => {
			const r = await compareReport(
				host,
				mine(plus(REAL_GUIDE, BRUTALITY)),
				full,
			);
			await expectMeasured(r, full, main(full, plus(REAL_GUIDE, BRUTALITY)), [
				BRUTALITY,
			]);
			expectUnmeasured(r, ZENITH);
			expect(listed(r, ZENITH)).toMatch(/\byours?\b/i);
			expect(listed(r, ZENITH)).toContain("disabled");
		}, 120_000);

		test.fails("[R-08-toggle] the user's does not fill the group: the guide's support is not flagged illegal", async () => {
			const r = await compareReport(
				host,
				mine(plus(REAL_GUIDE, BRUTALITY)),
				full,
			);
			expect(supportRow(r, BRUTALITY).dpsPercent).toBeGreaterThan(1);
			expect(supportRow(r, BRUTALITY)).not.toHaveProperty("illegal");
		}, 120_000);

		test.fails("[R-08-toggle] the user's stays out of a swap of two enabled supports", async () => {
			const r = await compareReport(
				host,
				mine(without(MASTERY), plus(REAL_GUIDE, BRUTALITY)),
				full,
			);
			await expectMeasured(
				r,
				full,
				main(full, without(MASTERY), plus(REAL_GUIDE, BRUTALITY)),
				[MASTERY, BRUTALITY],
			);
			expect(support(r, BRUTALITY).setKey).toMatch(/^gem-swap:/);
			expectUnmeasured(r, ZENITH);
		}, 120_000);

		test.fails("[R-08-toggle] the guide's is listed as the guide's and disabled, with no number", async () => {
			const r = await compareReport(
				host,
				mine(plus(REAL_GUIDE, BRUTALITY, false)),
				USER,
			);
			expectUnmeasured(r, BRUTALITY);
			expect(listed(r, BRUTALITY)).toMatch(/guide/i);
			expect(listed(r, BRUTALITY)).toContain("disabled");
		}, 120_000);

		test.fails("[R-08-toggle] the guide's is no swap partner: the user's enabled support stays a removal", async () => {
			const r = await compareReport(
				host,
				mine(without(MASTERY), plus(REAL_GUIDE, BRUTALITY, false)),
				USER,
			);
			expectUnmeasured(r, BRUTALITY);
			expectUnmeasured(r, MASTERY);
			expect(support(r, MASTERY).note).toBe("removal");
		}, 120_000);
	});

	describe("rule 6: what the player reads", () => {
		test.fails("[R-08-toggle] the card, the ranked row and the MCP summary name the gem and show yours as disabled", async () => {
			const r = await compareReport(host, USER, mine(off(CONC)));
			const md = markdown(r);
			expect(md).not.toContain("No nonzero differences");
			const { rankedDifferences } = buildFullReport(r, CLEAN_VERSION);
			expect(rankedDifferences).toHaveLength(1);
			const card = render(r).card(rankedDifferences[0]?.key ?? "");
			expect(field(card, "Guide")).toBe(CONC);
			expect(field(card, "You")).toBe(`${CONC} (disabled)`);
			expect(card.html).toContain(`${CONC} (disabled)`);
			const row = rankedLines(r).find((l) => l.includes(CONC));
			expect(row).toContain("(disabled)");
			const { units } = JSON.parse(summarize(r, "x")) as { units: Unit[] };
			expect(units).toHaveLength(1);
			expect(units[0]).toMatchObject({ name: CONC, measuredBy: "loop" });
			expect(JSON.stringify(units[0])).toContain("(disabled)");
		}, 120_000);

		test.fails("[R-08-toggle] the card of a swap shows the disabled gem and the one that goes out", async () => {
			const r = await compareReport(
				host,
				mine(without(MASTERY)),
				mine(off(CONC)),
			);
			expect(markdown(r)).not.toContain("No nonzero differences");
			const { rankedDifferences } = buildFullReport(r, CLEAN_VERSION);
			expect(rankedDifferences).toHaveLength(1);
			const card = render(r).card(rankedDifferences[0]?.key ?? "");
			expect(field(card, "Guide")).toBe(CONC);
			expect(field(card, "You")).toContain(MASTERY);
			expect(field(card, "You")).toContain(`${CONC} (disabled)`);
			expect(field(card, "You")).not.toContain(`${MASTERY} (disabled)`);
		}, 120_000);
	});

	describe("controls: what stays as it is", () => {
		test("[R-08-toggle] an enabled support only the guide has is an add, and flagged illegal past five enabled ones", async () => {
			const user = mine(plus(USER, ZENITH));
			const r = await compareReport(
				host,
				main(user, plus(REAL_GUIDE, BRUTALITY)),
				user,
			);
			await expectMeasured(r, user, main(user, plus(REAL_GUIDE, BRUTALITY)), [
				BRUTALITY,
			]);
			expect(supportRow(r, BRUTALITY).illegal).toBe(true);
		}, 120_000);

		test("[R-08-toggle] two enabled supports are still a swap", async () => {
			const r = await compareReport(
				host,
				mine(without(MASTERY), plus(REAL_GUIDE, BRUTALITY)),
				USER,
			);
			await expectMeasured(
				r,
				USER,
				mine(without(MASTERY), plus(REAL_GUIDE, BRUTALITY)),
				[MASTERY, BRUTALITY],
			);
		}, 120_000);

		test("[R-08-toggle] a support disabled on both sides is no difference", async () => {
			const both = mine(off(CONC));
			const r = await compareReport(host, both, both);
			expect(r.units).toEqual([]);
			expect(markdown(r)).toContain("No nonzero differences");
		}, 120_000);

		test("[R-08-toggle] an active gem in the group, disabled on one side, is not measured", async () => {
			const withActive = (enabled: boolean) =>
				mine(plus(USER, ENTANGLE, enabled));
			const r = await compareReport(host, withActive(true), withActive(false));
			expect(support(r, ENTANGLE)).toMatchObject({
				op: "toggle",
				measuredBy: "none",
				reason: "group-merged",
			});
			const user = withActive(false);
			const alone = await compareReport(
				host,
				mine(plus(REAL_GUIDE, BRUTALITY)),
				user,
			);
			expect(support(alone, ENTANGLE)).toMatchObject({
				op: "remove",
				measuredBy: "none",
				note: "active gem in paired group",
			});
			await expectMeasured(
				alone,
				user,
				main(user, plus(REAL_GUIDE, BRUTALITY)),
				[BRUTALITY],
			);
		}, 120_000);

		test("[R-08-toggle] a gem an item grants gives no unit when one side has it disabled", async () => {
			const user = inGroup("UnleashPlayer", USER, [off("Unleash")]);
			const r = await compareReport(host, USER, user);
			expect(supports(r)).toEqual([]);
		}, 120_000);
	});
});
