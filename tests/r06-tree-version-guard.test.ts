import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../src/compare/report.ts";
import { decodeShareCode } from "../src/decode.ts";
import { EngineHost } from "../src/engine/host.ts";
import { parseBuild } from "../src/parse.ts";
import {
	assertSupportedRawXmlTreeVersions,
	assertSupportedTreeVersions,
	DROPPED_TREE_NOTICE,
	filterInstalledTreeVersions,
	loadSupportedTreeVersions,
	parseSupportedTreeVersions,
	UnsupportedTreeVersionError,
} from "../src/version.ts";

// R-34 item 7 (2026-12-21): Early Access 0.x trees are dropped, so only 1_0 is supported at the pin.
// These tests run on F4 (1_0 on both sides) and on fictitious newer 1.x versions, never on F1-F3.

const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

const withTreeVersion = (xml: string, version: string) =>
	xml.replace(/treeVersion="[^"]*"/g, `treeVersion="${version}"`);

describe("treeVersion guard unit tests", () => {
	test("[R-03] parseSupportedTreeVersions parses treeVersionList from GameVersions.lua source", () => {
		const sample = `
-- Skill tree versions
treeVersionList = { "0_1", "0_2", "0_3", "0_4", "0_5" }
latestTreeVersion = treeVersionList[#treeVersionList]
`;
		expect(parseSupportedTreeVersions(sample)).toEqual([
			"0_1",
			"0_2",
			"0_3",
			"0_4",
			"0_5",
		]);
		expect(parseSupportedTreeVersions("-- no list here")).toEqual([]);
	});

	test("[R-03] loadSupportedTreeVersions returns the pinned PoB2 tree versions minus the dropped 0.x ones", () => {
		expect(loadSupportedTreeVersions()).toEqual(["1_0"]);
	});

	test("[R-03] assertSupportedTreeVersions accepts the 1.0 fixture builds as-is", () => {
		const fixtures = [
			"F4/guide.txt",
			"F4/user.txt",
			"unit/manifold-master.txt",
		];
		for (const rel of fixtures) {
			expect(() => assertSupportedTreeVersions(xmlOf(rel))).not.toThrow();
		}
	});

	test("[R-34] assertSupportedTreeVersions refuses an Early Access build (0_4 fixture, F4 moved to 0_5) with the dropped notice", () => {
		for (const [xml, version] of [
			[xmlOf("unit/tree04-shaman.txt"), "0_4"],
			[withTreeVersion(xmlOf("F4/guide.txt"), "0_5"), "0_5"],
		] as const) {
			let caught: unknown;
			try {
				assertSupportedTreeVersions(xml, { label: "Guide build" });
			} catch (err) {
				caught = err;
			}
			expect(caught).toBeInstanceOf(UnsupportedTreeVersionError);
			const err = caught as UnsupportedTreeVersionError;
			expect(err.version).toBe(version);
			expect(err.message).toBe(
				`Guide build uses passive tree ${version}, which is not included in this build (PoB2 fe64d19; supported: 1_0). ${DROPPED_TREE_NOTICE}`,
			);
		}
	});

	test("[R-03] assertSupportedTreeVersions refuses unknown treeVersion on any spec with clear message", () => {
		const badXml = withTreeVersion(xmlOf("F4/guide.txt"), "1_1");
		let caught: unknown;
		try {
			assertSupportedTreeVersions(badXml);
		} catch (err) {
			caught = err;
		}
		expect(caught).toBeInstanceOf(UnsupportedTreeVersionError);
		const err = caught as UnsupportedTreeVersionError;
		expect(err.version).toBe("1_1");
		expect(err.supported).toEqual(["1_0"]);
		expect(err.message).toContain("1_1");
		expect(err.message).toContain("fe64d19");
		expect(err.message).toContain("supported: 1_0)");

		// Also catches an unknown version on a non-active spec.
		const multiSpecInfo = parseBuild(`<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" ascendClassName="Lich" targetVersion="0_1" mainSocketGroup="1"/>
<Tree activeSpec="1"><Spec title="Main" treeVersion="1_0" nodes="1"/><Spec title="Future" treeVersion="1_1" nodes="1"/></Tree>
<Skills activeSkillSet="1"><SkillSet id="1" title="Main"/></Skills>
<Items activeItemSet="1"><ItemSet id="1" title="Main"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`);
		expect(() => assertSupportedTreeVersions(multiSpecInfo)).toThrow(/1_1/);
	});

	test("[R-34] a dropped 0.x tree on a non-active spec refuses the whole build (every spec is checked, as for held versions)", () => {
		const info = parseBuild(`<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" ascendClassName="Lich" targetVersion="1_0" mainSocketGroup="1"/>
<Tree activeSpec="1"><Spec title="Main" treeVersion="1_0" nodes="1"/><Spec title="Leveling" treeVersion="0_5" nodes="1"/></Tree>
<Skills activeSkillSet="1"><SkillSet id="1" title="Main"/></Skills>
<Items activeItemSet="1"><ItemSet id="1" title="Main"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`);
		expect(() => assertSupportedTreeVersions(info)).toThrow(
			UnsupportedTreeVersionError,
		);
		expect(() => assertSupportedTreeVersions(info)).toThrow(/0_5/);
	});

	test("[R-03] missing treeVersion attribute on <Spec> is treated as supported in parsed and regex paths", () => {
		const fullXmlMissingTreeVersion = `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" ascendClassName="Lich" targetVersion="0_1" mainSocketGroup="1"/>
<Tree activeSpec="1"><Spec title="Default" nodes="1"/></Tree>
<Skills activeSkillSet="1"><SkillSet id="1" title="Main"/></Skills>
<Items activeItemSet="1"><ItemSet id="1" title="Main"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`;
		expect(() =>
			assertSupportedTreeVersions(fullXmlMissingTreeVersion),
		).not.toThrow();
		expect(() =>
			assertSupportedTreeVersions(parseBuild(fullXmlMissingTreeVersion)),
		).not.toThrow();

		const partialXmlMissingTreeVersion = `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" targetVersion="0_1"/>
<Tree activeSpec="1"><Spec title="Default" nodes="1"/></Tree>
</PathOfBuilding2>`;
		expect(() =>
			assertSupportedRawXmlTreeVersions(partialXmlMissingTreeVersion),
		).not.toThrow();
	});

	test("[R-03] assertSupportedRawXmlTreeVersions refuses unsupported treeVersion on ParseError XML and allows supported/absent", () => {
		const partialUnsupported = `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" targetVersion="0_1"/>
<Tree activeSpec="1"><Spec title="Main" nodes="1"/><Spec title="Future" treeVersion="0_6" nodes="1"/></Tree>
</PathOfBuilding2>`;
		expect(() => assertSupportedRawXmlTreeVersions(partialUnsupported)).toThrow(
			UnsupportedTreeVersionError,
		);
		expect(() => assertSupportedRawXmlTreeVersions(partialUnsupported)).toThrow(
			/0_6/,
		);

		const partialSupported = `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" targetVersion="0_1"/>
<Tree activeSpec="1"><Spec title="Main" treeVersion="1_0" nodes="1"/></Tree>
</PathOfBuilding2>`;
		expect(() =>
			assertSupportedRawXmlTreeVersions(partialSupported),
		).not.toThrow();

		// R-34 item 7: the raw-XML fallback refuses a dropped 0.x tree too.
		expect(() =>
			assertSupportedRawXmlTreeVersions(
				partialSupported.replace('treeVersion="1_0"', 'treeVersion="0_5"'),
			),
		).toThrow(DROPPED_TREE_NOTICE);
	});

	test("[R-03] filterInstalledTreeVersions restricts treeVersionList to existing TreeData subdirs", () => {
		const fakeRoot = mkdtempSync(join(tmpdir(), "poe2gc-tree-filter-"));
		try {
			const fakeSrc = join(fakeRoot, "src");
			const fakeTreeData = join(fakeSrc, "TreeData");
			// Fictitious 1.x versions: the real 0.x ones are dropped (R-34 item 7) whatever is installed.
			mkdirSync(join(fakeTreeData, "0_5"), { recursive: true });
			mkdirSync(join(fakeTreeData, "1_3"), { recursive: true });
			mkdirSync(join(fakeTreeData, "1_4"), { recursive: true });
			mkdirSync(join(fakeTreeData, "legion"), { recursive: true });
			// A regular file named after a version must not count as an installed directory.
			writeFileSync(join(fakeTreeData, "1_2"), "not-a-dir", "utf8");
			writeFileSync(
				join(fakeSrc, "GameVersions.lua"),
				'treeVersionList = { "0_5", "1_0", "1_1", "1_2", "1_3", "1_4" }\n',
				"utf8",
			);

			expect(
				filterInstalledTreeVersions(
					["1_0", "1_1", "1_2", "1_3", "1_4"],
					fakeTreeData,
				),
			).toEqual(["1_3", "1_4"]);

			// Missing TreeData dir falls back to keeping the parsed list unchanged.
			expect(
				filterInstalledTreeVersions(
					["1_3", "1_4"],
					join(fakeRoot, "nonexistent"),
				),
			).toEqual(["1_3", "1_4"]);

			// loadSupportedTreeVersions filters by TreeData/<v> when pointed at a staged PoB2 dir,
			// and leaves the installed 0_5 out (dropped).
			const supported = loadSupportedTreeVersions(fakeRoot);
			expect(supported).toEqual(["1_3", "1_4"]);

			const oldXml = withTreeVersion(xmlOf("F4/guide.txt"), "1_2");
			expect(() => assertSupportedTreeVersions(oldXml, { supported })).toThrow(
				UnsupportedTreeVersionError,
			);
			expect(() => assertSupportedTreeVersions(oldXml, { supported })).toThrow(
				/1_2.*1_3\.\.1_4/,
			);
		} finally {
			rmSync(fakeRoot, { recursive: true, force: true });
		}
	});
});

