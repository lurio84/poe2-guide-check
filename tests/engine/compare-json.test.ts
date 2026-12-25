import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17 slice 2 (units, main skill, config basis, JSON) through the engine. Contract:
// contracts/archive/R-17-json.md. Expected values probed at pin fe64d19 on 1.0 fixtures F6 and F7
// (plus minimal in-test XML edits of F6 for swapped weapon sets and an identical Charm 2 slot).

type Reason = "swap-slot" | "same-name-item" | "group-merged" | "other";
// assumed: each report unit is the R-07 unit's own fields plus measuredBy/rowKeys/reason/note.
type ReportUnit = {
	kind: string;
	op?: string;
	slot?: string;
	name?: string;
	sameName?: boolean;
	measuredBy: "compare" | "loop" | "none";
	rowKeys?: string[];
	reason?: Reason;
	note?: string;
	nodes?: number[];
};
// assumed: main skill fields `group` (socket group index) and `gem` (active gem name).
type MainSkill = {
	group: number;
	gem: string;
	AverageDamage?: number;
	CombinedDPS: number;
	FullDPS: number;
	TotalDPS: number;
	switchedFrom?: { group: number; gem: string };
	statSet?: { effective: number; saved: number | null; labels: string[] };
};
type ConfigEntry = {
	key: string;
	label: string;
	guide: unknown;
	user: unknown;
	setBy: "guide" | "user" | "both";
	same: boolean;
};
type Row = { key: string; category: string; dps: number; ehp: number };
type Report = {
	dpsStat: string;
	weaponSetMapping: "identity" | "swapped";
	mainSkill: { guide: MainSkill; user: MainSkill };
	dpsComparable: boolean;
	config: ConfigEntry[];
	units: ReportUnit[];
	rows: Row[];
	unmappedRows: string[];
	unrankedRows?: { key: string; reason: string }[];
	unallocatedPassives?: { guide: { id: number }[]; user: { id: number }[] };
};

const REPORT_TS = "../../src/compare/report.ts";
const loadReport = async () =>
	(await import(/* @vite-ignore */ REPORT_TS)) as {
		compareReport: (
			engine: EngineHost,
			guideXml: string,
			userXml: string,
		) => Promise<Report>;
	};

const pair = (f: "F6" | "F7", side: "guide" | "user") =>
	`tests/fixtures/${f}/${side}.txt`;
const xmlOf = (f: "F6" | "F7", side: "guide" | "user") =>
	decodeShareCode(readFileSync(pair(f, side), "utf8"));

/** Applies a string/regex replacement and asserts it actually changed the XML. */
function replaceChecked(
	xml: string,
	pattern: string | RegExp,
	replacement: string,
	label: string,
): string {
	const next = xml.replace(pattern, replacement);
	expect(next, `expected XML replace to match: ${label}`).not.toBe(xml);
	return next;
}

/** F6 user XML with weapon sets 1 and 2 swapped and active weapon set set to 2. */
function f6SwappedUserXml(): string {
	let xml = xmlOf("F6", "user");
	xml = replaceChecked(
		xml,
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="1">',
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="2">',
		"Items weaponSet 1 -> 2",
	);
	xml = replaceChecked(
		xml,
		'<ItemSet id="1" title="Default" weaponSet="1">',
		'<ItemSet id="1" title="Default" weaponSet="2">',
		"ItemSet weaponSet 1 -> 2",
	);
	xml = replaceChecked(xml, /name="Weapon 1"/g, 'name="__W1__"', "W1 -> tmp");
	xml = replaceChecked(
		xml,
		/name="Weapon 1 Swap"/g,
		'name="Weapon 1"',
		"W1 Swap -> W1",
	);
	xml = replaceChecked(
		xml,
		/name="__W1__"/g,
		'name="Weapon 1 Swap"',
		"tmp -> W1 Swap",
	);
	xml = replaceChecked(xml, /name="Weapon 2"/g, 'name="__W2__"', "W2 -> tmp");
	xml = replaceChecked(
		xml,
		/name="Weapon 2 Swap"/g,
		'name="Weapon 2"',
		"W2 Swap -> W2",
	);
	xml = replaceChecked(
		xml,
		/name="__W2__"/g,
		'name="Weapon 2 Swap"',
		"tmp -> W2 Swap",
	);
	return xml;
}

