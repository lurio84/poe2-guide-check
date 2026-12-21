import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-17l (spec/R-17.md): switching the guide's main socket group is undone exactly, set1/set2 included.

type Group = { enabled: boolean; set1: boolean; set2: boolean };
type State = {
	main: { group: number; gem: string; CombinedDPS: number; FullDPS: number };
	ehp: unknown;
	sets: { enabled: boolean; set1: boolean; set2: boolean }[];
};

const host = new EngineHost();

afterAll(async () => {
	await host.shutdown();
});

async function state(buildId: number): Promise<State> {
	const main = await host.call<State["main"]>("mainSkill", { buildId });
	const ehp = await host.call("weaponSetEhp", { buildId });
	const facts = await host.call<{ skills: { groups: Group[] } }>("facts", {
		buildId,
	});
	const sets = facts.skills.groups.map((g) => ({
		enabled: g.enabled,
		set1: g.set1,
		set2: g.set2,
	}));
	return { main, ehp, sets };
}

function guideXml(id: "F4" | "F6"): string {
	return decodeShareCode(
		readFileSync(`tests/fixtures/${id}/guide.txt`, "utf8"),
	);
}

describe("R-17l: mainSocketGroup mutate/restore", () => {
	test("[R-17] F6/F4 guide: switching the main group and restoring leaves the build as loaded", async () => {
		// Probe 2026-12-21: F6 guide group 2 holds the user's main skill (Hollow Focus; saved main group 1,
		// Rend); F4 guide group 2 (Sigil of Power) is bound to weapon set 2 only (saved main group 5, set 1).
		for (const [id, group] of [
			["F6", 2],
			["F4", 2],
		] as const) {
			const { buildId } = await host.call<{ buildId: number }>("load", {
				xml: guideXml(id),
				name: "guide",
			});
			const before = await state(buildId);
			const { token } = await host.call<{ token: number }>("mutate", {
				buildId,
				kind: "mainSocketGroup",
				group,
			});
			const during = await host.call<State["main"]>("mainSkill", { buildId });
			expect(during.group, id).toBe(group);
			// A nested token is undone first (LIFO), as compareReport nests configBatch/weaponSet.
			const inner = await host.call<{ token: number }>("mutate", {
				buildId,
				kind: "weaponSet",
				set: 2,
			});
			await host.call("restore", { buildId, token: inner.token });
			await host.call("restore", { buildId, token });
			expect(await state(buildId), id).toEqual(before);
		}
	}, 300_000);

	test("[R-17] a mainSocketGroup mutate on a missing group fails and changes nothing", async () => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: guideXml("F6"),
			name: "guide",
		});
		const before = await state(buildId);
		await expect(
			host.call("mutate", { buildId, kind: "mainSocketGroup", group: 999 }),
		).rejects.toThrow(/no socket group 999/);
		expect(await state(buildId)).toEqual(before);
	}, 300_000);
});
