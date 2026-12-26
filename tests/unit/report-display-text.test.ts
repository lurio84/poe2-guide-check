import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { renderHtml } from "../../src/report/html.ts";
import { ART_JS } from "../../src/report/html-art-script.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { itemMods } from "../../src/report/top-detail.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11 display text: not-measured EHP on cards, skill-group text, remark width, flag chips, item state lines.

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};
const skill = {
	group: 1,
	gem: "Spark",
	CombinedDPS: 100,
	FullDPS: 0,
	TotalDPS: 100,
};

const report = (rows: Row[], units: object[]) =>
	({
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill, user: skill },
		dpsComparable: true,
		config: [],
		units,
		rows,
		unmappedRows: [],
	}) as unknown as CompareReport;

const item = (name: string, ...lines: string[]): ItemFact => ({
	name,
	rarity: "RARE",
	text: ["Rarity: RARE", name, "Gold Ring", "Implicits: 0", ...lines].join(
		"\n",
	),
});

const loopItem = (slot: string, extra: object = {}) => ({
	kind: "item",
	slot,
	guide: item(`Guide ${slot}`, "+1 to Strength"),
	user: item(`Your ${slot}`, "+2 to Strength"),
	sameName: false,
	measuredBy: "loop",
	dpsPct: 70,
	ehpPct: 0,
	setKey: "slotset:Ring 1+Ring 2",
	...extra,
});

const full = () =>
	buildFullReport(
		report(
			[],
			[
				loopItem("Ring 1", { ehpNotMeasured: true, ehpNotMeasuredSet: 2 }),
				loopItem("Ring 2", { ehpNotMeasured: true, ehpNotMeasuredSet: 2 }),
			],
		),
		version,
	);

describe("R-11 display text", () => {
	test("[R-11] a card says EHP not measured wherever its row does", () => {
		const f = full();
		const md = renderMarkdown(f);
		expect(md).toContain(
			"   - On your build: DPS +70.0 %, EHP not measured (weapon set 2)",
		);
		expect(md).not.toContain("EHP +0.0 %");
		expect(renderHtml(f)).toContain(
			'<span class="metric-val">not measured (weapon set 2)</span>',
		);
	});

	test("[R-11] a paired group keeps its full name and icon, with plain text under it", () => {
		type Node = { textContent: string; cls?: string; kids?: Node[] };
		const source = ART_JS.slice(
			ART_JS.indexOf("const groupRe"),
			ART_JS.indexOf("// ---------- header"),
		);
		const run = (text: string): string[] => {
			const node = (cls: string, textContent = ""): Node & object => {
				const n = {
					cls,
					textContent,
					append: (...xs: (Node | string)[]) => {
						for (const x of xs)
							n.textContent += typeof x === "string" ? x : x.textContent;
					},
				};
				return n;
			};
			const parts: Node[] = [];
			const root = {
				textContent: text,
				append: (...xs: Node[]) => parts.push(...xs),
			};
			const groupText = new Function(
				"el",
				"own",
				"D",
				"gemIcon",
				"gemNode",
				"firstGem",
				`${source}\nreturn groupText;`,
			)(
				(_tag: string, cls: string) => node(cls),
				(o: object, k: string) => (Object.hasOwn(o, k) ? k : undefined),
				{ gems: { Pounce: 1, Rage: 1 } },
				(name: string) => node("icon", `[${name}]`),
				(name: string, after = "") => node("gx", name + after),
				() => "Pounce",
			);
			if (!groupText(root, "Pounce + Rage")) return [root.textContent];
			return parts.map((p) => `${p.cls}: ${p.textContent}`);
		};
		expect(run("your Wolf Pounce group, without these gems")).toEqual([
			"gx act: [Pounce]Wolf Pounce",
			"grp-note: your group, without these gems",
		]);
		expect(run("Rage (disabled), your Wolf Pounce group without Heft")).toEqual(
			[
				"gx: Rage (disabled)",
				"gx act: [Pounce]Wolf Pounce",
				"grp-note: your group without Heft",
			],
		);
		expect(run("your Wolf Pounce group (disabled)")[1]).toBe(
			"grp-note: your group (disabled)",
		);
		expect(run("Rage, Pounce")).toEqual(["Rage, Pounce"]);
	});

	test("[R-11] a gem outside a paired group keeps its (disabled) mark in its own element", () => {
		const gemNode = ART_JS.slice(
			ART_JS.indexOf("function gemNode("),
			ART_JS.indexOf("function itemNode("),
		);
		expect(gemNode).toContain('s.append(gemIcon(name), name + (after || ""))');
		const wrap = ART_JS.slice(
			ART_JS.indexOf("function wrap("),
			ART_JS.indexOf("const gems ="),
		);
		expect(wrap).toContain('make(p, off ? OFF : "")');
	});

	test("[R-11] combined-measurement lines take the whole card width", () => {
		const row: Row = {
			key: "slot:Ring 2",
			category: "Item",
			name: "Ring",
			dps: 0,
			dpsPercent: 0,
			// A gain: a loss alone with both rings a gain has no card (R-11-whole-change).
			ehp: 1,
			ehpPercent: 40,
			perPoint: null,
			ehpPerPoint: null,
			zero: false,
		};
		const html = renderHtml(
			buildFullReport(
				report(
					[row],
					[
						loopItem("Ring 1", { rowKeys: ["slot:Ring 1"] }),
						loopItem("Ring 2", { rowKeys: ["slot:Ring 2"] }),
					],
				),
				version,
			),
		);
		expect(html).toContain(
			'<div class="side side-wide"><span class="side-k">Both rings together:</span>',
		);
		expect(html).toContain(
			'<div class="side"><span class="side-k">Guide:</span>',
		);
		expect(html).toContain(
			".side.side-wide{grid-template-columns:minmax(0,1fr)",
		);
	});

	test("[R-11] one flag with commas is one chip", () => {
		const f = full();
		const entry = f.rankedDifferences[0];
		const flag =
			"loop: item set in Ring 1, Ring 2: A -> B, C -> D (DPS +1.0 %)";
		if (entry) entry.flags = [flag, "illegal"];
		const html = renderHtml(f);
		// an arrow never splits between "-" and ">" at a line end
		const chip = flag.replace(
			/ -> (\S)/g,
			' <span class="nw">-&gt;</span>\u00a0$1',
		);
		expect(html).toContain(
			`<span class="chip">${chip}</span><span class="fsep">, </span><span class="chip chip-warn">illegal</span>`,
		);
	});

	test("[R-11] Corrupted, Twice Corrupted and Mirrored are not mods on cards or in MCP", () => {
		const states = ["Corrupted", "Twice Corrupted", "Mirrored"];
		const guide = item("A", "+1 to Strength", ...states);
		const user = item("B", "+2 to Strength");
		expect(itemMods(guide, user)).toEqual([
			"Guide has: +1 to Strength",
			"You have: +2 to Strength",
		]);
		const summary = JSON.parse(
			summarize(
				report([], [{ ...loopItem("Ring 1"), guide, user }]),
				"report.json",
			),
		);
		expect(summary.itemMods["Ring 1"]).toEqual({
			guide: ["+1 to Strength"],
			user: ["+2 to Strength"],
		});
	});
});
