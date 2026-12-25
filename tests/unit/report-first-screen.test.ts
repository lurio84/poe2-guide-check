import { describe, expect, test } from "vitest";
import type { CompareReport, MainSkill } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-first-screen (spec/R-11.md): the cards come before the technical data; what makes the numbers unreliable
// stays above the cards.

const TREE_WARNING = "Passive tree version differs: guide 1_0, yours 1_1";
const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_1", same: false },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: false,
	warnings: [TREE_WARNING],
};

const skill = (gem: string): MainSkill =>
	({
		group: 1,
		gem,
		CombinedDPS: 100,
		FullDPS: 0,
		TotalDPS: 100,
	}) as MainSkill;

function makeCompare(edit: (c: CompareReport) => void = () => {}) {
	const pair = {
		guide: { CombinedDPS: 200, TotalEHP: 400 },
		user: { CombinedDPS: 100, TotalEHP: 300 },
	};
	const compare = {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
			ehpWeaponSet: {
				guide: { saved: 1, measured: 1, keptBy: "equal" },
				user: { saved: 1, measured: 2, keptBy: "higher-ehp" },
			},
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "swapped",
		mainSkill: { guide: skill("Spark"), user: skill("Spark") },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [
			{
				key: "slot:Helmet",
				name: "Guide helmet, Helmet",
				category: "Item",
				dpsPercent: 12,
				ehpPercent: 0,
			},
		],
		unmappedRows: [],
		profiles: { guideConfig: pair, realistic: pair, pobDefault: pair },
	} as unknown as CompareReport;
	edit(compare);
	return compare;
}

const draw = (edit?: (c: CompareReport) => void) => {
	const full = buildFullReport(makeCompare(edit), version);
	const html = renderHtml(full, NO_ART);
	return {
		md: renderMarkdown(full),
		body: html.slice(html.indexOf("<main>"), html.indexOf("<script")),
	};
};

/** Every text once and in this order. */
function expectOrder(hay: string, texts: readonly string[]) {
	const at = texts.map((t) => {
		expect(hay.split(t).length - 1, t).toBe(1);
		return hay.indexOf(t);
	});
	expect(at).toEqual([...at].sort((a, b) => a - b));
}

