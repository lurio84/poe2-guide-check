import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { xmlItems } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { activeWeaponSet } from "../../src/diff/weaponsets.ts";
import { applyGuideSets } from "../../src/guide-sets.ts";
import { maskXmlNoise, ParseError, parseBuild } from "../../src/parse.ts";
import { extractSpecTreeVersions } from "../../src/version.ts";

const TARGET_BYTES = 1_500_000;

function repeatToSize(prefix: string, unit: string): string {
	const count = Math.ceil((TARGET_BYTES - prefix.length) / unit.length);
	return prefix + unit.repeat(count);
}

function legacyMaskXmlNoise(xml: string): string {
	return xml.replace(
		/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<Notes\b[^>]*\/>|<Notes\b[^>]*>[\s\S]*?<\/Notes>/g,
		(m) => " ".repeat(m.length),
	);
}

function legacyAttrs(tag: string): Record<string, string> {
	const xmlUnescape = (s: string) =>
		s
			.replaceAll("&quot;", '"')
			.replaceAll("&apos;", "'")
			.replaceAll("&lt;", "<")
			.replaceAll("&gt;", ">")
			.replaceAll("&amp;", "&");
	const out: Record<string, string> = {};
	for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
		const name = m[1] as string;
		if (!Object.hasOwn(out, name)) out[name] = xmlUnescape(m[2] ?? m[3] ?? "");
	}
	return out;
}

function legacyParseBuild(rawXml: string) {
	const xml = legacyMaskXmlNoise(rawXml);
	const tagsIn = (name: string) => {
		const tag = new RegExp(String.raw`<${name}(?=[\s/>])[^>]*>`, "g");
		return [...xml.matchAll(tag)].map((m) => legacyAttrs(m[0]));
	};
	const one = (name: string) => {
		const t = tagsIn(name)[0];
		if (!t) throw new ParseError(`PoB XML has no <${name}> element.`);
		return t;
	};
	const refs = (tags: Record<string, string>[]) =>
		tags.map((t, i) => ({ id: t.id ?? String(i + 1), title: t.title ?? "" }));
	const build = one("Build");
	const tree = one("Tree");
	const skills = one("Skills");
	const items = one("Items");
	const config = tagsIn("Config")[0] ?? {};
	const specTags = tagsIn("Spec");
	const specs = refs(specTags).map((r, i) => ({
		...r,
		treeVersion: specTags[i]?.treeVersion ?? "",
	}));
	const skillSets = refs(tagsIn("SkillSet"));
	const itemSets = refs(tagsIn("ItemSet"));
	const configSets = refs(tagsIn("ConfigSet"));
	return {
		level: Number(build.level ?? 1),
		className: build.className ?? "",
		ascendClassName: build.ascendClassName ?? "None",
		targetVersion: build.targetVersion ?? "",
		mainSocketGroup: Number(build.mainSocketGroup ?? 1),
		specs,
		skillSets,
		itemSets,
		configSets,
		active: {
			specId: tree.activeSpec ?? "1",
			skillSetId: skills.activeSkillSet ?? skillSets[0]?.id ?? "1",
			itemSetId: items.activeItemSet ?? itemSets[0]?.id ?? "1",
			configSetId: config.activeConfigSet ?? configSets[0]?.id ?? "1",
		},
	};
}

function walkFixtures(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const full = join(dir, name);
		return statSync(full).isDirectory() ? walkFixtures(full) : [full];
	});
}

describe("XML parsing linear-time ReDoS resistance", () => {
	const cases: readonly [string, string][] = [
		["unclosed HTML comments", repeatToSize("<PathOfBuilding2>", "<!--")],
		["unclosed <Notes> elements", repeatToSize("<PathOfBuilding2>", "<Notes>")],
		["unclosed <Notes open tags", repeatToSize("<PathOfBuilding2>", "<Notes ")],
		["unclosed CDATA sections", repeatToSize("<PathOfBuilding2>", "<![CDATA[")],
		["unclosed <Spec tags", repeatToSize("<PathOfBuilding2>", "<Spec ")],
		["unclosed <Item tags", repeatToSize("<PathOfBuilding2>", "<Item ")],
		["unclosed <Items tags", repeatToSize("<PathOfBuilding2>", "<Items ")],
		[
			"long attribute name run in a single tag",
			`<PathOfBuilding2><Build ${"a".repeat(TARGET_BYTES)}/></PathOfBuilding2>`,
		],
	];

	for (const [label, payload] of cases) {
		test(`handles ~1.5 MiB ${label} in under 1 s`, () => {
			expect(payload.length).toBeGreaterThanOrEqual(TARGET_BYTES);
			const t0 = performance.now();
			const masked = maskXmlNoise(payload);
			expect(masked.length).toBe(payload.length);
			try {
				parseBuild(payload);
			} catch (err) {
				expect(err).toBeInstanceOf(ParseError);
			}
			extractSpecTreeVersions(payload);
			activeWeaponSet(payload);
			xmlItems(payload);
			try {
				applyGuideSets(payload, { tree: "1" });
			} catch (err) {
				expect(err).toBeInstanceOf(ParseError);
			}
			const elapsedMs = performance.now() - t0;
			expect(elapsedMs).toBeLessThan(1000);
		});
	}

	test("maskXmlNoise is byte-identical to the legacy regex on well-formed XML", () => {
		const sample = [
			'<?xml version="1.0"?>',
			"<PathOfBuilding2>",
			'<!-- comment with <Notes> and <Build level="1"/> -->',
			"<![CDATA[ raw <Spec treeVersion='9_9'/> ]]>",
			"<Notes/>",
			'<Notes foo="bar"/>',
			"<Notes>text with <Item id='1'/> inside</Notes>",
			'<NotesExtra keep="yes">not masked</NotesExtra>',
			'<Build level="90"/>',
			"</PathOfBuilding2>",
		].join("\n");
		expect(maskXmlNoise(sample)).toBe(legacyMaskXmlNoise(sample));
	});

	test("every committed fixture build produces identical masked XML and parseBuild output", () => {
		const files = walkFixtures("tests/fixtures").filter((f) =>
			f.endsWith(".txt"),
		);
		expect(files.length).toBeGreaterThan(0);
		let checked = 0;
		for (const file of files) {
			const raw = readFileSync(file, "utf8");
			const xml = raw.trim().startsWith("<") ? raw : decodeShareCode(raw);
			expect(maskXmlNoise(xml)).toBe(legacyMaskXmlNoise(xml));
			expect(parseBuild(xml)).toEqual(legacyParseBuild(xml));
			checked++;
		}
		expect(checked).toBe(files.length);
	});
});
