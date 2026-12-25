import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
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
// The 0.5 truncation cases (F1 guide 20397, F1 user 20397 and 51446, F3's notables at PoB2 868135a) were
// removed with the 0.5 fixtures on 2026-12-21. Probe 2026-12-21 at the current pin: F4-F7 load with
// nothing unallocated (both sides); F4 user plus notables 55 (Fast Acting Toxins) and 94 (Efficient
// Killing), which no allocated F4 user node neighbours on the 1_0 tree, flags exactly those two, and the
// F4 guide plus 55 flags 55 alone.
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

const GUIDE_LINE =
	"Guide build: Path of Building did not allocate 1 of this build's passives: Fast Acting Toxins. Its numbers are measured without it.";
const USER_LINE =
	"Your build: Path of Building did not allocate 2 of this build's passives: Fast Acting Toxins, Efficient Killing. Its numbers are measured without them.";
const f4 = (side: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8"));
/** The build's first Spec with `ids` appended to its saved nodes; asserts none was saved and the edit matched. */
function withNodes(xml: string, ids: string[]): string {
	const spec = /<Spec\b[\s\S]*?<\/Spec>/.exec(xml)?.[0] ?? "";
	const nodes = /\bnodes="([^"]*)"/.exec(spec)?.[1] ?? "";
	for (const id of ids) expect(nodes.split(",")).not.toContain(id);
	const edited = spec.replace(
		`nodes="${nodes}"`,
		`nodes="${[nodes, ...ids].join(",")}"`,
	);
	expect(edited).not.toBe(spec);
	const out = xml.replace(spec, edited);
	expect(out).not.toBe(xml);
	return out;
}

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
	test("[R-35] F4 with unreachable notables: both sides flagged by id and name in JSON, Markdown, HTML and the MCP summary", async () => {
		const host = new EngineHost();
		let r: Awaited<ReturnType<typeof compareReport>>;
		try {
			r = await compareReport(
				host,
				withNodes(f4("guide"), ["55"]),
				withNodes(f4("user"), ["55", "94"]),
				{ preset: "pinnacle-boss" },
			);
		} finally {
			await host.shutdown();
		}
		expect((r as unknown as WithUnallocated).unallocatedPassives).toEqual({
			guide: [{ id: 55, name: "Fast Acting Toxins" }],
			user: [
				{ id: 55, name: "Fast Acting Toxins" },
				{ id: 94, name: "Efficient Killing" },
			],
		});
		const full = buildFullReport(r, okVersion10);
		const md = renderMarkdown(full);
		const head = md.split("\n").slice(0, md.split("\n").indexOf("## Summary"));
		expect(head).toContain(`> ⚠ ${GUIDE_LINE}`);
		expect(head).toContain(`> ⚠ ${USER_LINE}`);
		const text = visible(renderHtml(full, NO_ART));
		expect(text).toContain(GUIDE_LINE);
		expect(text).toContain(USER_LINE);
		const s = JSON.parse(summarize(full.compare, "r.json")) as {
			unallocatedWarnings?: string[];
		} & WithUnallocated;
		expect(s.unallocatedWarnings).toEqual([GUIDE_LINE, USER_LINE]);
		expect(s.unallocatedPassives).toEqual(
			(r as unknown as WithUnallocated).unallocatedPassives,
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

	test("[R-35] a saved passive that the tree does not know is flagged by its id; a subgraph id is not", async () => {
		// 18849 (Shaper of Winter) was in the 1_0 tree until PoB2 #3066 (v0.28.0) removed it.
		const host = new EngineHost();
		try {
			await host.call("load", {
				xml: withNodes(f4("user"), ["18849", "65600"]),
			});
			const facts = await host.call<{
				loadCheck: { unallocatedPassives: Node[] };
			}>("facts", {});
			expect(facts.loadCheck.unallocatedPassives).toEqual([
				{ id: 18849, name: "passive 18849 (not in its passive tree)" },
			]);
		} finally {
			await host.shutdown();
		}
	}, 600_000);

	test("[R-35] control: F4 to F7 save no passive the tree does not know", async () => {
		const host = new EngineHost();
		try {
			for (const f of ["F4", "F5", "F6", "F7"])
				for (const side of ["guide", "user"]) {
					await host.call("load", {
						xml: decodeShareCode(
							readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"),
						),
					});
					const facts = await host.call<{
						loadCheck: { unallocatedPassives: Node[] };
					}>("facts", {});
					expect(facts.loadCheck.unallocatedPassives, `${f} ${side}`).toEqual(
						[],
					);
				}
		} finally {
			await host.shutdown();
		}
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
