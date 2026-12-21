import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { readFacts } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-33d (spec/R-33.md): three-set builds are accepted with set 3 inactive; only a main skill
// used in set 3 alone is refused. manifold-master.txt: real Master at Arms save, main group 3
// (War Banner, sets 1-3), group 6 = Pounce with set1/set2 false and set3 true, a talisman in
// "Weapon 1 Set 3" and no other weapon. Probed 2026-12-15 at 3d6df1a (agy, ws3-disc2) on a
// sibling save: a set-3-only main group is computed with mainEnv.weaponSet 3 under active set 1.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const manifold = xmlOf("unit/manifold-master.txt");
// Two-set build: no group of the F4 guide carries set3 (probed 2026-12-21; was the F1 guide).
const f4Guide = xmlOf("F4/guide.txt");
const f4User = xmlOf("F4/user.txt");
const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};
type Loaded = { buildId: number };

/** Makes the 6th socket group (Pounce, set 3 only) the main skill. */
const withPounceMain = (xml: string) => {
	if ((xml.match(/mainSocketGroup="\d+"/g) ?? []).length !== 1)
		throw new Error("fixture changed: expected one mainSocketGroup");
	return xml.replace(/mainSocketGroup="\d+"/, 'mainSocketGroup="6"');
};

describe("R-33d three weapon sets accepted, set 3 inactive (engine)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-33d] facts carry set3 on every group of a three-set build and none on a two-set build", async () => {
		const m = await host.call<Loaded>("load", { xml: manifold });
		const mf = await readFacts(host, m.buildId);
		expect(mf.skills.groups.length).toBeGreaterThanOrEqual(6);
		for (const g of mf.skills.groups) expect(typeof g.set3).toBe("boolean");
		expect(mf.skills.groups[5]).toMatchObject({
			set1: false,
			set2: false,
			set3: true,
		});
		expect(
			(mf.skills as { mainSkillWeaponSet?: number }).mainSkillWeaponSet,
		).toBe(1);
		const f = await host.call<Loaded>("load", { xml: f4Guide });
		const ff = await readFacts(host, f.buildId);
		for (const g of ff.skills.groups) expect("set3" in g).toBe(false);
	}, 120_000);

	test("[R-33d] a three-set guide against a two-set user compares; set-3 weapon units are swap-slot and never ranked", async () => {
		for (const [guide, user] of [
			[manifold, f4User],
			[f4User, manifold],
		] as const) {
			const r = await compareReport(host, guide, user);
			// Under a non-identity mapping the user's " Set 3" slot is the unit's userSlot
			// (F4 user vs manifold picks swap-2-3, R-33 rule 4), so both sides count.
			const onSet3 = (s: unknown) =>
				typeof s === "string" && s.endsWith(" Set 3");
			const set3 = r.units.filter(
				(u) =>
					onSet3((u as { slot?: unknown }).slot) ||
					onSet3((u as { userSlot?: unknown }).userSlot),
			);
			expect(set3.length).toBeGreaterThan(0);
			for (const u of set3) {
				expect(u.measuredBy).toBe("none");
				expect((u as { reason?: string }).reason).toBe("swap-slot");
			}
			const full = buildFullReport(r, version);
			expect(
				full.rankedDifferences.filter((d) => d.key.endsWith(" Set 3")),
			).toEqual([]);
		}
	}, 600_000);

	test("[R-33d] the Markdown tree section shows weapon set 3 points when a build has them", async () => {
		const r = await compareReport(host, manifold, f4User);
		const md = renderMarkdown(buildFullReport(r, version));
		const ws3 = (
			r.tree as { guide?: { weaponSet3Points?: number } } | undefined
		)?.guide?.weaponSet3Points;
		expect(ws3).toBeGreaterThan(0); // checked 2026-12-15: the save has a <WeaponSet3 nodes="..."> list
		expect(md).toMatch(/Weapon set 3 points/);
	}, 300_000);

	// Review 2026-12-15 (Opus): R-17l re-aims the guide's main skill at the user's. With F5's user
	// save as the guide and F5's guide save as the user, its main moved to group 6 (Infernal Cry,
	// all sets), the guide's only Infernal Cry group is set-3-only (probed: the aligned guide main
	// became that group, EHP set 3), so the refusal must also read the aligned guide.
	// Runs once pair F5 is on main (PR #16).
	const hasF5 = existsSync("tests/fixtures/F5/guide.txt");
	test.skipIf(!hasF5)(
		"[R-33d] a guide main skill aligned onto a set-3-only group is refused",
		async () => {
			const guide = xmlOf("F5/user.txt");
			const userXml = xmlOf("F5/guide.txt");
			if ((userXml.match(/mainSocketGroup="\d+"/g) ?? []).length !== 1)
				throw new Error("fixture changed: expected one mainSocketGroup");
			const user = userXml.replace(
				/mainSocketGroup="\d+"/,
				'mainSocketGroup="6"',
			);
			await expect(compareReport(host, guide, user)).rejects.toThrow(
				"Guide build's main skill is used only in the third weapon set, which this tool does not support yet.",
			);
		},
		600_000,
	);

	test("[R-33d] a main skill used only in weapon set 3 is refused, naming the build", async () => {
		const pounce = withPounceMain(manifold);
		const p = await host.call<Loaded>("load", { xml: pounce });
		expect(
			(
				(await readFacts(host, p.buildId)).skills as {
					mainSkillWeaponSet?: number;
				}
			).mainSkillWeaponSet,
		).toBe(3);
		await expect(compareReport(host, pounce, f4User)).rejects.toThrow(
			"Guide build's main skill is used only in the third weapon set, which this tool does not support yet.",
		);
		await expect(compareReport(host, f4User, pounce)).rejects.toThrow(
			"User build's main skill is used only in the third weapon set, which this tool does not support yet.",
		);
	}, 600_000);
});
