// licenses.txt of the browser app (spec/R-38.md): the licence texts of everything the app ships.
// The texts of what the engine is compiled from are kept in the repo (browser/licenses/ and the vendor
// folders); Path of Building 2's comes from the pinned runtime, npm packages' from node_modules.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const HEADER = `Guide Check, browser edition: licences

This app is free, open source and non-commercial: https://github.com/lurio84/poe2-guide-check
It includes the software and the game art listed here, each under its own terms.`;

type Metafile = { inputs: Record<string, unknown> };

/** The npm packages in an esbuild metafile's bundle, as folders under node_modules. */
export function bundledPackages(metafile: Metafile): string[] {
	const dirs = new Set<string>();
	for (const input of Object.keys(metafile.inputs)) {
		const m = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(
			input.replaceAll("\\", "/"),
		);
		if (m?.[1]) dirs.add(m[1]);
	}
	return [...dirs].sort();
}

/** One package's name, version and licence text; throws when it has none. */
export function packageLicense(dir: string): { title: string; text: string } {
	const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
	const file = readdirSync(dir).find((f) => /^licen[cs]e(\.|$)/i.test(f));
	if (!file)
		throw new Error(
			`${pkg.name} is bundled in the app but ships no licence file: add its text to browser/licenses/`,
		);
	return {
		title: `${pkg.name} ${pkg.version} (${pkg.license ?? "see below"})`,
		text: readFileSync(join(dir, file), "utf8"),
	};
}

export function licensesText({
	repoRoot,
	runtimeDir,
	metafile,
}: {
	repoRoot: string;
	runtimeDir: string;
	metafile: Metafile;
}): string {
	const read = (...path: string[]) => {
		const file = join(...path);
		if (!existsSync(file)) throw new Error(`licence text not found: ${file}`);
		return readFileSync(file, "utf8");
	};
	const browser = join(repoRoot, "browser");
	const pins = JSON.parse(read(repoRoot, "pins.json"));
	const art = JSON.parse(read(repoRoot, "assets", "art", "manifest.json"));
	const sections = [
		{ title: "Guide Check (MIT)", text: read(repoRoot, "LICENSE") },
		{
			title: `Path of Building 2, Path of Building Community, commit ${pins.pob2.commit} (MIT and others)`,
			text: `The calculation engine's code and data: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2\nIts own licence file, below, also covers the libraries it comes with (base64.lua, dkjson, sha1, sha2, xml.lua and more). All of them are shipped as source, unchanged, in pob2-data.pack.gz.\n\n${read(runtimeDir, "pob2", "LICENSE.md")}`,
		},
		{ title: "Lua 5.2 (MIT)", text: read(browser, "vendor", "lua", "LICENSE") },
		{
			title: "luautf8 (MIT)",
			text: read(browser, "vendor", "luautf8", "LICENSE"),
		},
		...[
			["zlib", "zlib"],
			["Emscripten (MIT and University of Illinois/NCSA)", "emscripten"],
			["musl libc (MIT)", "musl"],
			["mimalloc (MIT)", "mimalloc"],
			["compiler-rt (Apache 2.0 with LLVM exceptions)", "compiler-rt"],
		].map(([title, file]) => ({
			title,
			text: read(browser, "licenses", `${file}.txt`),
		})),
		...bundledPackages(metafile).map(packageLicense),
		{
			title: "Game art",
			text: `${art.note}\nThe pictures in art/ and the game's names and texts belong to Grinding Gear Games. They are not covered by the licences above. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.`,
		},
	];
	const rule = "=".repeat(78);
	return `${[
		`${HEADER}\n\n${sections.map((s, i) => `${i + 1}. ${s.title}`).join("\n")}`,
		...sections.map(
			(s, i) =>
				`${rule}\n${i + 1}. ${s.title}\n${rule}\n\n${s.text.replaceAll("\r\n", "\n").trim()}`,
		),
	].join("\n\n\n")}\n`;
}
