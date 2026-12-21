import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { type BuildDiff, diffBuilds, readFacts } from "../../src/diff/index.ts";
import type { TreeUnit } from "../../src/diff/tree.ts";
import type { NodeFact, TreeFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-07 tree part through the engine: invariants on F4-F7 (no human goldens needed) and
// synthetic variants of fixture XML. Contract: contracts/R-07-tree.md.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
type Loaded = { buildId: number };
type Calc = { output: Record<string, number> };

const isMain = (n: NodeFact) =>
	n.ascendancy === null && n.type !== "AscendClassStart";
const isTarget = (n: NodeFact) =>
	isMain(n) && (n.type === "Notable" || n.type === "Keystone");
const byId = (t: TreeFacts) => new Map(t.nodes.map((n) => [n.id, n]));
const adjacent = (a: NodeFact | undefined, b: NodeFact | undefined) =>
	!!a && !!b && (a.linked.includes(b.id) || b.linked.includes(a.id));
const treeUnits = (d: BuildDiff) =>
	d.units.filter((u): u is TreeUnit => u.kind === "tree");

/** Removes node ids from every `nodes="..."` list (Spec and WeaponSetN). */
function dropNodes(xml: string, ids: Set<number>): string {
	return xml.replace(
		/(<(?:Spec|WeaponSet\d)\b[^>]*?\bnodes=")([^"]*)(")/g,
		(_m, a: string, list: string, c: string) =>
			a +
			list
				.split(",")
				.filter((x) => x !== "" && !ids.has(Number(x)))
				.join(",") +
			c,
	);
}

/** Independent BFS: fewest guide-only main-tree nodes needed to reach `target` from the user's main tree. */
function cheapestCost(
	guide: Map<number, NodeFact>,
	user: Map<number, NodeFact>,
	target: number,
): number {
	const usable = [...guide.values()].filter(
		(n) => isMain(n) && !user.has(n.id),
	);
	const userMain = [...user.values()].filter(isMain);
	let frontier = usable.filter((n) => userMain.some((u) => adjacent(n, u)));
	const seen = new Set(frontier.map((n) => n.id));
	for (let cost = 1; frontier.length > 0; cost++) {
		if (seen.has(target) && frontier.some((n) => n.id === target)) return cost;
		const next: NodeFact[] = [];
		for (const n of frontier) {
			for (const m of usable) {
				if (!seen.has(m.id) && adjacent(n, m)) {
					seen.add(m.id);
					next.push(m);
				}
			}
		}
		frontier = next;
	}
	return Number.POSITIVE_INFINITY;
}

const allocatedIds = (t: TreeFacts) =>
	new Set(
		t.nodes
			.filter(
				(n) => n.type !== "AscendClassStart" && n.questReward === undefined,
			)
			.map((n) => n.id),
	);

/** The user's allocation and attribute choices after applying every unit. */
function applyUnits(d: BuildDiff) {
	const set = allocatedIds(d.user.tree);
	const attrs = new Map(d.user.tree.nodes.map((n) => [n.id, n.attribute]));
	const put = (id: number, op: "add" | "remove") =>
		op === "add" ? set.add(id) : set.delete(id);
	for (const u of d.units) {
		if (u.kind === "tree") for (const id of u.nodes) put(id, u.op);
		else if (u.kind === "ascendancy") put(u.nodeId, u.op);
		else if (u.kind === "attribute") attrs.set(u.nodeId, u.guide);
	}
	return { set, attrs };
}

/** A leftover unit is one connected component. */
function expectConnected(comp: NodeFact[]) {
	const reach = new Set([comp[0]?.id]);
	for (let grew = true; grew; ) {
		grew = false;
		for (const n of comp) {
			if (
				!reach.has(n.id) &&
				comp.some((m) => reach.has(m.id) && adjacent(n, m))
			) {
				reach.add(n.id);
				grew = true;
			}
		}
	}
	expect(reach.size).toBe(comp.length);
}

/** An add block: target last, first node next to the user's tree, chained, cheapest, shared flags exact. */
function expectAddBlock(
	u: TreeUnit,
	guide: Map<number, NodeFact>,
	user: Map<number, NodeFact>,
	withTarget: TreeUnit[],
) {
	const target = u.target as number;
	expect(isTarget(guide.get(target) as NodeFact)).toBe(true);
	expect(u.nodes.at(-1)).toBe(target);
	const first = guide.get(u.nodes[0] as number);
	expect(
		[...user.values()].filter(isMain).some((m) => adjacent(first, m)),
	).toBe(true);
	for (let i = 1; i < u.nodes.length; i++) {
		expect(
			adjacent(
				guide.get(u.nodes[i - 1] as number),
				guide.get(u.nodes[i] as number),
			),
		).toBe(true);
	}
	expect(u.nodes.length).toBe(cheapestCost(guide, user, target));
	const others = new Set(
		withTarget.filter((o) => o !== u).flatMap((o) => o.nodes),
	);
	expect(u.shared).toEqual(
		u.nodes
			.slice(0, -1)
			.filter((id) => others.has(id))
			.sort((a, b) => a - b),
	);
}

/** Every tree unit: nodes belong to one side only; leftovers connected; blocks well-formed. */
function expectUnit(
	u: TreeUnit,
	guide: Map<number, NodeFact>,
	user: Map<number, NodeFact>,
	withTarget: TreeUnit[],
) {
	expect(u.nodes.length).toBeGreaterThan(0);
	const own = u.op === "add" ? guide : user;
	const other = u.op === "add" ? user : guide;
	for (const id of u.nodes) {
		const n = own.get(id);
		expect(n && isMain(n) && !other.has(id)).toBe(true);
	}
	if (u.target === null) {
		expectConnected(u.nodes.map((id) => own.get(id) as NodeFact));
		expect(u.nodes).toEqual([...u.nodes].sort((a, b) => a - b));
	} else if (u.op === "add") {
		expectAddBlock(u, guide, user, withTarget);
	} else {
		expect(isTarget(user.get(u.target) as NodeFact)).toBe(true);
		expect(u.nodes[0]).toBe(u.target);
	}
}

describe("tree diff through the engine (R-07)", () => {
	let host: EngineHost;
	const diffCache = new Map<string, Promise<BuildDiff>>();
	const diffXml = async (guideXml: string, userXml: string) => {
		const g = await host.call<Loaded>("load", { xml: guideXml });
		const u = await host.call<Loaded>("load", { xml: userXml });
		return diffBuilds(host, g.buildId, u.buildId);
	};
	const pairDiff = (pair: string) => {
		let p = diffCache.get(pair);
		if (!p) {
			p = diffXml(xmlOf(`${pair}/guide.txt`), xmlOf(`${pair}/user.txt`));
			diffCache.set(pair, p);
		}
		return p;
	};
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-07] facts: read-only, stable, ascending, one ClassStart", async () => {
		const u = await host.call<Loaded>("load", { xml: xmlOf("F6/user.txt") });
		const keys = ["Life", "TotalEHP", "Str", "Dex", "Int"];
		const before = await host.call<Calc>("calc", { buildId: u.buildId, keys });
		const f1 = await readFacts(host, u.buildId);
		const f2 = await readFacts(host, u.buildId);
		const after = await host.call<Calc>("calc", { buildId: u.buildId, keys });
		expect(after.output).toEqual(before.output);
		expect(f2).toEqual(f1);
		const ids = f1.tree.nodes.map((n) => n.id);
		expect(ids).toEqual([...ids].sort((a, b) => a - b));
		expect(ids.length).toBeGreaterThan(100);
		expect(f1.tree.nodes.filter((n) => n.type === "ClassStart")).toHaveLength(
			1,
		);
		expect(f1.tree.treeVersion).toBe("1_0");
		for (const n of f1.tree.nodes) {
			expect(Array.isArray(n.linked)).toBe(true);
			expect([null, "Strength", "Dexterity", "Intelligence"]).toContain(
				n.attribute,
			);
			expect(n.id).toBeLessThan(65536);
		}
		// F6's user picks Str/Dex/Int on dozens of attribute nodes and uses both weapon sets.
		expect(
			f1.tree.nodes.filter((n) => n.attribute !== null).length,
		).toBeGreaterThan(10);
		expect(new Set(f1.tree.nodes.map((n) => n.allocMode))).toEqual(
			new Set([0, 1, 2]),
		);
		expect(f1.tree.nodes.some((n) => n.ascendancy !== null)).toBe(true);
	});

	for (const pair of ["F4", "F5", "F6", "F7"]) {
		test(`[R-07] ${pair}: applying every tree, ascendancy and attribute unit to the user's tree gives the guide's`, async () => {
			const d = await pairDiff(pair);
			const { set, attrs } = applyUnits(d);
			expect([...set].sort((a, b) => a - b)).toEqual(
				[...allocatedIds(d.guide.tree)].sort((a, b) => a - b),
			);
			const user = byId(d.user.tree);
			for (const g of d.guide.tree.nodes) {
				if (user.has(g.id))
					expect([g.id, attrs.get(g.id)]).toEqual([g.id, g.attribute]);
			}
			expect(treeUnits(d).length).toBeGreaterThan(0);
		});

		test(`[R-07] ${pair}: add blocks are cheapest connected paths; removals and leftovers are well-formed`, async () => {
			const d = await pairDiff(pair);
			const guide = byId(d.guide.tree);
			const user = byId(d.user.tree);
			const units = treeUnits(d);
			const withTarget = units.filter(
				(u) => u.op === "add" && u.target !== null,
			);
			const keys = units.map((u) => `${u.op}:${u.nodes.join(",")}`);
			expect(new Set(keys).size).toBe(keys.length);
			for (const u of units) expectUnit(u, guide, user, withTarget);
		});
	}

	test("[R-07] synthetic: a notable's dangling chain removed from the user is one add block, and the reverse one removal", async () => {
		const orig = xmlOf("F6/user.txt");
		const u = await host.call<Loaded>("load", { xml: orig });
		const facts = byId((await readFacts(host, u.buildId)).tree);
		const main = [...facts.values()].filter(isMain);
		const nbrs = (n: NodeFact) =>
			main.filter((m) => m.id !== n.id && adjacent(n, m));
		// Longest chain of Normal nodes behind a leaf notable (ties: smallest notable id).
		let best: { target: number; chain: number[] } | null = null;
		for (const r of main.filter(isTarget).sort((a, b) => a.id - b.id)) {
			if (nbrs(r).length !== 1) continue;
			const chain: number[] = [];
			let prev = r;
			let cur = nbrs(r)[0] as NodeFact;
			while (cur.type === "Normal" && nbrs(cur).length === 2) {
				chain.unshift(cur.id);
				const next = nbrs(cur).find((m) => m.id !== prev.id) as NodeFact;
				prev = cur;
				cur = next;
			}
			if (!best || chain.length > best.chain.length)
				best = { target: r.id, chain };
		}
		expect(best && best.chain.length > 0).toBe(true);
		const { target, chain } = best as { target: number; chain: number[] };
		const minus = dropNodes(orig, new Set([target, ...chain]));

		const added = await diffXml(orig, minus);
		expect(added.units).toEqual([
			{
				kind: "tree",
				op: "add",
				target,
				name: facts.get(target)?.name,
				nodes: [...chain, target],
				shared: [],
				orphans: [],
			},
		]);
		const removed = await diffXml(minus, orig);
		expect(removed.units).toEqual([
			{
				kind: "tree",
				op: "remove",
				target,
				name: facts.get(target)?.name,
				nodes: [target, ...[...chain].sort((a, b) => a - b)],
				shared: [],
				orphans: [],
			},
		]);
	});

	test("[R-07] synthetic: one attribute node switched Str to Dex is exactly one attribute unit", async () => {
		const orig = xmlOf("F5/user.txt");
		const u = await host.call<Loaded>("load", { xml: orig });
		const facts = byId((await readFacts(host, u.buildId)).tree);
		const tag = orig.match(/<AttributeOverride\b[^>]*>/)?.[0] as string;
		const list = (k: string) =>
			(tag.match(new RegExp(`${k}="([^"]*)"`))?.[1] ?? "")
				.split(",")
				.filter(Boolean);
		const str = list("strNodes");
		const id = str
			.map(Number)
			.sort((a, b) => a - b)
			.find((x) => facts.get(x)?.attribute === "Strength");
		expect(id).toBeDefined();
		const newTag = tag
			.replace(
				/strNodes="[^"]*"/,
				`strNodes="${str.filter((x) => Number(x) !== id).join(",")}"`,
			)
			.replace(
				/dexNodes="([^"]*)"/,
				(_m, d: string) => `dexNodes="${d ? `${d},` : ""}${id}"`,
			);
		const guide = orig.replace(tag, newTag);
		const d = await diffXml(guide, orig);
		expect(d.units).toHaveLength(1);
		expect(d.units[0]).toMatchObject({
			kind: "attribute",
			nodeId: id,
			user: "Strength",
			guide: "Dexterity",
		});
	});

	test("[R-07] synthetic: one ascendancy leaf missing from the user is exactly one ascendancy unit", async () => {
		const orig = xmlOf("F6/user.txt");
		const u = await host.call<Loaded>("load", { xml: orig });
		const facts = (await readFacts(host, u.buildId)).tree.nodes;
		const asc = facts.filter((n) => n.ascendancy !== null);
		const leaf = asc
			.filter((n) => n.type !== "AscendClassStart")
			.filter(
				(n) => asc.filter((m) => m.id !== n.id && adjacent(n, m)).length === 1,
			)
			.sort((a, b) => a.id - b.id)[0];
		expect(leaf).toBeDefined();
		const id = (leaf as NodeFact).id;
		const d = await diffXml(orig, dropNodes(orig, new Set([id])));
		expect(d.units).toEqual([
			{
				kind: "ascendancy",
				op: "add",
				nodeId: id,
				name: (leaf as NodeFact).name,
			},
		]);
	});
});
