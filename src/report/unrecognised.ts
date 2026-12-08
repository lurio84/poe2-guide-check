/** R-20: the warning for gems and items the pinned Path of Building 2 does not recognise. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { UnrecognisedReport, UnrecognisedSide } from "../compare/types.ts";

let cachedPin: string | undefined;

/**
 * The PoB2 pin from pins.json, read like src/version.ts reads it (same fallback): `../../pins.json`
 * from this source file, `../pins.json` from a bundle in dist/.
 */
export function pob2Pin(): string {
	if (cachedPin !== undefined) return cachedPin;
	for (const rel of ["../../pins.json", "../pins.json"]) {
		try {
			const pins = JSON.parse(
				readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8"),
			) as { pob2?: { commit?: string } };
			if (
				typeof pins.pob2?.commit === "string" &&
				pins.pob2.commit.length > 0
			) {
				cachedPin = pins.pob2.commit;
				return cachedPin;
			}
		} catch {
			// try the next location, then the pinned default
		}
	}
	cachedPin = "601768b";
	return cachedPin;
}

function sideParts(who: string, side: UnrecognisedSide): string[] {
	const parts: string[] = [];
	if (side.gems.length > 0) {
		parts.push(
			`${who} ${side.gems.length === 1 ? "gem" : "gems"} ${side.gems.join(", ")}`,
		);
	}
	if (side.items.length > 0) {
		parts.push(
			`${who} ${side.items.length === 1 ? "item" : "items"} ${side.items.join(", ")}`,
		);
	}
	return parts;
}

/** The R-20 warning line, or undefined when nothing is flagged. */
export function unrecognisedWarning(
	unrecognised: UnrecognisedReport | undefined,
	pin: string = pob2Pin(),
): string | undefined {
	if (!unrecognised) return undefined;
	const parts = [
		...sideParts("guide", unrecognised.guide),
		...sideParts("your", unrecognised.user),
	];
	if (parts.length === 0) return undefined;
	return `Path of Building 2 (pin ${pin}) does not recognise: ${parts.join("; ")}. Numbers involving them are missing or wrong; the build may be from a newer game version.`;
}