/** Extracts the item body for `slot` in the build's active ItemSet. */
function slotItemBody(buildXml: string, slot: string): string {
	const activeId =
		/<Items[^>]*activeItemSet="(\d+)"/.exec(buildXml)?.[1] ?? "1";
	const setBlock =
		new RegExp(
			`<ItemSet[^>]*id="${activeId}"[^>]*>([\\s\\S]*?)</ItemSet>`,
		).exec(buildXml)?.[1] ?? buildXml;
	const tag = new RegExp(`<Slot\\b[^>]*\\bname="${slot}"[^>]*>`).exec(
		setBlock,
	)?.[0];
	const id = tag ? /\bitemId="(\d+)"/.exec(tag)?.[1] : undefined;
	if (!id) throw new Error(`slot ${slot} not found`);
	const m = new RegExp(`<Item id="${id}"[^>]*>([\\s\\S]*?)</Item>`).exec(
		buildXml,
	);
	if (!m) throw new Error(`item ${id} not found`);
	return m[1] as string;
}

/** F6 user XML with Charm 2 replaced by the guide's exact Charm 2 item text. */
function f6IdenticalCharm2UserXml(): string {
	const guideCharm = slotItemBody(xmlOf("F6", "guide"), "Charm 2");
	const userXml = xmlOf("F6", "user");
	const tag = /<Slot\b[^>]*\bname="Charm 2"[^>]*>/.exec(userXml)?.[0];
	const id = tag ? /\bitemId="(\d+)"/.exec(tag)?.[1] : undefined;
	if (!id) throw new Error("user Charm 2 not found");
	return userXml.replace(
		new RegExp(`(<Item id="${id}"[^>]*>)[\\s\\S]*?(</Item>)`),
		`$1${guideCharm}$2`,
	);
}

let host: EngineHost | undefined;
const runWith = async (guideXml: string, userXml: string) => {
	host ??= new EngineHost();
	return (await loadReport()).compareReport(host, guideXml, userXml);
};

