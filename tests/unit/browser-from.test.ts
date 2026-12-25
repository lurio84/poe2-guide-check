import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";

// The counter of the browser app: where a visit came from. Our own posts carry ?from=<name>, since Reddit's app
// sends no referrer; anything outside the fixed list is ignored, so nothing typed in an address is ever sent.
const page = readFileSync("browser/page/index.html", "utf8");
const from = page.indexOf("  const MOCK =");
const last = '  count("/app/");';
const code = page.slice(from, page.indexOf(last) + last.length);

function visit(search: string, referrer = "", hostname = "lurio84.github.io") {
	const sent: string[] = [];
	class Image {
		set src(url: string) {
			sent.push(url);
		}
	}
	runInNewContext(code, {
		location: { hostname, search },
		document: { referrer },
		navigator: { onLine: true },
		URLSearchParams,
		URL,
		Image,
	});
	return sent.map((url) => new URL(url).searchParams.get("r"));
}

test("[R-38] a link of our own posts counts as that post; any other name is ignored", () => {
	expect(visit("?from=reddit")).toEqual(["reddit"]);
	expect(visit("?from=reddit", "https://www.reddit.com/r/x")).toEqual([
		"reddit",
	]);
	expect(visit("?from=someone@mail.com")).toEqual([null]);
	expect(visit("?from=x", "https://www.google.com/search?q=y")).toEqual([
		"https://www.google.com",
	]);
	expect(visit("")).toEqual([null]);
	expect(visit("?from=reddit", "", "localhost")).toEqual([]);
});
