import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { ParseError, parseBuild } from "../../src/parse.ts";
import { versionCheck } from "../../src/version.ts";

const loadFixture = (rel: string) =>
	parseBuild(decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8")));

const makeXml = ({
	targetVersion = "0_1",
	activeSpec = "1",
	specs = [{ title: "Main", treeVersion: "0_5" }],
}: {
	targetVersion?: string;
	activeSpec?: string;
	specs?: { title: string; treeVersion: string }[];
} = {}) => `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" ascendClassName="Lich" targetVersion="${targetVersion}" mainSocketGroup="1"/>
<Tree activeSpec="${activeSpec}">${specs.map((s) => `<Spec title="${s.title}" treeVersion="${s.treeVersion}" nodes="1"/>`).join("")}</Tree>
<Skills activeSkillSet="1"><SkillSet id="1" title="Main"></SkillSet></Skills>
<Items activeItemSet="1"><ItemSet id="1" title="Main"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`;

describe("versionCheck", () => {
	// F4 replaced the 0.5 pair F1 on 2026-12-21 (values probed).
	test("[R-03] detects passive tree version mismatch between tree04-shaman and F4/user", () => {
		const guide = loadFixture("unit/tree04-shaman.txt");
		const user = loadFixture("F4/user.txt");
		const res = versionCheck(guide, user);
		expect(res).toEqual({
			tree: { guide: "0_4", user: "1_0", same: false },
			target: { guide: "0_1", user: "0_1", same: true },
			ok: false,
			warnings: ["Passive tree version differs: guide 0_4, yours 1_0"],
		});
	});

	test("[R-03] returns ok true with no warnings when F4/guide and F4/user versions match", () => {
		const guide = loadFixture("F4/guide.txt");
		const user = loadFixture("F4/user.txt");
		const res = versionCheck(guide, user);
		expect(res).toEqual({
			tree: { guide: "1_0", user: "1_0", same: true },
			target: { guide: "0_1", user: "0_1", same: true },
			ok: true,
			warnings: [],
		});
	});

	test("[R-03] compares non-active spec selected via sel", () => {
		const guide = parseBuild(
			makeXml({
				activeSpec: "2",
				specs: [
					{ title: "Early", treeVersion: "0_4" },
					{ title: "Endgame", treeVersion: "0_5" },
				],
			}),
		);
		const user = parseBuild(
			makeXml({
				activeSpec: "1",
				specs: [
					{ title: "Current", treeVersion: "0_5" },
					{ title: "Old", treeVersion: "0_4" },
				],
			}),
		);

		expect(versionCheck(guide, user, { guide: { specId: "1" } })).toEqual({
			tree: { guide: "0_4", user: "0_5", same: false },
			target: { guide: "0_1", user: "0_1", same: true },
			ok: false,
			warnings: ["Passive tree version differs: guide 0_4, yours 0_5"],
		});

		expect(
			versionCheck(guide, user, {
				guide: { specId: "1" },
				user: { specId: "2" },
			}),
		).toEqual({
			tree: { guide: "0_4", user: "0_4", same: true },
			target: { guide: "0_1", user: "0_1", same: true },
			ok: true,
			warnings: [],
		});
	});

	test("[R-03] renders empty targetVersion as unknown in warning", () => {
		const guideEmpty = parseBuild(makeXml({ targetVersion: "" }));
		const userTarget = parseBuild(makeXml({ targetVersion: "0_2" }));
		expect(versionCheck(guideEmpty, userTarget)).toEqual({
			tree: { guide: "0_5", user: "0_5", same: true },
			target: { guide: "", user: "0_2", same: false },
			ok: false,
			warnings: ["Target game version differs: guide unknown, yours 0_2"],
		});

		const guideTarget = parseBuild(makeXml({ targetVersion: "0_1" }));
		const userEmpty = parseBuild(makeXml({ targetVersion: "" }));
		expect(versionCheck(guideTarget, userEmpty)).toEqual({
			tree: { guide: "0_5", user: "0_5", same: true },
			target: { guide: "0_1", user: "", same: false },
			ok: false,
			warnings: ["Target game version differs: guide 0_1, yours unknown"],
		});
	});

	test("[R-03] propagates ParseError for an unknown spec id", () => {
		const guide = parseBuild(makeXml());
		const user = parseBuild(makeXml());
		expect(() =>
			versionCheck(guide, user, { guide: { specId: "99" } }),
		).toThrow(ParseError);
		expect(() => versionCheck(guide, user, { user: { specId: "99" } })).toThrow(
			ParseError,
		);
	});
});
