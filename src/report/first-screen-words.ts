/**
 * R-11-first-screen-words, spec/R-11.md: the short texts of the HTML's first screen. No number is computed here: they come from
 * `plainSummary` and from the warnings' own full texts, which stay in the page ("In short" and "Details").
 */
import type { PlainSummary } from "./render.ts";
import { ratioPhrase } from "./render.ts";
import { STAGE_WARNING_START } from "./stage-warning.ts";

const near = (r: number) => r >= 0.95 && r < 1.05;
const STAGE_NAME_MAX = 30;

/** Where the player stands against the guide, in one line. `stage`: the name of the guide's stage, when it is not one for this character (empty: it has no single name). */
export function standing(
	s: PlainSummary,
	c: {
		dpsStat?: string;
		mainSkill: Record<
			"guide" | "user",
			{ gem: string; dpsNotMeasured?: true; defaultAttack?: true }
		>;
		mainSkillChoice?: unknown;
		mainSkillNotice?: { guide: string };
	},
	stage?: string,
): string {
	const nameless = stage === "" || (stage ?? "").length > STAGE_NAME_MAX;
	const guide =
		stage === undefined
			? "the guide"
			: nameless
				? "the guide stage compared here"
				: `the guide's "${stage}" stage`;
	const its = (what: string) =>
		stage === undefined
			? `the guide's ${what}`
			: `the ${what} ${nameless ? "in" : "of"} ${guide}`;
	const unmeasured =
		c.dpsStat === "none" ||
		(c.mainSkill.guide.dpsNotMeasured && c.mainSkill.user.dpsNotMeasured);
	// the code may be saved on a skill the player does not play: the ratio is said with the skill it is of (Full DPS is no single skill's)
	const { gem } = c.mainSkill.user;
	const of = c.mainSkillNotice
		? `The damage is for ${gem}, not ${c.mainSkillNotice.guide}.`
		: c.mainSkill.user.defaultAttack &&
				c.mainSkillChoice === undefined &&
				c.dpsStat !== "FullDPS"
			? `The damage is for ${gem}, your weapon's basic attack.`
			: undefined;
	const dps =
		unmeasured ||
		c.mainSkill.guide.dpsNotMeasured ||
		c.mainSkill.user.dpsNotMeasured
			? null
			: s.dpsRatio;
	const ehp = s.ehpRatio;
	const damage =
		dps === null
			? undefined
			: c.dpsStat === "AverageDamage"
				? `Your average hit is ${near(dps) ? `about the same as ${its("average hit")}` : ratioPhrase(dps, its("average hit"))}`
				: near(dps)
					? `You deal about the same damage as ${guide}`
					: `You deal ${ratioPhrase(dps, its("damage"))}`;
	const noDamage = unmeasured
		? "Damage is not measured."
		: "Damage can't be compared.";
	const out: string[] = [];
	if (
		dps !== null &&
		ehp !== null &&
		c.dpsStat === "AverageDamage" &&
		near(dps) &&
		near(ehp)
	)
		out.push(
			`Your average hit and your survival are about the same as ${stage === undefined ? "the guide's" : `those of ${guide}`}.`,
		);
	else if (damage !== undefined && ehp !== null)
		out.push(
			`${damage} and ${damage.startsWith("Your") ? "you " : ""}have ${near(ehp) ? "about the same survival" : ratioPhrase(ehp, "its survival")}.`,
		);
	else if (damage !== undefined)
		out.push(`${damage}.`, "Survival can't be compared.");
	else if (ehp !== null)
		out.push(
			`You have ${near(ehp) ? `about the same survival as ${guide}` : ratioPhrase(ehp, its("survival"))}.`,
			noDamage,
		);
	else out.push(noDamage, "Survival can't be compared.");
	if (damage !== undefined && of !== undefined) out.push(of);
	const { guide: g, user: u } = s.spiritOver ?? {};
	if (g || u)
		out.push(
			`${g && u ? "Both builds'" : g ? "The guide's" : "Your"} numbers may be too high.`,
		);
	return out.join(" ");
}

