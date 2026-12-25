import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	gemTag,
	groupOff,
	inFullDps,
	replaceGem,
	supportTag,
	withoutGroup,
} from "./_group-edits.ts";
import {
	addMod,
	edit,
	itemBench,
	pct,
	slot,
	TOL,
	xmlOf,
} from "./_item-edits.ts";

// R-08-full-dps (spec/R-08.md, item 9). The user counts one skill that is not the main one in Full DPS, and the guide's
// version leaves it without damage. PoB then shows Full DPS 0; the main skill's own DPS never takes its place.
// Expected numbers are PoB's for the user's XML with that change, loaded fresh. Every guide counts
// the user's skills in some other way, so Full DPS is the stat (R-17t).

/** One more skill group, counted in Full DPS. */
const withCounted = (xml: string, ...tags: string[]) =>
	edit(
		xml,
		"</SkillSet>",
		`<Skill enabled="true" includeInFullDPS="true" label="" mainActiveSkill="1" set1="true" set2="true" set3="true">${tags.join("")}</Skill></SkillSet>`,
	);

const F4 = xmlOf("F4/user.txt");
const F7 = xmlOf("F7/user.txt");
// Entangle as the second skill of a Ghost Dance group, so the user's Entangle group is still one the guide lacks.
const F4_GUIDE = withCounted(
	withoutGroup(xmlOf("F4/guide.txt"), "Entangle"),
	gemTag(F7, "Ghost Dance"),
	gemTag(F4, "Entangle"),
);
const F7_GUIDE = xmlOf("F7/guide.txt");

/** Both weapon sets exchanged and the other one saved as active, so the same weapons sit in the other slots. */
const mirrored = (xml: string) =>
	xml
		.replace(
			/(name|slot)="(Weapon [12])( Swap)?"/g,
			(_m, key, slot, swap) => `${key}="${slot}${swap ? "" : " Swap"}"`,
		)
		.replace(/<WeaponSet([12])\b/g, (_m, n) => `<WeaponSet${3 - Number(n)}`)
		.replace(/set1="(\w+)"(\s+)set2="(\w+)"/g, 'set1="$3"$2set2="$1"')
		.replace(/weaponSet="1"/g, 'weaponSet="2"');

const itemText = (xml: string, id: number) =>
	new RegExp(`<Item id="${id}"[^>]*>([\\s\\S]*?)</Item>`).exec(
		xml,
	)?.[1] as string;

describe("[R-08-full-dps] a change that leaves no skill counted in Full DPS", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const { report, oracle } = itemBench(() => host);

	/** The unit's DPS % beside PoB's for `user` saved as `changed`. */
	async function measure(
		guide: string,
		user: string,
		changed: string,
		find: (u: CompareReport["units"][number]) => boolean,
	) {
		const r = await report(guide, user, "none");
		const unit = r.units.find(find);
		if (unit?.measuredBy !== "loop") throw new Error("not a loop unit");
		return {
			stat: r.dpsStat,
			dpsPct: unit.dpsPct,
			setKey: unit.setKey,
			want: pct(await oracle(r, user, "dps"), await oracle(r, changed, "dps")),
		};
	}
	const removal = (user: string, guide = F4_GUIDE) =>
		measure(
			guide,
			user,
			groupOff(user, "Entangle"),
			(u) =>
				u.kind === "skill-group" && u.op === "remove" && u.name === "Entangle",
		);

	test("[R-08-full-dps] taking the counted group out reads -100 %", async () => {
		const m = await removal(inFullDps(F4, "Entangle"));
		expect(m).toMatchObject({ stat: "FullDPS", want: -100, dpsPct: -100 });
	}, 300_000);

	test("[R-08-full-dps] a support swap that takes all its damage reads -100 %", async () => {
		// Orb of Storms deals lightning damage only; Pure Brutality allows none. The user's gloves, which have
		// Culling Strike, come off: with it PoB lists a "Full Culling DPS" of 0 as a counted skill.
		const user = slot(inFullDps(F7, "Orb of Storms"), "Gloves", 0);
		const changed = replaceGem(
			user,
			"Orb of Storms",
			"Chain II",
			supportTag("Pure Brutality", "SupportBrutalityPlayerThree"),
		);
		// The guide's ring gives Orb of Storms physical damage, so it still counts there.
		const m = await measure(
			addMod(changed, 6, "Gain 20% of Damage as Extra Physical Damage"),
			user,
			changed,
			(u) => u.kind === "support" && u.name === "Pure Brutality",
		);
		expect(m.setKey).toMatch(/^gem-swap:/);
		expect(m).toMatchObject({ stat: "FullDPS", want: -100, dpsPct: -100 });
	}, 300_000);

	test("[R-08-full-dps] a weapon swap that takes away the wand granting it reads -100 %", async () => {
		const user = mirrored(inFullDps(F7, "Shard of Winter"));
		// The guide's wand and focus (items 14 and 24) in place of the user's wand and shield (15 and 11).
		const changed = edit(
			edit(user, itemText(user, 15), itemText(F7_GUIDE, 14)),
			itemText(user, 11),
			itemText(F7_GUIDE, 24),
		);
		// The guide has the skill as a gem of its own, and Spark, ticked in the fixture, is not counted.
		const m = await measure(
			withCounted(
				edit(F7_GUIDE, 'includeInFullDPS="true"', 'includeInFullDPS="false"'),
				gemTag(F7, "Shard of Winter"),
			),
			user,
			changed,
			(u) => u.kind === "item" && u.slot === "Weapon 1",
		);
		expect(m.setKey).toBe("slotset:Weapon 1+Weapon 2");
		expect(m).toMatchObject({ stat: "FullDPS", want: -100, dpsPct: -100 });
	}, 300_000);

	test("[R-08-full-dps] with another counted skill left, or none counted at all, it is still PoB's number", async () => {
		for (const [user, stat, guide] of [
			[
				inFullDps(inFullDps(F4, "Entangle"), "Thrashing Vines"),
				"FullDPS",
				inFullDps(F4_GUIDE, "Thrashing Vines"),
			],
			[F4, "CombinedDPS", F4_GUIDE],
		] as const) {
			const m = await removal(user, guide);
			expect(m.stat).toBe(stat);
			expect(Math.abs(m.dpsPct - m.want)).toBeLessThan(TOL);
		}
	}, 600_000);
});
