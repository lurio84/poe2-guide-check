import type { EngineHost } from "../../src/engine/host.ts";

// PoB2 868135a cannot resolve some 0.5 gems (Cold Penetration: its gem id now maps to Elemental
// Penetration and no gem entry carries SupportColdPenetrationPlayer), and its exporter then crashes on
// the nil gemData (BuildExportPoE2.lua:155). Tests that export a fixture to a `.build` drop those gem
// elements first: a `.build` from the game never holds a gem PoB cannot resolve, so the round trip
// they check is unchanged. Returns the XML without them, the names dropped, and checks none is left.
export async function withoutUnresolvedGems(
	host: EngineHost,
	xml: string,
): Promise<{ xml: string; dropped: string[] }> {
	type Facts = { loadCheck?: { unrecognisedGems: string[] } };
	await host.call("load", { xml });
	const names = [
		...new Set(
			(await host.call<Facts>("facts", {})).loadCheck?.unrecognisedGems ?? [],
		),
	];
	let out = xml;
	for (const name of names) {
		const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		out = out.replace(
			new RegExp(`<Gem\\b[^>]*\\snameSpec="${esc}"[^>]*/>`, "g"),
			"",
		);
	}
	if (names.length > 0) {
		if (out === xml)
			throw new Error(`no Gem element removed for ${names.join(", ")}`);
		await host.call("load", { xml: out });
		const left =
			(await host.call<Facts>("facts", {})).loadCheck?.unrecognisedGems ?? [];
		if (left.length > 0)
			throw new Error(`still unresolved: ${left.join(", ")}`);
	}
	return { xml: out, dropped: names };
}
