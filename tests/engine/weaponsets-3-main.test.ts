import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-33e (spec/R-33.md): a main skill computed in weapon set 3 on both builds is measured.
// F5 Pounce groups (set 3 only): guide group 5, user group 9 (1-based mainSocketGroup), probed
// 2026-12-17 (agy ws3-mech, saved config): mainSkillWeaponSet 3 on both, Compare returns no
// weapon rows, loopMeasure on "Weapon 1 Set 3" = TotalDPS +12.16 %, TotalEHP +1.14 %.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const withMain = (xml: string, group: number) => {
	if ((xml.match(/mainSocketGroup="\d+"/g) ?? []).length !== 1)
		throw new Error("fixture changed: expected one mainSocketGroup");
	return xml.replace(/mainSocketGroup="\d+"/, `mainSocketGroup="${group}"`);
};
const guidePounce = withMain(xmlOf("F5/guide.txt"), 5);
const userPounce = withMain(xmlOf("F5/user.txt"), 9);
const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};
type U = {
	slot?: string;
	userSlot?: string;
	measuredBy: string;
	reason?: string;
	dpsPct?: number;
	rowKeys?: string[];
	setKey?: string;
};
const isWeaponSlot = (s: unknown) =>
	typeof s === "string" && /^Weapon [12]( Swap| Set 3)?$/.test(s);

describe("R-33e main skill in weapon set 3 (engine)", () => {
	let host: EngineHost;
	let pounceReport: ReturnType<typeof compareReport> | undefined;
	const getPounceReport = () => {
		pounceReport ??= compareReport(host, guidePounce, userPounce);
		return pounceReport;
	};
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-33e] both mains in set 3: set-3 weapon units measured, set 1/2 weapons swap-slot, EHP in set 3", async () => {
		const r = await getPounceReport();
		const units = r.units as unknown as U[];
		const weapon = units.filter(
			(u) => isWeaponSlot(u.slot) || isWeaponSlot(u.userSlot),
		);
		const onSet3 = weapon.filter(
			(u) => u.slot?.endsWith(" Set 3") || u.userSlot?.endsWith(" Set 3"),
		);
		expect(onSet3.length).toBeGreaterThan(0);
		for (const u of onSet3) expect(u.measuredBy).toBe("loop");
		// assumed: compareReport's default config keeps the talisman near the probed +12.16 %
		// (probe used the saved config); the band only guards sign and order of magnitude.
		const best = Math.max(...onSet3.map((u) => u.dpsPct ?? 0));
		expect(best).toBeGreaterThan(5);
		expect(best).toBeLessThan(25);
		for (const u of weapon.filter((w) => !onSet3.includes(w))) {
			expect(u.measuredBy).toBe("none");
			expect(u.reason).toBe("swap-slot");
		}
		const ehp = r.basis.ehpWeaponSet as
			| { guide: { measured: number }; user: { measured: number } }
			| undefined;
		expect(ehp?.guide.measured).toBe(3);
		expect(ehp?.user.measured).toBe(3);
		const full = buildFullReport(r, version);
		expect(full.rankedDifferences.some((d) => d.key.includes("Set 3"))).toBe(
			true,
		);
		const md = renderMarkdown(full);
		expect(md).not.toMatch(
			/third weapon set, which this tool does not support/,
		);
	}, 600_000);

	test("[R-33e] a guide whose saved main is in set 3 is aligned before the check (user main in set 3 too)", async () => {
		// Guide saved on Pounce, user on Pounce: no refusal even though the guide's saved main is set 3.
		await expect(getPounceReport()).resolves.toBeTruthy();
	}, 600_000);
	test("[R-33e] a guide saved on a set 1/2 main is aligned onto the user's set-3 main and measured", async () => {
		// F5 guide at its saved main (Eviscerate, sets 1/2) vs the user on Pounce (set 3 only):
		// R-17l switches the guide to its Pounce group, so both mains are computed in set 3 (probe 2026-12-17).
		const r = await compareReport(host, xmlOf("F5/guide.txt"), userPounce);
		const ehp = r.basis.ehpWeaponSet as
			| { guide: { measured: number }; user: { measured: number } }
			| undefined;
		expect(ehp?.guide.measured).toBe(3);
		expect(ehp?.user.measured).toBe(3);
	}, 600_000);
});
