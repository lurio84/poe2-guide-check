import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineError, EngineHost } from "../../src/engine/host.ts";
import { multisetXml } from "./_multiset.ts";

// R-04b: build ids assigned by Node, set selection on load, error codes with stderr tail,
// and transparent restart + re-load after a crash. Contract: contracts/R-04b.md. The set-selection cases use
// the synthetic multi-set guide built from F4 (tests/engine/_multiset.ts; was the 0.5 multiset-gemling).
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const KEYS = ["Life", "TotalEHP", "Str", "Dex", "Int"];
type Calc = { output: Record<string, number> };
type Loaded = {
	buildId: number;
	active: {
		specId: string;
		skillSetId: string;
		itemSetId: string;
		configSetId: string;
	};
};

const codeOf = async (p: Promise<unknown>) => {
	try {
		await p;
	} catch (e) {
		return e instanceof EngineError ? e.code : `not EngineError: ${e}`;
	}
	return "resolved";
};

describe("JSON-RPC bridge (R-04b)", () => {
	let host: EngineHost;
	const guide = xmlOf("F4/guide.txt");
	const user = xmlOf("F4/user.txt");
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-04b] load returns increasing build ids and calc takes a buildId", async () => {
		const a = await host.call<Loaded>("load", { xml: guide });
		const b = await host.call<Loaded>("load", { xml: user });
		expect(Number.isInteger(a.buildId) && a.buildId > 0).toBe(true);
		expect(b.buildId).toBeGreaterThan(a.buildId);
		const r = await host.call<Calc>("calc", { buildId: b.buildId, keys: KEYS });
		expect(r.output.TotalEHP).toBeGreaterThan(0);
	});

	test("[R-04b] switching between open builds gives each build's own numbers", async () => {
		const a = await host.call<Loaded>("load", { xml: guide });
		const aAlone = await host.call<Calc>("calc", {
			buildId: a.buildId,
			keys: KEYS,
		});
		const b = await host.call<Loaded>("load", { xml: user });
		const bAlone = await host.call<Calc>("calc", {
			buildId: b.buildId,
			keys: KEYS,
		});
		expect(bAlone.output).not.toEqual(aAlone.output);
		// a is no longer in the process: Node must re-load it first.
		const aAgain = await host.call<Calc>("calc", {
			buildId: a.buildId,
			keys: KEYS,
		});
		const bAgain = await host.call<Calc>("calc", {
			buildId: b.buildId,
			keys: KEYS,
		});
		expect(aAgain.output).toEqual(aAlone.output);
		expect(bAgain.output).toEqual(bAlone.output);
	});

	test("[R-04b] load applies sets and reports the active ids PoB2 ended with", async () => {
		const xml = multisetXml;
		const def = await host.call<Loaded>("load", { xml });
		const defCalc = await host.call<Calc>("calc", {
			buildId: def.buildId,
			keys: KEYS,
		});
		const sets = {
			specId: "1",
			skillSetId: "1",
			itemSetId: "1",
			configSetId: "1",
		};
		const act1 = await host.call<Loaded>("load", { xml, sets });
		expect(act1.active).toEqual(sets);
		expect(def.active).not.toEqual(sets);
		const act1Calc = await host.call<Calc>("calc", {
			buildId: act1.buildId,
			keys: KEYS,
		});
		// Act 1 tree and gear vs the active late-act sets: the numbers must move.
		expect(act1Calc.output.TotalEHP).not.toBe(defCalc.output.TotalEHP);
	});

	test("[R-04b] an unknown set id fails the load with -32000 and opens no build", async () => {
		const xml = multisetXml;
		const p = host.call("load", { xml, sets: { itemSetId: "99" } });
		await expect(p).rejects.toThrow(/no item set with id 99/i);
		expect(
			await codeOf(host.call("load", { xml, sets: { specId: "99" } })),
		).toBe(-32000);
	});

	test("[R-04b] a numeric set id resolves like its string form; a missing one names the id and the available ids", async () => {
		const xml = multisetXml;
		const asStr = await host.call<Loaded>("load", {
			xml,
			sets: { specId: "1", skillSetId: "1", itemSetId: "1", configSetId: "1" },
		});
		const asNum = await host.call<Loaded>("load", {
			xml,
			sets: { specId: 1, skillSetId: 1, itemSetId: 1, configSetId: 1 },
		});
		expect(asNum.active).toEqual(asStr.active);
		// An id other than 1 too, so a parser that only maps 1 cannot pass.
		const twoStr = await host.call<Loaded>("load", {
			xml,
			sets: { specId: "2", skillSetId: "2", itemSetId: "2", configSetId: "2" },
		});
		const twoNum = await host.call<Loaded>("load", {
			xml,
			sets: { specId: 2, skillSetId: 2, itemSetId: 2, configSetId: 2 },
		});
		expect(twoStr.active).toEqual({
			specId: "2",
			skillSetId: "2",
			itemSetId: "2",
			configSetId: "2",
		});
		expect(twoNum.active).toEqual(twoStr.active);
		expect(twoNum.active).not.toEqual(asNum.active);
		const err = await host.call("load", { xml, sets: { itemSetId: 99 } }).then(
			() => null,
			(e: unknown) => e,
		);
		expect(err).toBeInstanceOf(EngineError);
		expect((err as EngineError).message).toMatch(/no item set with id 99/);
		expect((err as EngineError).message).toMatch(
			/\(available: 1, 2, 3, 4, 5\)/,
		);
	});

	test("[R-04b] an unknown buildId is refused without reaching the engine", async () => {
		const p = host.call("calc", { buildId: 987654 });
		await expect(p).rejects.toThrow(/unknown buildId 987654/);
	});

	test("[R-04b] -32601 and -32000 carry their codes; -32000 adds traceback and stderr tail", async () => {
		expect(await codeOf(host.call("nope"))).toBe(-32601);
		const b = await host.call<Loaded>("load", { xml: user });
		const bad = host.call("mutate", {
			buildId: b.buildId,
			kind: "gem",
			group: 999,
			gem: 1,
		});
		const err = await bad.then(
			() => null,
			(e: unknown) => e,
		);
		expect(err).toBeInstanceOf(EngineError);
		expect((err as EngineError).code).toBe(-32000);
		expect((err as EngineError).message).toMatch(/no socket group 999/);
		expect((err as EngineError).message).toMatch(/stack traceback/);
		expect((err as EngineError).message).toMatch(/--- stderr tail ---/);
	});

	test("[R-04b] after a crash, pending calls fail with -32001 and the next call restarts and re-loads", async () => {
		const b = await host.call<Loaded>("load", { xml: user });
		const before = await host.call<Calc>("calc", {
			buildId: b.buildId,
			keys: KEYS,
		});
		const tok = await host.call<{ token: number }>("mutate", {
			buildId: b.buildId,
			kind: "config",
			key: "probeCrash",
			value: true,
		});
		const oldPid = host.pid;
		const pending = host.call("calc", { buildId: b.buildId, keys: KEYS });
		process.kill(oldPid);
		expect(await codeOf(pending)).toBe(-32001);
		const after = await host.call<Calc>("calc", {
			buildId: b.buildId,
			keys: KEYS,
		});
		expect(host.pid).not.toBe(oldPid);
		expect(after.output).toEqual(before.output);
		// Tokens from the dead process are gone.
		await expect(host.call("restore", { token: tok.token })).rejects.toThrow(
			/unknown token/,
		);
	});
	test("[R-04b] concurrent calls on different builds each get their own numbers", async () => {
		const a = await host.call<Loaded>("load", { xml: guide });
		const aAlone = await host.call<Calc>("calc", {
			buildId: a.buildId,
			keys: KEYS,
		});
		const b = await host.call<Loaded>("load", { xml: user });
		const bAlone = await host.call<Calc>("calc", {
			buildId: b.buildId,
			keys: KEYS,
		});
		const calcOf = (id: number) =>
			host.call<Calc>("calc", { buildId: id, keys: KEYS });
		const rs = await Promise.all([
			calcOf(a.buildId),
			calcOf(b.buildId),
			calcOf(a.buildId),
			calcOf(b.buildId),
		]);
		expect(rs.map((r) => r.output)).toEqual([
			aAlone.output,
			bAlone.output,
			aAlone.output,
			bAlone.output,
		]);
		// A load in flight while another build's call arrives: the new build must still be the one it says.
		const [c, aAgain] = await Promise.all([
			host.call<Loaded>("load", { xml: user }),
			calcOf(a.buildId),
		]);
		expect(aAgain.output).toEqual(aAlone.output);
		expect((await calcOf(c.buildId)).output).toEqual(bAlone.output);
	});
});

test("[R-04b] after shutdown, calls fail with -32001 and do not respawn", async () => {
	const h = new EngineHost();
	await h.call("ping");
	expect(await h.shutdown()).toBe(0);
	expect(await codeOf(h.call("ping"))).toBe(-32001);
});
