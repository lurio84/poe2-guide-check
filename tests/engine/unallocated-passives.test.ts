import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-35 (spec/R-35.md): saved passives Path of Building leaves unallocated on load are warned per side.
// Fixture facts at PoB2 868135a (probe 2026-12-13, same check at 601768b finds none on F1-F3): F1 guide
// 20397; F1 user 20397, 51446; F3 user 10 notables. The F1 and F3 cases exist for that 0.5 truncation
// and stay on those fixtures. Probe 2026-12-21 at the current pin: F4-F7 load with nothing unallocated
// (both sides); F4 user plus notables 55 (Fast Acting Toxins) and 94 (Efficient Killing), which no
// allocated F4 user node neighbours on the 1_0 tree, flags exactly those two.
const okVersion: VersionCheck = {
	tree: { guide: "0_5", user: "0_5", same: true },
	target: { guide: "0_5", user: "0_5", same: true },
	ok: true,
	warnings: [],
};
const okVersion10: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};
type Node = { id: number; name: string };
type WithUnallocated = {
	unallocatedPassives?: { guide: Node[]; user: Node[] };
};

const F1_GUIDE =
	"Guide build: Path of Building did not allocate 1 of this build's passives: Authority. Its numbers are measured without it.";
const F1_USER =
	"Your build: Path of Building did not allocate 2 of this build's passives: Authority, Leather Bound Gauntlets. Its numbers are measured without them.";

const decode = (s: string) =>
	s
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;|&apos;/g, "'")
		.replace(/&amp;/g, "&");