describe.skipIf(
	!existsSync(pair("F6", "user")) || !existsSync(pair("F7", "user")),
)("Compare JSON (R-17 slice 2)", () => {
	const report = () => fixtureReport("F6") as unknown as Promise<Report>;
	const reportF7 = () => fixtureReport("F7") as unknown as Promise<Report>;
	let swappedCache: Promise<Report> | undefined;
	const reportSwapped = () => {
		swappedCache ??= runWith(xmlOf("F6", "guide"), f6SwappedUserXml());
		return swappedCache;
	};
	const itemUnit = (r: Report, slot: string) =>
		r.units.find((u) => u.kind === "item" && u.slot === slot);

	afterAll(async () => {
		await host?.shutdown();
		await shutdownReportHost();
	});

	test("[R-17] F6 synthetic swapped: weaponSetMapping is swapped and the inactive-set weapon unit is swap-slot", async () => {
		const r = await reportSwapped();
		expect(r.weaponSetMapping).toBe("swapped");
		const weapons = r.units.filter(
			(u) => u.kind === "item" && u.slot?.startsWith("Weapon"),
		);
		expect(weapons.map((u) => u.slot).sort()).toEqual([
			"Weapon 1",
			"Weapon 1 Swap",
		]);
		// R-08-swap: the guide's active-set weapon (Weapon 1) is a loop unit; only the inactive-set
		// weapon stays swap-slot.
		const active = weapons.find((u) => u.slot === "Weapon 1");
		expect(active?.measuredBy).toBe("loop");
		const swap = weapons.find((u) => u.slot === "Weapon 1 Swap");
		expect(swap?.measuredBy).toBe("none");
		expect(swap?.reason).toBe("swap-slot");
	}, 300_000);

	// R-08 (contracts/R-08-loop-items.md): same-name items moved from none/same-name-item to the loop.
	test("[R-08] F7 same-name item Belt is a loop unit", async () => {
		const r = await reportF7();
		const u = itemUnit(r, "Belt");
		expect(u, "Belt").toBeDefined();
		expect(u?.sameName, "Belt").toBe(true);
		expect(u?.measuredBy, "Belt").toBe("loop");
	}, 300_000);

	test("[R-17] F6 synthetic identical Charm 2: no unit and no row", async () => {
		const r = await runWith(xmlOf("F6", "guide"), f6IdenticalCharm2UserXml());
		expect(itemUnit(r, "Charm 2")).toBeUndefined();
		expect(r.rows.some((x) => x.key === "slot:Charm 2")).toBe(false);
	}, 300_000);

	test("[R-17] F6 tree removals are other/removal and the Wind Dancer group add is measured", async () => {
		const r = await report();
		const removals = r.units.filter(
			(u) => u.kind === "tree" && u.op === "remove",
		);
		expect(removals).toHaveLength(28);
		expect(r.unallocatedPassives).toBeUndefined();
		for (const u of removals) {
			expect(u.measuredBy).toBe("none");
			expect(u.reason).toBe("other");
			expect(u.note).toBe("removal");
		}
		const wd = r.units.find(
			(u) =>
				u.kind === "skill-group" && u.op === "add" && u.name === "Wind Dancer",
		);
		expect(wd?.measuredBy).toBe("compare");
		expect(wd?.rowKeys).toEqual(["group:3"]);
	}, 300_000);

	// R-17l / R-17o (spec/R-17.md): F6 guide is saved on Rend (group 1) and switched to the user's
	// Hollow Focus (group 2), inheriting the user's stat set 2 ("Shockwave") since the guide saved none.
	test("[R-17] F6 guide main skill switched from Rend to Hollow Focus (stat set filled), dpsComparable true", async () => {
		const r = await report();
		expect(r.mainSkill.guide.group).toBe(2);
		expect(r.mainSkill.guide.gem).toBe("Hollow Focus");
		expect(r.mainSkill.guide.switchedFrom).toEqual({
			group: 1,
			gem: "Rend",
		});
		expect(r.mainSkill.guide.statSet?.saved).toBeNull();
		expect(r.mainSkill.guide.statSet?.effective).toBe(2);
		expect(r.mainSkill.guide.AverageDamage).toBeCloseTo(14482.8, 2);
		expect(r.mainSkill.guide.CombinedDPS).toBeCloseTo(15245.06, 2);
		expect(r.mainSkill.guide.FullDPS).toBe(0);
		expect(r.mainSkill.user.group).toBe(2);
		expect(r.mainSkill.user.gem).toBe("Hollow Focus");
		expect(r.mainSkill.user.AverageDamage).toBeCloseTo(7510.7, 2);
		expect(r.mainSkill.user.CombinedDPS).toBeCloseTo(7906.0, 2);
		expect(r.mainSkill.user.FullDPS).toBe(0);
		expect(r.dpsComparable).toBe(true);
	}, 300_000);

	test("[R-17] F6 config basis: 11 user-only, 0 differing, 0 same; useEnduranceCharges setBy user with an ehp row", async () => {
		const r = await report();
		const userOnly = r.config.filter((c) => c.setBy === "user");
		const differing = r.config.filter((c) => c.setBy === "both" && !c.same);
		const same = r.config.filter((c) => c.same);
		expect(userOnly).toHaveLength(11);
		expect(differing).toHaveLength(0);
		expect(same).toHaveLength(0);
		const end = r.config.find((c) => c.key === "useEnduranceCharges");
		expect(end?.setBy).toBe("user");
		const row = r.rows.find((x) => x.key === "config:useEnduranceCharges");
		expect(row).toBeDefined();
		expect(row?.ehp).not.toBe(0);
	}, 300_000);

	test("[R-17] unmapped rows: F7 Skill gem row; F6 synthetic swapped has no nonzero unmapped or unranked weapon rows", async () => {
		const f7 = await reportF7();
		expect([...f7.unmappedRows].sort()).toEqual(["group:3"]);
		expect(f7.rows.find((x) => x.key === "group:3")?.category).toBe(
			"Skill gem",
		);

		const swapped = await reportSwapped();
		// With the user truly active on weapon set 2 (both <Items> and <ItemSet>), Compare's
		// slot:Weapon 1 row is on the inactive set and evaluates to zero, so it is neither
		// unmapped nor unranked.
		expect([...swapped.unmappedRows].sort()).toEqual([]);
		expect(swapped.unrankedRows).toBeUndefined();
	}, 300_000);

	// One run is always made here, after the synthetic ones on this engine; the other is the stored report the test files
	// share, so this also fails when the store serves a stale one.
	test("[R-17] two runs give byte-identical JSON", async () => {
		const fresh = await runWith(xmlOf("F6", "guide"), xmlOf("F6", "user"));
		expect(JSON.stringify(fresh)).toBe(JSON.stringify(await report()));
	}, 600_000);
});