describe("treeVersion guard engine integration", () => {
	let host: EngineHost;
	const f4Guide = xmlOf("F4/guide.txt");
	const f4User = xmlOf("F4/user.txt");

	beforeAll(() => {
		host = new EngineHost();
	});

	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-03] compareReport refuses unknown treeVersion and leaves EngineHost usable for F4 report", async () => {
		const badGuide = withTreeVersion(f4Guide, "1_1");
		const badUser = withTreeVersion(f4User, "1_1");
		const pidBefore = host.pid;

		await expect(compareReport(host, badGuide, f4User)).rejects.toThrow(
			UnsupportedTreeVersionError,
		);
		await expect(compareReport(host, badGuide, f4User)).rejects.toThrow(/1_1/);
		await expect(compareReport(host, f4Guide, badUser)).rejects.toThrow(/1_1/);
		await expect(
			host.call("load", { xml: badGuide, name: "bad" }),
		).rejects.toThrow(/1_1/);

		// Same engine process stayed alive and unpoisoned.
		expect(host.pid).toBe(pidBefore);

		// A normal F4 load and full compareReport still succeed on the same host.
		const loaded = await host.call<{ buildId: number; ok: boolean }>("load", {
			xml: f4Guide,
			name: "f4-guide",
		});
		expect(loaded.ok).toBe(true);

		const report = await compareReport(host, f4Guide, f4User);
		expect(report.dpsStat).toBeTruthy();
		expect(report.mainSkill.guide.gem).toBeTruthy();
	});

	test("[R-34] Early Access fixtures (0_4, and F4 moved to 0_5) are refused by EngineHost before the engine, which stays usable", async () => {
		const pidBefore = host.pid;
		await expect(
			host.call("load", {
				xml: xmlOf("unit/tree04-shaman.txt"),
				name: "tree04",
			}),
		).rejects.toThrow(DROPPED_TREE_NOTICE);
		await expect(
			host.call("load", {
				xml: withTreeVersion(f4Guide, "0_5"),
				name: "tree05",
			}),
		).rejects.toThrow(UnsupportedTreeVersionError);
		expect(host.pid).toBe(pidBefore);
		const loaded10 = await host.call<{ buildId: number; ok: boolean }>("load", {
			xml: f4Guide,
			name: "tree10",
		});
		expect(loaded10.ok).toBe(true);
	});

	test("[R-03] EngineHost refuses ParseError XML with unsupported treeVersion and passes through supported/absent", async () => {
		const pidBefore = host.pid;
		const partialBad = `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" targetVersion="0_1"/>
<Tree activeSpec="1"><Spec title="Future" treeVersion="0_6" nodes="1"/></Tree>
</PathOfBuilding2>`;

		await expect(
			host.call("load", { xml: partialBad, name: "partial-bad" }),
		).rejects.toThrow(UnsupportedTreeVersionError);
		await expect(
			host.call("load", { xml: partialBad, name: "partial-bad" }),
		).rejects.toThrow(/0_6/);
		expect(host.pid).toBe(pidBefore);

		// Partial XML with a supported treeVersion passes through to the bridge (not refused by guard).
		const partialSupported = `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" targetVersion="0_1"/>
<Tree activeSpec="1"><Spec title="Main" treeVersion="1_0" classId="1" ascendClassId="0" nodes="1"/></Tree>
</PathOfBuilding2>`;
		const loadedPartial = await host.call<{ buildId: number; ok: boolean }>(
			"load",
			{ xml: partialSupported, name: "partial-ok" },
		);
		expect(loadedPartial.ok).toBe(true);

		// Partial XML with no treeVersion attribute also passes through to the bridge.
		const partialDefault = `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" targetVersion="0_1"/>
<Tree activeSpec="1"><Spec title="Default" classId="1" ascendClassId="0" nodes="1"/></Tree>
</PathOfBuilding2>`;
		const loadedDefault = await host.call<{ buildId: number; ok: boolean }>(
			"load",
			{ xml: partialDefault, name: "partial-default" },
		);
		expect(loadedDefault.ok).toBe(true);

		// Full XML with missing treeVersion attribute is accepted and loads cleanly.
		// OPEN (2026-12-21, R-34 item 7): fails on F4. PoB2 loads a Spec without treeVersion on
		// `defaultTreeVersion` = treeVersionList[1] = "0_1" (GameVersions.lua:15, TreeTab.lua:508), a
		// dropped Early Access tree, and F4's 1.0 class ids do not exist there. Left red on purpose:
		// the maintainer decides whether a missing treeVersion is refused as 0_1.
		const fullDefault = f4Guide.replace(/\s+treeVersion="[^"]*"/g, "");
		const loadedFullDefault = await host.call<{ buildId: number; ok: boolean }>(
			"load",
			{ xml: fullDefault, name: "full-default" },
		);
		expect(loadedFullDefault.ok).toBe(true);
		expect(host.pid).toBe(pidBefore);
	});
});
