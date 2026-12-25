import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	buildFullReport,
	buildRankedDifferences,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { replaceChecked } from "./_synthetic-weapons.ts";
import {
	compare,
	expectReal,
	type Hand,
	hold,
	rare,
	rowOf,
	textIn,
	unitOf,
	wear,
	xmlOf,
} from "./_weapon-pairs.ts";

// R-08-weapon-pair (spec/R-08-weapon-pair.md), weapon set 1. The user is F7 (wand + shield) with its weapons
// edited; no committed pair has a weapon change PoB2 refuses. The other sets are in weapon-pair-sets.test.ts.

const USER = xmlOf("F7", "user");
const WAND = textIn(USER, "Weapon 1");
const SHIELD = textIn(USER, "Weapon 2");
const FOCUS = textIn(xmlOf("F7", "guide"), "Weapon 2");
const STAFF = textIn(xmlOf("F4", "guide"), "Weapon 1");
const QUARTERSTAFF = textIn(xmlOf("F6", "user"), "Weapon 1");
const BOW = rare("Test Bow", "Crude Bow", "+30% to Fire Resistance");
const QUIVER = rare(
	"Test Quiver",
	"Broadhead Quiver",
	"+60 to maximum Life",
	"+40 to maximum Energy Shield",
);
const SCEPTRE = rare(
	"Test Sceptre",
	"Rattling Sceptre",
	"+40 to maximum Mana",
	"+30 to Intelligence",
);
const MACE = rare("Test Mace", "Slim Mace", "+30 to Strength");
const MACE_2 = rare("Test Club", "Slim Mace", "+60 to maximum Life");
const SWORD = rare("Test Sword", "Shortsword", "+30 to Dexterity");
const MAUL = rare("Test Maul", "Felled Greatclub", "+30 to Strength");
const TREEFINGERS =
	"Rarity: UNIQUE\nTreefingers\nRiveted Mitts\nImplicits: 0\n+18 to Strength\nGiant's Blood";
const PAIR = "slotset:Weapon 1+Weapon 2";
const SLOTS = ["Weapon 1", "Weapon 2"] as const;

const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

let host: EngineHost;
beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

describe("weapon and off-hand that only fit together (R-08-weapon-pair)", () => {
	const CASES: [string, Hand, Hand, Hand, Hand][] = [
		["staff <- wand + focus", STAFF, null, WAND, FOCUS],
		["quarterstaff <- mace + shield", QUARTERSTAFF, null, MACE, SHIELD],
		["wand + shield <- staff", WAND, SHIELD, STAFF, null],
		["wand + shield <- bow + quiver", WAND, SHIELD, BOW, QUIVER],
		["bow + quiver <- wand", BOW, QUIVER, WAND, null],
		["bow + quiver <- wand + focus", BOW, QUIVER, WAND, FOCUS],
		["mace + mace <- wand + focus", MACE, MACE_2, WAND, FOCUS],
	];
	for (const [name, um, uo, gm, go] of CASES) {
		test(`[R-08-weapon-pair] ${name}: one change, equal to the build saved with both hands`, async () => {
			const user = hold(USER, um, uo);
			const guide = hold(USER, gm, go);
			const r = await compare(host, guide, user);
			for (const slot of SLOTS) {
				const u = unitOf(r, slot);
				expect(u.setKey, slot).toBe(PAIR);
				await expectReal(host, r, u, user, guide);
				expect(rowOf(r, slot), slot).toBeUndefined();
			}
			const entries = buildRankedDifferences(r).filter((e) =>
				/Weapon [12]/.test(e.key),
			);
			expect(entries).toHaveLength(1);
			expect(entries[0]?.flags).toContain(PAIR);
		}, 120_000);
	}

	test("[R-08-weapon-pair] control: two one-handed weapons stay two changes, each next to the user's other hand", async () => {
		const user = hold(USER, MACE, MACE_2);
		const r = await compare(host, hold(USER, SWORD, SHIELD), user);
		await expectReal(
			host,
			r,
			rowOf(r, "Weapon 1") ?? {},
			user,
			hold(USER, SWORD, MACE_2),
		);
		await expectReal(
			host,
			r,
			rowOf(r, "Weapon 2") ?? {},
			user,
			hold(USER, MACE, SHIELD),
		);
		for (const slot of SLOTS) {
			expect(unitOf(r, slot).measuredBy).toBe("compare");
			expect(unitOf(r, slot).setKey).toBeUndefined();
		}
	}, 120_000);
});

