import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { readFacts } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { STAGE_WARNING_START } from "../../src/report/stage-warning.ts";
import { render } from "./_cards.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// F6's own "Level 1-6" stage is the finished 1.0 build under an old name (117 passive points, 54 gems,
// 15 items), so it gives no notice. The placement checks run on the same guide with that stage made a
// real one: a level 6 character, the first 5 points of its tree, and its "Level 6-14" gems and items.

const f6 = (side: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/F6/${side}.txt`, "utf8"));

let own: EngineHost | undefined;
const host = () => {
	own ??= new EngineHost();
	return own;
};
afterAll(async () => {
	await own?.shutdown();
	await shutdownReportHost();
});

function swap(xml: string, from: RegExp, to: (match: string) => string) {
	const found = from.exec(xml)?.[0];
	if (found === undefined) throw new Error(`levelling guide: no ${from}`);
	return xml.replace(found, () => to(found));
}

/** The class start and the `points` passives nearest to it on the build's own tree. */
async function firstPassives(xml: string, points: number): Promise<number[]> {
	const { buildId } = await host().call<{ buildId: number }>("load", {
		xml,
	});
	const { nodes } = (await readFacts(host(), buildId)).tree;
	const byId = new Map(
		nodes.filter((n) => n.ascendancy === null).map((n) => [n.id, n]),
	);
	const start = nodes.find((n) => n.type === "ClassStart");
	if (!start) throw new Error("levelling guide: no class start");
	const taken = [start.id];
	for (const id of taken)
		for (const next of byId.get(id)?.linked ?? [])
			if (taken.length <= points && byId.has(next) && !taken.includes(next))
				taken.push(next);
	return taken;
}

async function levellingGuide(): Promise<string> {
	const xml = f6("guide");
	const nodes = await firstPassives(xml, 5);
	const setOf = (tag: string, id: number) =>
		new RegExp(`<${tag}\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?</${tag}>`);
	const bodyOf = (set: string) => set.slice(set.indexOf(">"));
	let out = swap(xml, /<Build\b[^>]*>/, (tag) =>
		tag.replace(/ level="94"/, ' level="6"'),
	);
	out = swap(
		out,
		/<Spec\b[^>]*title="Level 1-6"[\s\S]*?<\/Spec>/,
		() =>
			`<Spec title="Level 1-6" treeVersion="1_0" classId="10" classInternalId="10" ascendClassId="0" ascendancyInternalId="" secondaryAscendClassId="nil" masteryEffects="" nodes="${nodes.join(",")}"></Spec>`,
	);
	for (const tag of ["SkillSet", "ItemSet"]) {
		const low = setOf(tag, 3).exec(xml)?.[0] ?? "";
		out = swap(
			out,
			setOf(tag, 2),
			(set) => set.slice(0, set.indexOf(">")) + bodyOf(low),
		);
	}
	return out;
}

describe("levelling-stage notice", () => {
	test("[R-19] leads the Markdown warnings and the HTML attention box", async () => {
		const guide = await levellingGuide();
		const report = await compareReport(host(), guide, f6("user"));
		expect(report.tree?.guide).toMatchObject({ level: 6, passivePoints: 5 });
		const { md, page } = render(report);
		const first = md.split("\n").find((l) => l.startsWith("> "));
		expect(first).toContain(`> ⚠ ${STAGE_WARNING_START}"Level 1-6" sets`);
		expect(md.split(STAGE_WARNING_START)).toHaveLength(2);
		const box = page.slice(page.indexOf('class="attention"'));
		expect(box.slice(0, box.indexOf("</p>"))).toContain("Guide stage");
		// the guide's other stages are all on refused trees: none is suggested, in the MCP summary too
		const mcp = JSON.parse(summarize(report, "/tmp/r.json"));
		for (const text of [first, mcp.levelStageWarning]) {
			expect(text).toContain("which cannot be compared");
			expect(text).not.toContain("Endgame");
		}
	}, 300_000);

	test("[R-19] none on F6 itself: its tree is a finished one, whatever its title", async () => {
		const report = await fixtureReport("F6");
		expect(report.tree?.guide.passivePoints).toBe(117);
		expect(report.basis.guideSets?.refusedTrees).toEqual([
			"2",
			"3",
			"4",
			"5",
			"6",
		]);
		const { md, page } = render(report);
		expect(md).toContain(
			"Guide stage compared: Level 1-6 (the other 5 are on an Early Access passive tree, which can't be compared)\n",
		);
		expect(md).not.toContain(STAGE_WARNING_START);
		expect(page).not.toContain(STAGE_WARNING_START);
		const mcp = JSON.parse(summarize(report, "/tmp/r.json"));
		expect(mcp).not.toHaveProperty("levelStageWarning");
	}, 300_000);
});
