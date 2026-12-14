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
	filterInstalledTreeVersions,
	loadSupportedTreeVersions,
	parseSupportedTreeVersions,
	UnsupportedTreeVersionError,
} from "../src/version.ts";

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

	test("[R-03] loadSupportedTreeVersions returns the pinned PoB2 tree versions", () => {
		expect(loadSupportedTreeVersions()).toEqual([
			"0_1",
			"0_2",
			"0_3",
			"0_4",
			"0_5",
			"1_0",
		]);
	});

	test("[R-03] assertSupportedTreeVersions accepts all fixture builds as-is", () => {
		const fixtures = [
			"F1/guide.txt",
			"F1/user.txt",
			"F2/guide.txt",
			"F2/user.txt",
			"F3/guide.txt",
			"F3/user.txt",
			"unit/multiset-gemling.txt",
			"unit/tree04-shaman.txt",
		];
		for (const rel of fixtures) {
			expect(() => assertSupportedTreeVersions(xmlOf(rel))).not.toThrow();
		}
	});

	test("[R-03] assertSupportedTreeVersions refuses unknown treeVersion on any spec with clear message", () => {
		const badXml = withTreeVersion(xmlOf("F1/guide.txt"), "0_6");
		let caught: unknown;
		try {
			assertSupportedTreeVersions(badXml);
		} catch (err) {
			caught = err;
		}
		expect(caught).toBeInstanceOf(UnsupportedTreeVersionError);
		const err = caught as UnsupportedTreeVersionError;
		expect(err.version).toBe("0_6");
		expect(err.supported).toEqual(["0_1", "0_2", "0_3", "0_4", "0_5", "1_0"]);
		expect(err.message).toContain("0_6");
		expect(err.message).toContain("3d6df1a");
		expect(err.message).toContain("0_1..1_0");

		// Also catches an unknown version on a non-active spec.
		const multiSpecInfo = parseBuild(`<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" ascendClassName="Lich" targetVersion="0_1" mainSocketGroup="1"/>
<Tree activeSpec="1"><Spec title="Main" treeVersion="0_5" nodes="1"/><Spec title="Future" treeVersion="0_6" nodes="1"/></Tree>
<Skills activeSkillSet="1"><SkillSet id="1" title="Main"/></Skills>
<Items activeItemSet="1"><ItemSet id="1" title="Main"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`);
		expect(() => assertSupportedTreeVersions(multiSpecInfo)).toThrow(/0_6/);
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
<Tree activeSpec="1"><Spec title="Main" treeVersion="0_5" nodes="1"/></Tree>
</PathOfBuilding2>`;
		expect(() =>
			assertSupportedRawXmlTreeVersions(partialSupported),
		).not.toThrow();
	});

	test("[R-03] filterInstalledTreeVersions restricts treeVersionList to existing TreeData subdirs", () => {
		const fakeRoot = mkdtempSync(join(tmpdir(), "poe2gc-tree-filter-"));
		try {
			const fakeSrc = join(fakeRoot, "src");
			const fakeTreeData = join(fakeSrc, "TreeData");
			mkdirSync(join(fakeTreeData, "0_4"), { recursive: true });
			mkdirSync(join(fakeTreeData, "0_5"), { recursive: true });
			mkdirSync(join(fakeTreeData, "legion"), { recursive: true });
			// A regular file named after a version must not count as an installed directory.
			writeFileSync(join(fakeTreeData, "0_3"), "not-a-dir", "utf8");
			writeFileSync(
				join(fakeSrc, "GameVersions.lua"),
				'treeVersionList = { "0_1", "0_2", "0_3", "0_4", "0_5" }\n',
				"utf8",
			);

			expect(
				filterInstalledTreeVersions(
					["0_1", "0_2", "0_3", "0_4", "0_5"],
					fakeTreeData,
				),
			).toEqual(["0_4", "0_5"]);

			// Missing TreeData dir falls back to keeping the parsed list unchanged.
			expect(
				filterInstalledTreeVersions(
					["0_4", "0_5"],
					join(fakeRoot, "nonexistent"),
				),
			).toEqual(["0_4", "0_5"]);

			// loadSupportedTreeVersions filters by TreeData/<v> when pointed at a staged PoB2 dir.
			const supported = loadSupportedTreeVersions(fakeRoot);
			expect(supported).toEqual(["0_4", "0_5"]);

			const oldXml = withTreeVersion(xmlOf("F1/guide.txt"), "0_3");
			expect(() => assertSupportedTreeVersions(oldXml, { supported })).toThrow(
				UnsupportedTreeVersionError,
			);
			expect(() => assertSupportedTreeVersions(oldXml, { supported })).toThrow(
				/0_3.*0_4\.\.0_5/,
			);
		} finally {
			rmSync(fakeRoot, { recursive: true, force: true });
		}
	});
});

describe("treeVersion guard engine integration", () => {
	let host: EngineHost;
	const f1Guide = xmlOf("F1/guide.txt");
	const f1User = xmlOf("F1/user.txt");

	beforeAll(() => {
		host = new EngineHost();
	});

	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-03] compareReport refuses unknown treeVersion and leaves EngineHost usable for F1 report", async () => {
		const badGuide = withTreeVersion(f1Guide, "0_6");
		const badUser = withTreeVersion(f1User, "0_6");
		const pidBefore = host.pid;

		await expect(compareReport(host, badGuide, f1User)).rejects.toThrow(
			UnsupportedTreeVersionError,
		);
		await expect(compareReport(host, badGuide, f1User)).rejects.toThrow(/0_6/);
		await expect(compareReport(host, f1Guide, badUser)).rejects.toThrow(/0_6/);
		await expect(
			host.call("load", { xml: badGuide, name: "bad" }),
		).rejects.toThrow(/0_6/);

		// Same engine process stayed alive and unpoisoned.
		expect(host.pid).toBe(pidBefore);

		// A normal F1 load and full compareReport still succeed on the same host.
		const loaded = await host.call<{ buildId: number; ok: boolean }>("load", {
			xml: f1Guide,
			name: "f1-guide",
		});
		expect(loaded.ok).toBe(true);

		const report = await compareReport(host, f1Guide, f1User);
		expect(report.dpsStat).toBeTruthy();
		expect(report.mainSkill.guide.gem).toBeTruthy();
	});

	test("[R-03] known treeVersion fixtures (0_4 and 0_5) are not refused by EngineHost", async () => {
		const loaded04 = await host.call<{ buildId: number; ok: boolean }>("load", {
			xml: xmlOf("unit/tree04-shaman.txt"),
			name: "tree04",
		});
		expect(loaded04.ok).toBe(true);

		const loaded05 = await host.call<{ buildId: number; ok: boolean }>("load", {
			xml: xmlOf("F1/guide.txt"),
			name: "tree05",
		});
		expect(loaded05.ok).toBe(true);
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
<Tree activeSpec="1"><Spec title="Main" treeVersion="0_5" classId="1" ascendClassId="0" nodes="1"/></Tree>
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
		const fullDefault = f1Guide.replace(/\s+treeVersion="[^"]*"/g, "");
		const loadedFullDefault = await host.call<{ buildId: number; ok: boolean }>(
			"load",
			{ xml: fullDefault, name: "full-default" },
		);
		expect(loadedFullDefault.ok).toBe(true);
		expect(host.pid).toBe(pidBefore);
	});
});