describe("the off-hand PoB2 allows stays (R-08-weapon-pair item 6)", () => {
	test("[R-08-weapon-pair] a sceptre keeps the user's shield", async () => {
		const user = hold(USER, WAND, SHIELD);
		const r = await compare(host, hold(USER, SCEPTRE, FOCUS), user);
		await expectReal(
			host,
			r,
			rowOf(r, "Weapon 1") ?? {},
			user,
			hold(USER, SCEPTRE, SHIELD),
		);
		await expectReal(
			host,
			r,
			rowOf(r, "Weapon 2") ?? {},
			user,
			hold(USER, WAND, FOCUS),
		);
		expect(unitOf(r, "Weapon 1").setKey).toBeUndefined();
	}, 120_000);

	test("[R-08-weapon-pair] Giant's Blood from gloves keeps the shield next to a two-handed mace", async () => {
		const user = wear(hold(USER, MACE, SHIELD), "Gloves", TREEFINGERS);
		const guide = wear(hold(USER, MAUL, SHIELD), "Gloves", TREEFINGERS);
		const r = await compare(host, guide, user);
		expect(unitOf(r, "Weapon 1").setKey).toBeUndefined();
		await expectReal(host, r, rowOf(r, "Weapon 1") ?? {}, user, guide);
	}, 120_000);
});

describe("gloves that give Giant's Blood (R-08-weapon-pair item 7)", () => {
	const GLOVES = rare(
		"Test Gloves",
		"Riveted Mitts",
		"+80 to maximum Life",
		"+30% to Cold Resistance",
	);
	const wearing = (gloves: string, main: Hand, off: Hand) =>
		wear(hold(USER, main, off), "Gloves", gloves);

	test("[R-08-weapon-pair] replacing them takes the shield next to a two-handed mace, and the row says so", async () => {
		const user = wearing(TREEFINGERS, MAUL, SHIELD);
		const r = await compare(host, wearing(GLOVES, MAUL, SHIELD), user);
		const row = rowOf(r, "Gloves");
		await expectReal(host, r, row ?? {}, user, wearing(GLOVES, MAUL, null));
		expect(row?.flags).toEqual([
			"your off-hand leaves too: it needs Giant's Blood",
		]);
	}, 120_000);

	test("[R-08-weapon-pair] control: next to a one-handed mace the shield stays", async () => {
		const user = wearing(TREEFINGERS, MACE, SHIELD);
		const guide = wearing(GLOVES, MACE, SHIELD);
		const r = await compare(host, guide, user);
		const row = rowOf(r, "Gloves");
		await expectReal(host, r, row ?? {}, user, guide);
		expect(row?.flags).toBeUndefined();
	}, 120_000);
});