const visible = (h: string) =>
	decode(
		h
			.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ")
			.replace(/<[^>]+>/g, " "),
	).replace(/\s+/g, " ");

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-35 unallocated passives", () => {
	test("[R-35] F1: both sides flagged by id and name in JSON, Markdown, HTML and the MCP summary", async () => {
		const r = await fixtureReport("F1", "pinnacle-boss");
		expect((r as unknown as WithUnallocated).unallocatedPassives).toEqual({
			guide: [{ id: 20397, name: "Authority" }],
			user: [
				{ id: 20397, name: "Authority" },
				{ id: 51446, name: "Leather Bound Gauntlets" },
			],
		});
		const full = buildFullReport(r, okVersion);
		const md = renderMarkdown(full);
		const head = md.split("\n").slice(0, md.split("\n").indexOf("## Summary"));
		expect(head).toContain(`> ⚠ ${F1_GUIDE}`);
		expect(head).toContain(`> ⚠ ${F1_USER}`);
		const text = visible(renderHtml(full, NO_ART));
		expect(text).toContain(F1_GUIDE);
		expect(text).toContain(F1_USER);
		const s = JSON.parse(summarize(full.compare, "r.json")) as {
			unallocatedWarnings?: string[];
		} & WithUnallocated;
		expect(s.unallocatedWarnings).toEqual([F1_GUIDE, F1_USER]);
		expect(s.unallocatedPassives).toEqual(
			(r as unknown as WithUnallocated).unallocatedPassives,
		);
	}, 600_000);

	test("[R-35] F3: the user's 10 notables and the guide's 8 are listed", async () => {
		const r = (await fixtureReport(
			"F3",
			"pinnacle-boss",
		)) as unknown as WithUnallocated;
		expect(r.unallocatedPassives?.user.map((n) => n.id)).toEqual([
			9896, 17254, 25971, 28267, 31925, 38535, 42760, 45632, 49984, 56453,
		]);
		expect(r.unallocatedPassives?.guide.map((n) => n.id)).toEqual([
			17254, 25971, 28267, 31925, 38535, 42760, 49984, 56453,
		]);
		expect(r.unallocatedPassives?.user.map((n) => n.name)).toContain(
			"Heartstopping Presence",
		);
		const md = renderMarkdown(buildFullReport(r as never, okVersion));
		expect(md).toContain(
			"Your build: Path of Building did not allocate 10 of this build's passives: Heartstopping Presence, Spell Haste,",
		);
	}, 600_000);

	test("[R-35] F6: nothing unallocated, no field, no warning", async () => {
		const r = await fixtureReport("F6", "pinnacle-boss");
		expect(
			(r as unknown as WithUnallocated).unallocatedPassives,
		).toBeUndefined();
		const full = buildFullReport(r, okVersion10);
		expect(renderMarkdown(full)).not.toContain("did not allocate");
		const s = JSON.parse(summarize(full.compare, "r.json")) as Record<
			string,
			unknown
		>;
		expect(s.unallocatedWarnings).toBeUndefined();
		expect(s.unallocatedPassives).toBeUndefined();
	}, 600_000);

	test("[R-35] the check follows the selected Spec, and a rebuilt .build guide is not flagged twice", async () => {
		const host = new EngineHost();
		try {
			const f4User = decodeShareCode(
				readFileSync("tests/fixtures/F4/user.txt", "utf8"),
			);
			// The F4 user saved with two unreachable notables, 55 and 94 (in memory only).
			const saved = /<Spec\b[\s\S]*?<\/Spec>/.exec(f4User)?.[0] ?? "";
			const savedNodes = /\bnodes="([^"]*)"/.exec(saved)?.[1] ?? "";
			expect(savedNodes.split(",")).not.toContain("55");
			expect(savedNodes.split(",")).not.toContain("94");
			const spec = saved.replace(
				`nodes="${savedNodes}"`,
				`nodes="${savedNodes},55,94"`,
			);
			expect(spec).not.toBe(saved);
			const user = f4User.replace(saved, spec);
			// Two Specs: 1 = that build without 94, 2 = that build as saved.
			const nodes = /\bnodes="([^"]*)"/.exec(spec)?.[1] ?? "";
			const trimmed = spec.replace(
				`nodes="${nodes}"`,
				`nodes="${nodes
					.split(",")
					.filter((n) => n !== "94")
					.join(",")}"`,
			);
			const two = user.replace(spec, `${trimmed}\n${spec}`);
			expect(two).not.toBe(user);
			type Facts = { loadCheck: { unallocatedPassives: Node[] } };
			const idsAt = async (specId: string) => {
				await host.call("load", { xml: two, sets: { specId } });
				return (
					await host.call<Facts>("facts", {})
				).loadCheck.unallocatedPassives.map((n) => n.id);
			};
			expect(await idsAt("1")).toEqual([55]);
			expect(await idsAt("2")).toEqual([55, 94]);
			// R-32 lists the nodes a .build cannot allocate itself and leaves them out of the rebuilt XML,
			// so loading that XML flags nothing. Export the 1.0 F4 guide and add two unreachable 1_0
			// passives so fromBuildFile drops them into `unallocated` on the default 1_0 tree.
			const g = await host.call<{ buildId: number }>("load", {
				xml: decodeShareCode(
					readFileSync("tests/fixtures/F4/guide.txt", "utf8"),
				),
			});
			const out = await host.call<{ json: string }>("exportBuildFile", {
				buildId: g.buildId,
			});
			const raw = JSON.parse(out.json) as {
				passives: { id: string; weapon_set?: number }[];
			};
			raw.passives.push({ id: "projectiles18" }, { id: "cold_penetration10" });
			const rebuilt = await host.call<{
				xml: string;
				unallocated: { id: number; stringId: string }[];
			}>("fromBuildFile", {
				build: parseBuildFile(JSON.stringify(raw)),
			});
			expect(rebuilt.unallocated.map((n) => n.stringId).sort()).toEqual([
				"cold_penetration10",
				"projectiles18",
			]);
			await host.call("load", { xml: rebuilt.xml });
			expect(
				(await host.call<Facts>("facts", {})).loadCheck.unallocatedPassives,
			).toEqual([]);
		} finally {
			await host.shutdown();
		}
	}, 600_000);
});
