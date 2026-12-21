import { afterAll, describe, expect, test } from "vitest";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17o (spec/R-17.md): F6's guide is saved on Rend; its main skill switches to Hollow Focus (the
// user's), whose guide gem saved no stat set. PoB's default stat set 1 ("Bells") deals no damage,
// so the switched guide must use the user's stat set ("Shockwave", index 2).
type Side = {
	gem: string;
	AverageDamage: number;
	CombinedDPS: number;
	statSet?: { effective: number; saved: number | null; labels: string[] };
};
type Report = {
	mainSkill: { guide: Side & { switchedFrom?: { gem: string } }; user: Side };
	profiles: Record<string, { guide: { CombinedDPS: number } }>;
	statSetReview?: unknown;
	rows: Array<{ key: string }>;
};

describe("R-17o switched guide skill takes the user's stat set when the guide saved none", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});

	test.fails("[R-17o] F6: the switched guide Hollow Focus uses Shockwave and measures damage", async () => {
		const r = (await fixtureReport("F6", "pinnacle-boss")) as unknown as Report;
		const g = r.mainSkill.guide;
		expect(g.switchedFrom?.gem).toBe("Rend");
		expect(g.gem).toBe("Hollow Focus");
		expect(r.mainSkill.user.statSet?.effective).toBe(2);
		expect(g.statSet?.effective).toBe(2); // the user's; the guide saved none
		expect(g.AverageDamage).toBeGreaterThan(0); // probe 2026-12-21: 14,483 under the guide's loaded config
		expect(r.profiles.realistic?.guide.CombinedDPS).toBeGreaterThan(0);
	}, 300_000);

	test.fails("[R-17o] F6: no stat-set review row for an aligned (unsaved) guide stat set", async () => {
		const r = (await fixtureReport("F6", "pinnacle-boss")) as unknown as Report;
		expect(r.statSetReview).toBeUndefined();
		expect(r.rows.some((x) => x.key.startsWith("statSet:"))).toBe(false);
	}, 300_000);
});