describe("a jewel that gives Giant's Blood (R-08-weapon-pair item 7)", () => {
	const SOCKET = 32671; // the F7 user's only jewel
	const FLAG = "your off-hand leaves too: it needs Giant's Blood";
	const crucible = (keystone: string) =>
		`Rarity: UNIQUE\nFlesh Crucible\nDiamond\nLimited to: 1\nImplicits: 0\n10% less Movement Speed\n${keystone}\nCorrupted`;
	const OTHER = rare("Test Jewel", "Sapphire", "+3% to maximum Energy Shield");
	/** The jewel in a socket of the tree. */
	const inSocket = (xml: string, node: number, text: string) => {
		const id = 9500 + node;
		return replaceChecked(
			replaceChecked(
				xml,
				new RegExp(`<Socket itemId="\\d+" nodeId="${node}"/>`),
				`<Socket itemId="${id}" nodeId="${node}"/>`,
			),
			/<ItemSet /,
			`<Item id="${id}">\n${text}\n</Item>\n\t\t<ItemSet `,
		);
	};
	const wearing = (jewel: string, main: Hand, off: Hand) =>
		inSocket(hold(USER, main, off), SOCKET, jewel);
	const mine = wearing(crucible("Giant's Blood"), MAUL, SHIELD);
	const jewelUnit = (r: CompareReport, node: number) =>
		r.units.find((u) => u.kind === "jewel" && u.nodeId === node);
	const rankedFlags = (r: CompareReport, key: RegExp) =>
		buildRankedDifferences(r).find((e) => key.test(e.key))?.flags;

	test("[R-08-weapon-pair] the row of another jewel says that the shield leaves", async () => {
		const r = await compare(host, wearing(OTHER, MAUL, SHIELD), mine);
		const row = r.rows.find((x) => x.key === `jewel:${SOCKET}`);
		await expectReal(host, r, row ?? {}, mine, wearing(OTHER, MAUL, null));
		expect(row?.flags).toEqual([FLAG]);
		expect(rankedFlags(r, /^jewel:/)).toContain(FLAG);
	}, 120_000);

	test("[R-08-weapon-pair] control: next to a one-handed mace the shield stays, without the flag", async () => {
		const user = wearing(crucible("Giant's Blood"), MACE, SHIELD);
		const guide = wearing(OTHER, MACE, SHIELD);
		const r = await compare(host, guide, user);
		const row = r.rows.find((x) => x.key === `jewel:${SOCKET}`);
		await expectReal(host, r, row ?? {}, user, guide);
		expect(row?.flags).toBeUndefined();
	}, 120_000);

	test("[R-08-weapon-pair] so does the same jewel with another keystone, from another socket (a loop unit)", async () => {
		const guideSocket = 38296; // Voices' on the F7 guide
		const theirs = crucible("Resolute Technique");
		const guide = inSocket(
			replaceChecked(
				hold(xmlOf("F7", "guide"), MAUL, SHIELD),
				new RegExp(`<Socket itemId="\\d+" nodeId="${SOCKET}"/>`),
				"",
			),
			guideSocket,
			theirs,
		);
		const r = await compare(host, guide, mine);
		const u = jewelUnit(r, SOCKET);
		expect(u).toMatchObject({
			measuredBy: "loop",
			offHandNeeds: "Giant's Blood",
		});
		await expectReal(
			host,
			r,
			u as { dpsPct: number },
			mine,
			wearing(theirs, MAUL, null),
		);
		expect(rankedFlags(r, /^loop:jewel/)).toContain(FLAG);
		expect(renderMarkdown(buildFullReport(r, version))).toContain(FLAG);
	}, 120_000);

	test("[R-08-weapon-pair] a jewel that brings its own sockets (a jewel set) takes the shield too", async () => {
		const voices =
			/<Item id="\d+">\s*(Rarity: UNIQUE\s+Voices[\s\S]*?)\s*<ModRange/.exec(
				xmlOf("F7", "guide"),
			)?.[1];
		if (!voices) throw new Error("fixture changed: no Voices");
		const r = await compare(host, wearing(voices, MAUL, SHIELD), mine);
		const u = jewelUnit(r, SOCKET);
		expect(u).toMatchObject({
			measuredBy: "loop",
			setKey: `jewelset:${SOCKET}`,
			offHandNeeds: "Giant's Blood",
		});
		await expectReal(
			host,
			r,
			u as { dpsPct: number },
			mine,
			wearing(voices, MAUL, null),
		);
	}, 120_000);

	test("[R-08-weapon-pair] a jewel of a socket the player lacks, measured in that jewel's place, takes the shield too", async () => {
		const strong = rare(
			"Strong Jewel",
			"Sapphire",
			"300% increased Spell Damage",
			"+3% to maximum Energy Shield",
		);
		const guide = inSocket(
			replaceChecked(
				hold(xmlOf("F7", "guide"), MAUL, SHIELD),
				new RegExp(`<Socket itemId="\\d+" nodeId="${SOCKET}"/>`),
				"",
			),
			38296,
			strong,
		);
		const r = await compare(host, guide, mine);
		const row = r.rows.find((x) => x.key === "jewel:38296");
		expect(row?.place?.nodeId).toBe(SOCKET);
		await expectReal(host, r, row ?? {}, mine, wearing(strong, MAUL, null));
		expect(row?.flags).toEqual([FLAG]);
	}, 120_000);

	test("[R-08-weapon-pair] control: a jewel tried in every socket keeps the shield when the best one is another", async () => {
		// The guide's second jewel sits in a socket the player has not allocated, so it is tried in the place of the
		// Flesh Crucible too (R-08-jewel-place), where it is a loss; the nearest new socket is a gain.
		const guide = replaceChecked(
			hold(xmlOf("F7", "guide"), MAUL, SHIELD),
			/<Sockets>[\s\S]*?<\/Sockets>/,
			`<Sockets><Socket itemId="1" nodeId="${SOCKET}"/><Socket itemId="1" nodeId="38296"/></Sockets>`,
		);
		const r = await compare(
			host,
			inSocket(
				inSocket(guide, SOCKET, crucible("Giant's Blood")),
				38296,
				OTHER,
			),
			mine,
		);
		const row = r.rows.find((x) => x.key === "jewel:38296");
		expect(row?.name).toMatch(/\(4 points to a new socket\)$/);
		expect(row?.ehpPercent).toBeGreaterThan(0);
		expect(row?.flags).toBeUndefined();
	}, 120_000);
});

