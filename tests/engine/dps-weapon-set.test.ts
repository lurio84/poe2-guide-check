import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { itemBench, savedInSet, xmlOf } from "./_item-edits.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17u (spec/R-17.md). Both F4 builds use Thrashing Vines in either weapon set and are saved on set 1, where it
// does more: guide 102,302 against 19,960 in set 2, user 9,186 against 5,362 (their own config, 2026-12-24).

const GUIDE = xmlOf("F4/guide.txt");
const USER = xmlOf("F4/user.txt");

const dpsSets = (r: CompareReport) =>
	(r.basis as { dpsWeaponSet?: unknown }).dpsWeaponSet;
/** The report without the sets the files were saved on. */
function besidesSaved(r: CompareReport) {
	const { ehpWeaponSet, ...basis } = r.basis;
	return {
		...r,
		basis: {
			...basis,
			dpsWeaponSet: undefined,
			ehpMeasured: [ehpWeaponSet?.guide.measured, ehpWeaponSet?.user.measured],
		},
	};
}
/** The section the line is in since R-11-first-screen. */
const measured = (r: CompareReport) => {
	const version = { guide: "1_0", user: "1_0", same: true };
	const full = buildFullReport(r, {
		tree: version,
		target: version,
		ok: true,
		warnings: [],
	});
	const section = renderMarkdown(full)
		.split("\n## ")
		.find((s) => s.startsWith("How this was measured"));
	return section ?? "";
};

describe("[R-17u] DPS is measured in the weapon set where the compared skill does more", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});
	const { report, totals } = itemBench(() => host);
	/** Both builds saved on set 1: the stored F4 report. The one saved on the other set is always measured here. */
	const asSaved = () => fixtureReport("F4", "pinnacle-boss");

	test("[R-17u] saved on that set already: nothing to say", async () => {
		const r = await asSaved();
		expect(dpsSets(r)).toBeUndefined();
		expect(measured(r)).toContain("EHP measured in:");
		expect(measured(r)).not.toContain("DPS measured in:");
	}, 300_000);

	test("[R-17u] a guide saved on the other set gives the same report", async () => {
		const r = await report(savedInSet(GUIDE, 2), USER);
		expect(dpsSets(r)).toEqual({
			guide: { saved: 2, measured: 1 },
			user: { saved: 1, measured: 1 },
		});
		expect(r.basis.ehpWeaponSet?.guide.saved).toBe(2);
		expect(measured(r)).toContain(
			"DPS measured in: guide weapon set 1 (saved: 2), your weapon set 1 (saved: 1)",
		);
		expect(besidesSaved(r)).toEqual(besidesSaved(await asSaved()));
	}, 600_000);

	test("[R-17u] so does a player's build saved on the other set", async () => {
		const r = await report(GUIDE, savedInSet(USER, 2), "none");
		expect(dpsSets(r)).toEqual({
			guide: { saved: 1, measured: 1 },
			user: { saved: 2, measured: 1 },
		});
		// Without a preset is preset "none": compareReport reads both as no preset at all.
		expect(besidesSaved(r)).toEqual(besidesSaved(await fixtureReport("F4")));
	}, 600_000);

	test("[R-17u] a main skill tied to one set has one candidate", async () => {
		// F6's guide: Rend is bound to set 2.
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: xmlOf("F6/guide.txt"),
		});
		const before = await totals(buildId, ["TotalDPS", "TotalEHP"]);
		const r = await host.call<{ saved: number; sets: { set: number }[] }>(
			"weaponSetDps",
			{ buildId },
		);
		expect(r.saved).toBe(2);
		expect(r.sets.map((s) => s.set)).toEqual([2]);
		expect(await totals(buildId, ["TotalDPS", "TotalEHP"])).toEqual(before);
	}, 300_000);
});
