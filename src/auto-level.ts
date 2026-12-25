/** R-06-auto-level: builds whose level Path of Building sets by itself (`characterLevelAutoMode="true"`). */
import { maskXmlNoise, openTags } from "./parse.ts";

export const isAutoLevel = (xml: string): boolean =>
	openTags(xml, "Build")[0]?.characterLevelAutoMode === "true";

/** The build saved at `level`, set by hand. */
export function savedAtLevel(xml: string, level: number): string {
	const tag = /<Build(?=[\s/>])[^<>]*>/.exec(maskXmlNoise(xml));
	if (!tag) return xml;
	const end = tag.index + tag[0].length;
	const rest = xml
		.slice(tag.index + "<Build".length, end)
		.replace(
			/\s(?:level|characterLevelAutoMode)\s*=\s*(?:"[^"]*"|'[^']*')/g,
			"",
		);
	return `${xml.slice(0, tag.index)}<Build level="${level}" characterLevelAutoMode="false"${rest}${xml.slice(end)}`;
}