const LISTED_MAX = 60;
const ver = (v: string) => v.replace("_", ".");
/** "DPS and EHP", "average hit and EHP" or "EHP" in the headline's words. */
const plainStats = (s: string) =>
	s.replace("DPS", "damage").replace("EHP", "survival");

/** Each known warning by its full text, and the line that says what it means for the numbers. */
const SHORT: readonly [RegExp, (m: string[]) => string][] = [
	[
		new RegExp(
			`^${STAGE_WARNING_START}(.+), but your (character is|numbers are for) level (\\d+), so the advice below may not fit you\\.`,
		),
		([, what, whose, level]) =>
			`Compared with the guide's ${what}, and ${whose === "character is" ? "you are" : "your numbers are for"} level ${level}: the advice may not fit you.`,
	],
	[
		/^Your code says level (\d+), but Path of Building sets your level from your passives, so your numbers are for level (\d+)\./,
		([, saved, used]) =>
			`Your numbers are for level ${used}, not ${saved}: Path of Building sets your level from your passives.`,
	],
	[
		/^(Guide|User) reserves (\S+) Spirit but has (\S+) \(.*so (?:the guide's|your) (.+?) may be higher than in game/,
		([, who, reserved, total, stats]) =>
			`${who === "Guide" ? "The guide reserves" : "You reserve"} ${reserved} Spirit but ${who === "Guide" ? "has" : "have"} ${total}: in game, ${who === "Guide" ? "its" : "your"} ${plainStats(stats ?? "")} may be lower than shown.`,
	],
	[
		/^The two builds are the same, so there is nothing to change\./,
		() =>
			"Both codes are the same build, so there is nothing to change. Did you paste one twice?",
	],
	[
		/^Partial guide: built from a game \.build file/,
		() =>
			"The guide file has no gem levels, jewels or item rolls: its totals and some changes are not measured.",
	],
	[
		/^Passive tree version differs: guide (\S+), yours (\S+)$/,
		([, g, u]) =>
			`The guide uses passive tree ${ver(g ?? "")} and you use ${ver(u ?? "")}: the passive changes may not fit your tree.`,
	],
	[
		/^Target game version differs: guide (\S+), yours (\S+)$/,
		([, g, u]) =>
			`The guide is for game version ${ver(g ?? "")} and your build for ${ver(u ?? "")}: the numbers may not compare well.`,
	],
	[
		/^Path of Building 2 \(pin [^)]*\) does not recognise: (.+)\. Numbers involving them/,
		([, list]) =>
			`Path of Building doesn't know ${list && list.length <= LISTED_MAX ? list : "some gems or items"}: numbers with ${list && list.length <= LISTED_MAX && !/[,;]/.test(list) ? "it" : "them"} are missing or wrong.`,
	],
	[
		/^(Guide|Your) build: Path of Building did not allocate (\d+) of this build's passives/,
		([, who, n]) =>
			`Path of Building left out ${n} of ${who === "Your" ? "your" : "the guide's"} passives: ${who === "Your" ? "your" : "the guide's"} numbers don't count ${n === "1" ? "it" : "them"}.`,
	],
	[
		/^(Guide|Your) build: an older Path of Building saved this code, and the current one drops its quest rewards: /,
		([, who]) =>
			who === "Guide"
				? "The guide's quest rewards were lost when its code was loaded: it is measured with less Spirit than it really has."
				: "Your quest rewards were lost when your code was loaded: your build is measured with less Spirit than it really has.",
	],
	[
		/^(\d+) changes? could not be measured: /,
		([, n]) =>
			`${n} ${n === "1" ? "change has" : "changes have"} no number: Path of Building failed on ${n === "1" ? "it" : "them"}. The other numbers are not affected.`,
	],
	[
		/^The guide and your build use different hits of (.+?) \(stat set: /,
		([, gem]) =>
			`You and the guide use different hits of ${gem}: don't compare the damage numbers.`,
	],
	[
		/^(Your|Guide's) main skill deals no (.+?) damage because of (?:your|the guide's) .+?, (.+) \("/,
		([, who, types, item]) =>
			who === "Your"
				? `Your ${item} blocks ${types} damage: mods that add it show 0 % until you change it.`
				: `The guide's ${item} blocks its ${types} damage: mods that add it show 0 % for the guide.`,
	],
	[
		/^(Your|Guide's) main skill deals no (.+?) damage \(/,
		([, who, types]) =>
			who === "Your"
				? `Your main skill can't deal ${types} damage: mods that add it show 0 %.`
				: `The guide's main skill can't deal ${types} damage: mods that add it show 0 % for the guide.`,
	],
	[
		/^Main skills differ \(guide: (.+), yours: (.+)\): this may not be the same build\.$/,
		([, g, u]) =>
			g === "(none)" || u === "(none)"
				? "A main skill is missing: damage can't be compared, and this may not be the same build."
				: `Your main skill is ${u}, the guide's is ${g}: damage can't be compared, and this may not be the same build.`,
	],
	[
		/^Guide main skill: (.+) \(the skill your build uses; the guide's PoB is saved with (.+)\)\.$/,
		([, gem, saved]) =>
			`The guide's numbers are for ${gem}, the skill you use; its code is saved with ${saved}.`,
	],
	[
		/^Your code was saved with (.+), your weapon's basic attack, as the main skill/,
		([, gem]) =>
			`Your code is saved on ${gem}, your weapon's basic attack: if you play another skill, the damage numbers are not about it.`,
	],
	[
		/^This report is about (.+), the main skill your code was saved with\. (?:The guide's main skill is|Path of Building shows more DPS for the guide with) (.+?), which you have too/,
		([, saved, other]) =>
			`The damage numbers are for ${saved}, the main skill of your code. If you play ${other}, compare again with it selected.`,
	],
	[
		/^Your main skill: (.+) \(your choice; the code was saved with (.+?)\)\.( DPS is still your Full DPS total)?/,
		([, name, saved, total]) =>
			total
				? `You picked ${name} (your code is saved with ${saved}), but the damage numbers are still your Full DPS total.`
				: `The damage numbers are for ${name}, the skill you picked; your code is saved with ${saved}.`,
	],
	[
		/^Path of Building shows an infinite .+, so DPS is not measured\.$/,
		() => "Path of Building shows infinite damage, so damage is not measured.",
	],
	[
		/^Path of Building shows an infinite .+, so DPS here is the main skill's (.+) on both sides\.$/,
		([, stat]) =>
			`Path of Building shows infinite damage: the damage numbers are the main skill's ${stat} instead.`,
	],
	[
		/^DPS: this is your Full DPS\. The guide's counts (no skill|other skills), /,
		([, what]) =>
			what === "no skill"
				? "The guide ticks no skill for Full DPS, so damage can't be compared."
				: "Your Full DPS and the guide's count different skills, so damage can't be compared.",
	],
	[
		/^DPS: your PoB (?:counts skills in Full DPS but the guide counts (none)|and the guide's count different skills in Full DPS)/,
		([, none]) =>
			`The guide counts ${none ? "no skill" : "other skills"} in Full DPS: the damage numbers are the main skill's alone.`,
	],
];

/** The short line of a warning, or undefined for one this list doesn't know: that one is shown whole. */
export function shortWarning(full: string): string | undefined {
	for (const [re, say] of SHORT) {
		const m = re.exec(full);
		if (m) return say([...m]);
	}
	return undefined;
}

export const BUILD_FILE_NOTE = "Guide .build file: ";

/** One line for everything the tool had to assume to rebuild a guide from a .build file. */
export const buildFileNotesLine = (n: number): string =>
	`${n} ${n === 1 ? "thing" : "things"} in the guide file had to be assumed or left out: numbers that use ${n === 1 ? "it" : "them"} are estimates.`;
