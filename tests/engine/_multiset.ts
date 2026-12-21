import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { decodeShareCode } from "../../src/decode.ts";

// The synthetic multi-set guide, built in-test from the 1.0 pair F4 (replaces the committed 0.5
// tests/fixtures/unit/multiset-gemling.txt on 2026-12-21) with the same set layout:
// - 5 passive trees titled Act1..Act5 (ids 1..5), active 3;
// - 5 skill, item and config sets with ids 1..5 titled Act1, Act2, Act4, Act3, Act5 (ids 3 and 4 swap
//   titles), active 4.
// Sets titled Act1 and Act5 hold the F4 user's tree, skills, gear and config (its item ids + 500); the
// others hold the F4 guide's. So the default sets (tree 3, the rest 4) are the F4 guide, and a
// selection of Act1 or Act5 changes the numbers. Item sets keep F4's 1.0 `weaponSet="1"`.

const f4 = (side: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8"));

function one(xml: string, re: RegExp, what: string): string {
	const m = re.exec(xml)?.[0];
	if (!m) throw new Error(`synthetic multiset: no ${what}`);
	return m;
}

function replaceOnce(xml: string, from: string, to: string): string {
	const at = xml.indexOf(from);
	if (at < 0) throw new Error("synthetic multiset: edit did not match");
	return xml.slice(0, at) + to + xml.slice(at + from.length);
}

const USER_ITEM_OFFSET = 500;
const bumpIds = (s: string) =>
	s
		.replace(
			/(<Item id=")(\d+)"/g,
			(_m, a: string, n: string) => `${a}${Number(n) + USER_ITEM_OFFSET}"`,
		)
		.replace(/(<Slot\b[^>]*?\sitemId=")(\d+)"/g, (m, a: string, n: string) =>
			n === "0" ? m : `${a}${Number(n) + USER_ITEM_OFFSET}"`,
		)
		.replace(
			/(<Socket itemId=")(\d+)"/g,
			(_m, a: string, n: string) => `${a}${Number(n) + USER_ITEM_OFFSET}"`,
		)
		.replace(
			/(source="Item:)(\d+):/g,
			(_m, a: string, n: string) => `${a}${Number(n) + USER_ITEM_OFFSET}:`,
		);

const SPEC = /<Spec\b[\s\S]*?<\/Spec>/;
const SKILL_SET = /<SkillSet\b[\s\S]*?<\/SkillSet>/;
const ITEM_SET = /<ItemSet\b[\s\S]*?<\/ItemSet>/;
const CONFIG_SET = /<ConfigSet\b[\s\S]*?<\/ConfigSet>/;
const ITEMS = /<Item id="\d+">[\s\S]*?<\/Item>/g;

/** Set titles by position (ids 1..5) for skill, item and config sets; passive trees use Act1..Act5. */
const TITLES = ["Act1", "Act2", "Act4", "Act3", "Act5"];
const FROM_USER = new Set(["Act1", "Act5"]);

function build(): string {
	const guide = f4("guide");
	const user = bumpIds(f4("user"));
	const part = (xml: string, re: RegExp, what: string) => one(xml, re, what);
	const parts = (title: string) => {
		const src = FROM_USER.has(title) ? user : guide;
		return {
			spec: part(src, SPEC, "Spec"),
			skills: part(src, SKILL_SET, "SkillSet"),
			items: part(src, ITEM_SET, "ItemSet"),
			config: part(src, CONFIG_SET, "ConfigSet"),
		};
	};
	const specs = ["Act1", "Act2", "Act3", "Act4", "Act5"]
		.map((t) => parts(t).spec.replace(/^<Spec /, `<Spec title="${t}" `))
		.join("\n\t\t");
	const sets = (kind: "skills" | "items" | "config", tag: string) =>
		TITLES.map((t, i) =>
			parts(t)
				[kind].replace(/^(<\w+[^>]*?) title="[^"]*"/, "$1") // F4's item set is titled "Default"
				.replace(
					new RegExp(`^<${tag} id="1"`),
					`<${tag} title="${t}" id="${i + 1}"`,
				),
		).join("\n\t\t");
	let xml = guide;
	xml = replaceOnce(xml, part(guide, SPEC, "Spec"), specs);
	xml = replaceOnce(
		xml,
		part(guide, SKILL_SET, "SkillSet"),
		sets("skills", "SkillSet"),
	);
	xml = replaceOnce(
		xml,
		part(guide, CONFIG_SET, "ConfigSet"),
		sets("config", "ConfigSet"),
	);
	const userItems = (user.match(ITEMS) ?? []).join("\n\t\t");
	xml = replaceOnce(
		xml,
		part(guide, ITEM_SET, "ItemSet"),
		`${userItems}\n\t\t${sets("items", "ItemSet")}`,
	);
	xml = replaceOnce(xml, '<Tree activeSpec="1">', '<Tree activeSpec="3">');
	xml = replaceOnce(
		xml,
		'<Skills activeSkillSet="1"',
		'<Skills activeSkillSet="4"',
	);
	xml = replaceOnce(
		xml,
		'<Config activeConfigSet="1">',
		'<Config activeConfigSet="4">',
	);
	xml = replaceOnce(
		xml,
		'<Items activeItemSet="1"',
		'<Items activeItemSet="4"',
	);
	return xml;
}

/** The synthetic multi-set guide XML (see the header). */
export const multisetXml: string = build();

/** The same guide as a share code (URL-safe base64 of zlib-deflated XML), for the MCP and CLI inputs. */
export const multisetCode: string = deflateSync(
	Buffer.from(multisetXml, "utf8"),
)
	.toString("base64")
	.replaceAll("+", "-")
	.replaceAll("/", "_");