describe("R-11-first-screen", () => {
	test("[R-11] Markdown: scenario, warnings and In short, the cards, then how it was measured", () => {
		expectOrder(draw().md, [
			"Preset: Pinnacle boss",
			"Rows measured under: ",
			`> ⚠ ${TREE_WARNING}`,
			"In short: ",
			"## Summary",
			"### Top differences",
			"1. Helmet",
			"## How this was measured",
			"EHP measured in: ",
			"Weapon sets: ",
			"Config: each build's own active set",
			"numbered the other way round",
			"- **DPS stat:**",
			"- **Guide main skill:**",
			"- **User main skill:**",
			"### Profiles",
			"## Config",
			"## Ranked differences",
			GGG_NOTICE,
		]);
	});

	test("[R-11] HTML: the same order; the measuring data is one closed section, the notice is in no section", () => {
		const { body } = draw();
		expectOrder(body, [
			'class="standing"',
			"<dt>Preset:</dt>",
			'<a href="#measured">',
			TREE_WARNING,
			"<h2>Top differences</h2>",
			'<article class="top"',
			'<section class="measured" id="measured">',
			'class="in-short"',
			"<strong>DPS stat:</strong>",
			"<dt>Config:</dt>",
			"EHP measured in: ",
			"numbered the other way round",
			'<h2 class="profiles-cap">Profiles</h2>',
			"<h2>Ranked differences",
			"<footer>",
			GGG_NOTICE.replaceAll("'", "&#39;"),
		]);
		expect(body).toContain('<details class="fold fold-measured"><summary>');
		// above the cards only a warning's "Details" is folded (R-11-first-screen-words)
		expect(
			body.slice(0, body.indexOf("<article")).match(/<details[^>]*>/g),
		).toEqual(['<details class="att-more">']);
	});

	test.each([
		[
			"no DPS stat",
			(c: CompareReport) => {
				c.dpsStat = "none";
			},
			"**DPS:** not measured (Path of Building shows no DPS line for this skill)",
		],
		[
			"one side without DPS",
			(c: CompareReport) => {
				c.mainSkill.user.dpsNotMeasured = true;
				c.mainSkill.user.unmodeledMinion = true;
			},
			"DPS not measured: Path of Building does not model this minion's damage",
		],
	])(
		"[R-11] %s: the lines that say so stay above the cards, once",
		(_n, edit, line) => {
			const { md, body } = draw(edit);
			expectOrder(md, [
				"## Summary",
				line,
				"### Top differences",
				"## How this was measured",
			]);
			const text = line.replaceAll("**", "").replaceAll("'", "&#39;");
			expectOrder(body.replace(/<\/?strong>/g, ""), [
				text,
				// not between the link and the cards, where they read as what the link holds
				'<a href="#measured">',
				"<h2>Top differences</h2>",
			]);
		},
	);

	test("[R-11] main skills that differ and a partial guide are said above the cards", () => {
		const { md, body } = draw((c) => {
			c.dpsComparable = false;
			c.mainSkill.guide.gem = "Arc";
			c.basis.guideSource = "build-file";
		});
		for (const hay of [md, body]) {
			const cards = hay.search(/### Top differences|<h2>Top differences/);
			for (const w of ["Main skills differ (guide: Arc", "Partial guide: "])
				expect(hay.slice(0, cards)).toContain(w);
		}
	});

	const row = (body: string, text: string) =>
		new RegExp(
			`<(?:p|summary) class="att"><span class="att-kind">([^<]*)</span> <span class="att-text">${text}`,
		).exec(body)?.[1];

	test("[R-32b] only the partial-guide warning is labelled Partial guide", () => {
		const labelOf = (warning: string, shown = warning) => {
			const full = buildFullReport(makeCompare(), {
				...version,
				warnings: [warning],
			});
			return new RegExp(
				`<span class="att-kind">([^<]*)</span> <span class="att-text">${shown.slice(0, 20)}`,
			).exec(renderHtml(full, NO_ART))?.[1];
		};
		// the real one is shown as its short first-screen line
		expect(
			labelOf(
				"Partial guide: built from a game .build file (x).",
				"The guide file has no gem levels",
			),
		).toBe("Partial guide");
		expect(labelOf("Guide reads of a Partial guide are not this one.")).toBe(
			"Version",
		);
	});

	test("[R-11] [R-17x] what the DPS includes goes with the DPS stat, below the cards; at PoB's limit, above them", () => {
		const poison = (user: number) =>
			draw((c) => {
				c.dpsStat = "CombinedDPS";
				c.dpsAilments = {
					line: "WithPoisonDPS",
					guide: { poison: 150 },
					user: { poison: user },
				};
			});
		const text = "DPS here includes poison";
		const { md, body } = poison(50);
		expectOrder(md, ["### Top differences", "## How this was measured", text]);
		expectOrder(body, ['id="measured"', text]);
		expect(row(body, text)).toBe("Main skill");
		const at = poison(35_791_394);
		expectOrder(at.md, [text, "## Summary"]);
		expectOrder(at.body, [text, 'id="measured"']);
		expect(row(at.body, text)).toBe("Main skill");
	});

	test("[R-11] [R-17] [R-19] the warnings about a tiny ratio and the levels have their own names", () => {
		const edit = (c: CompareReport) => {
			for (const p of Object.values(c.profiles ?? {})) p.user.CombinedDPS = 1;
			c.tree = {
				guide: { level: 60, passivePoints: 59 },
				user: { level: 90, passivePoints: 89 },
			} as unknown as NonNullable<CompareReport["tree"]>;
		};
		const compare = makeCompare(edit);
		const { warnings } = reportJson(compare, buildFullReport(compare, version));
		expect(warnings).toEqual([
			expect.stringMatching(/^Your Spark deals 1 %/),
			expect.stringMatching(/^This guide is a level 60 build/),
		]);
		const { body } = draw(edit);
		expect(row(body, "Your Spark deals 1 %")).toBe("Main skill");
		expect(row(body, "This guide is a level 60 build")).toBe("Guide stage");
	});

	test("[R-19] [R-06-auto-level] the gap in levels and the level taken from the passives stand together", () => {
		const edit = (c: CompareReport) => {
			c.tree = {
				guide: { level: 95, passivePoints: 118 },
				user: { level: 57, savedLevel: 90, passivePoints: 60 },
			} as unknown as NonNullable<CompareReport["tree"]>;
		};
		const compare = makeCompare(edit);
		const { warnings } = reportJson(compare, buildFullReport(compare, version));
		expect(warnings).toEqual([
			expect.stringMatching(/^Your numbers are for level 57 and the guide/),
			expect.stringMatching(/^Your code says level 90, /),
		]);
		const { md, body } = draw(edit);
		expect(row(body, "Your numbers are for level 57 and")).toBe("Guide stage");
		expect(row(body, "Your numbers are for level 57, not 90")).toBe(
			"Your level",
		);
		for (const text of [md, body])
			expect(text).not.toMatch(/you are level 57/i);
	});
});
