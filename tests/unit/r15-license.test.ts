import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, test } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");

describe("R-15 licensing and vendoring hygiene", () => {
	test("[R-15] LICENSE is MIT and package.json declares MIT", () => {
		const license = readFileSync(join(ROOT, "LICENSE"), "utf8");
		expect(license).toMatch(/^MIT License\b/);
		expect(license).toContain("Permission is hereby granted, free of charge");
		expect(license).toContain(
			'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND',
		);

		const pkg = JSON.parse(
			readFileSync(join(ROOT, "package.json"), "utf8"),
		) as { license?: string };
		expect(pkg.license).toBe("MIT");
	});

	test("[R-15] every file in lua/vendor/ carries PoB2's MIT notice", () => {
		const vendorDir = join(ROOT, "lua/vendor");
		const entries = readdirSync(vendorDir, { withFileTypes: true }).filter(
			(e) => e.isFile(),
		);
		expect(entries.length).toBeGreaterThan(0);

		for (const entry of entries) {
			const content = readFileSync(join(vendorDir, entry.name), "utf8");
			expect(content, `${entry.name}: copyright`).toContain(
				"Copyright (c) 2016 David Gowor",
			);
			expect(content, `${entry.name}: permission`).toContain(
				"Permission is hereby granted, free of charge, to any person obtaining a copy",
			);
			expect(content, `${entry.name}: notice clause`).toContain(
				"The above copyright notice and this permission notice shall be included in all",
			);
			expect(content, `${entry.name}: warranty`).toContain(
				'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND',
			);
		}
	});

	test("[R-15] git tracks nothing under runtime/ or pob2/", () => {
		const tracked = execFileSync("git", ["ls-files", "runtime", "pob2"], {
			cwd: ROOT,
			encoding: "utf8",
		}).trim();
		expect(tracked).toBe("");
	});

	test("[R-15] install script fetches PoB2 at pinned commit 60e8e7c4", () => {
		const pins = JSON.parse(readFileSync(join(ROOT, "pins.json"), "utf8")) as {
			pob2?: { repo?: string; commit?: string };
		};
		expect(pins.pob2?.commit).toBe("60e8e7c4b761f12421c6b883e17cf6fa7a94ab65");
		expect(pins.pob2?.repo).toContain(
			"PathOfBuildingCommunity/PathOfBuilding-PoE2",
		);

		const initScript = readFileSync(join(ROOT, "init.ps1"), "utf8");
		expect(initScript).toContain("pins.json");
		expect(initScript).toContain("git clone");
		expect(initScript).toContain("fetch");
		expect(initScript).toContain("checkout");
		expect(initScript).toMatch(
			/Sync-Repo\s+\$pins\.pob2\.repo\s+\$pins\.pob2\.commit\s+"\$rt\\pob2"/,
		);
	});

	test("[R-15] CI workflow fails on tracked runtime/ or pob2/ paths", () => {
		const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8");
		expect(ci).toContain('test -z "$(git ls-files runtime pob2)"');
	});
});
