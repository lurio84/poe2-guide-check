import { readFileSync } from "node:fs";
import { decodeShareCode } from "../../src/decode.ts";
import { equipSynthetic, replaceChecked } from "./_synthetic-weapons.ts";

// The synthetic stage pair, built in-test from the 1.0 pair F4 (replaces the committed 0.5
// tests/fixtures/unit/stage-pair/, hand-built from F2, on 2026-12-21). On each side the main skill
// (Thrashing Vines, mainSocketGroup 5) is swapped for Supercharged Slam (a multi-stage skill, max stage 3)
// and Weapon 1 for a plain Felled Greatclub (Two Hand Mace). The guide saves skillStageCount 3, the user
// saves none. The user also gets a Charged Staff group (its gem grants ChargedStaffShockwavePlayer too).

const f4 = (side: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8"));

const THRASHING_VINES =
	/<Gem [^>]*gemId="Metadata\/Items\/Gem\/SkillGemThrashingVines"[^>]*\/>/;
const slam = (extra: string) =>
	`<Gem gemId="Metadata/Items/Gems/SkillGemSuperchargedSlam" skillId="SuperchargedSlamPlayer" variantId="SuperchargedSlam" nameSpec="Supercharged Slam" level="20" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true" corruptLevel="0" corrupted="nil"${extra}/>`;
const GREATCLUB: [string, string] = [
	"Weapon 1",
	"Rarity: NORMAL\nFelled Greatclub\nItem Level: 80\nQuality: 20\nLevelReq: 1\nImplicits: 0",
];
const CHARGED_STAFF_GROUP = `	<Skill enabled="true" includeInFullDPS="nil" label="" mainActiveSkill="1" mainActiveSkillCalcs="1">
				<Gem gemId="Metadata/Items/Gems/SkillGemChargedStaff" skillId="ChargedStaffPlayer" variantId="ChargedStaff" nameSpec="Charged Staff" level="19" quality="20" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true" corruptLevel="0" corrupted="nil"/>
			</Skill>
		`;

/** Guide side: Supercharged Slam saved at stage 3, Felled Greatclub. */
export function stagePairGuide(): string {
	return equipSynthetic(
		replaceChecked(f4("guide"), THRASHING_VINES, slam(' skillStageCount="3"')),
		[GREATCLUB],
	);
}

/** User side: Supercharged Slam with no saved stage, Felled Greatclub, plus a Charged Staff group. */
export function stagePairUser(): string {
	return equipSynthetic(
		replaceChecked(f4("user"), THRASHING_VINES, slam("")),
		[GREATCLUB],
		CHARGED_STAFF_GROUP,
	);
}