describe("a guide pair the user's build cannot hold (R-08-weapon-pair item 5)", () => {
	const NEEDS = /Instruments of Power, which your build does not have/;

	test("[R-08-weapon-pair] staff <- the same staff + focus: the focus has no number and its note names the keystone", async () => {
		const user = hold(USER, STAFF, null);
		const r = await compare(host, hold(USER, STAFF, FOCUS), user);
		const focus = unitOf(r, "Weapon 2");
		expect(focus.measuredBy).toBe("none");
		expect(focus.reason).toBe("other");
		expect(focus.note).toMatch(NEEDS);
		expect(rowOf(r, "Weapon 2")).toBeUndefined();
		expect(
			buildRankedDifferences(r).filter((e) => /Weapon [12]/.test(e.key)),
		).toEqual([]);
		expect(renderMarkdown(buildFullReport(r, version))).toMatch(NEEDS);
	}, 120_000);

	test("[R-08-weapon-pair] wand + shield <- staff + focus: the staff is measured with empty off-hand, the focus next to the wand", async () => {
		const user = hold(USER, WAND, SHIELD);
		const r = await compare(host, hold(USER, STAFF, FOCUS), user);
		const staff = unitOf(r, "Weapon 1");
		await expectReal(host, r, staff, user, hold(USER, STAFF, null));
		expect(staff.note).toMatch(/Instruments of Power/);
		expect(rowOf(r, "Weapon 1")).toBeUndefined();
		// The focus fits the user's own wand: a change on its own.
		await expectReal(
			host,
			r,
			rowOf(r, "Weapon 2") ?? {},
			user,
			hold(USER, WAND, FOCUS),
		);
		const entry = buildRankedDifferences(r).find((e) => /Weapon 1/.test(e.key));
		expect(entry?.tag).toMatch(/without yours/);
	}, 120_000);
});
