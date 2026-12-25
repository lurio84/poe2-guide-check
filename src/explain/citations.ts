/** R-18 citation checker: pure verification of checks (a)-(f) from spec/R-18.md. */
import type { CompareReport } from "../compare/types.ts";

export type CheckLetter = "a" | "b" | "c" | "d" | "e" | "f";

export type Violation = {
	check: CheckLetter;
	line: number;
	text: string;
};

export type CheckInput = {
	guideText: string;
	report: CompareReport;
	summary: unknown;
};

type TagKind = "guide" | "row" | "unit" | "config" | "field";

type ParsedTag = {
	kind: TagKind;
	payload: string;
	raw: string;
	line: number;
};

type GuideSegment = {
	minute: number;
	text: string;
};

type ListItem = {
	section: string | null;
	startLine: number;
	rawFirstLine: string;
	bodyLines: string[];
	tags: ParsedTag[];
};

const TAG_RE = /\{\{(guide|row|unit|config|field):([^{}]+)\}\}/g;
const HEADING_RE = /^#{1,6}\s+(.+?)\s*#*$/;
const LIST_ITEM_RE = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/;
const MARKER_RE = /\[(\d+)\]/g;
const TO_REVIEW_RE = /\bto review\b/i;

function normalizeGuideText(text: string): string {
	return text
		.normalize("NFKC")
		.replace(MARKER_RE, " ")
		.toLowerCase()
		.replace(/\p{P}+/gu, "")
		.replace(/\s+/g, " ")
		.trim();
}

function parseGuideSegments(guideText: string): GuideSegment[] {
	const matches = [...guideText.matchAll(MARKER_RE)];
	const segments: GuideSegment[] = [];
	for (let i = 0; i < matches.length; i++) {
		const m = matches[i];
		if (!m || m.index === undefined || m[1] === undefined) continue;
		const start = m.index + m[0].length;
		const next = matches[i + 1];
		const end = next?.index ?? guideText.length;
		segments.push({
			minute: Number.parseInt(m[1], 10),
			text: guideText.slice(start, end),
		});
	}
	return segments;
}

function extractTags(line: string, lineNumber: number): ParsedTag[] {
	const tags: ParsedTag[] = [];
	for (const match of line.matchAll(TAG_RE)) {
		const kind = match[1] as TagKind | undefined;
		const payload = match[2];
		if (!kind || payload === undefined) continue;
		tags.push({
			kind,
			payload,
			raw: match[0],
			line: lineNumber,
		});
	}
	return tags;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function stepPath(cur: unknown, part: string): { ok: boolean; next: unknown } {
	if (!part || !isRecord(cur)) return { ok: false, next: undefined };
	if (Array.isArray(cur)) {
		if (!/^\d+$/.test(part)) return { ok: false, next: undefined };
		const idx = Number.parseInt(part, 10);
		if (idx < 0 || idx >= cur.length) return { ok: false, next: undefined };
		return { ok: true, next: cur[idx] };
	}
	if (!Object.hasOwn(cur, part)) return { ok: false, next: undefined };
	return { ok: true, next: cur[part] };
}

function resolvesPath(root: unknown, path: string): boolean {
	if (!path) return false;
	let cur: unknown = root;
	for (const part of path.split(".")) {
		const step = stepPath(cur, part);
		if (!step.ok) return false;
		cur = step.next;
	}
	return cur !== undefined;
}

type ReferenceIndex = {
	rowKeys: Set<string>;
	configKeys: Set<string>;
	unitIds: Set<string>;
	unmeasuredUnitIds: Set<string>;
	unitSlots: Map<string, string>;
};

function addKeyedEntries(items: unknown, target: Set<string>): void {
	if (!Array.isArray(items)) return;
	for (const item of items) {
		if (isRecord(item) && typeof item.key === "string") {
			target.add(item.key);
		}
	}
}

function addKeys(keys: unknown, target: Set<string>): void {
	if (!Array.isArray(keys)) return;
	for (const key of keys) if (typeof key === "string") target.add(key);
}

function addSummaryUnits(
	units: unknown,
	unitIds: Set<string>,
	unmeasuredUnitIds: Set<string>,
	unitSlots: Map<string, string>,
): void {
	if (!Array.isArray(units)) return;
	for (const unit of units) {
		if (!isRecord(unit) || typeof unit.id !== "string") continue;
		unitIds.add(unit.id);
		if (unit.measuredBy === undefined) unmeasuredUnitIds.add(unit.id);
		if (typeof unit.slot === "string") unitSlots.set(unit.id, unit.slot);
	}
}

function buildReferenceIndex(
	report: CompareReport,
	summary: unknown,
): ReferenceIndex {
	const rowKeys = new Set<string>(report.rows.map((r) => r.key));
	for (const key of report.unmappedRows) rowKeys.add(key);

	const configKeys = new Set<string>(report.config.map((c) => c.key));
	const unitIds = new Set<string>();
	const unmeasuredUnitIds = new Set<string>();
	const unitSlots = new Map<string, string>();

	if (isRecord(summary)) {
		addKeyedEntries(summary.rows, rowKeys);
		addKeyedEntries(summary.loopRows, rowKeys);
		// `top` and `keepYours` name a `loop:` entry also when its row had to leave a long summary.
		addKeys(summary.zeroRows, rowKeys);
		addKeys(summary.top, rowKeys);
		addKeys(summary.keepYours, rowKeys);
		addKeyedEntries(summary.config, configKeys);
		addSummaryUnits(summary.units, unitIds, unmeasuredUnitIds, unitSlots);
	}

	return { rowKeys, configKeys, unitIds, unmeasuredUnitIds, unitSlots };
}

function checkGuideTag(
	tag: ParsedTag,
	normalizedFullGuide: string,
	segments: readonly GuideSegment[],
): boolean {
	const pipeIdx = tag.payload.indexOf("|");
	if (pipeIdx === -1) return false;
	const markerStr = tag.payload.slice(0, pipeIdx).trim();
	const quoteRaw = tag.payload.slice(pipeIdx + 1);
	const normalizedQuote = normalizeGuideText(quoteRaw);
	const words = normalizedQuote ? normalizedQuote.split(" ") : [];
	if (words.length < 4) return false;

	if (markerStr === "-") {
		return normalizedFullGuide.includes(normalizedQuote);
	}
	if (!/^\d+$/.test(markerStr)) return false;

	const target = Number.parseInt(markerStr, 10);
	const windowText = segments
		.filter((seg) => seg.minute >= target - 1 && seg.minute <= target + 1)
		.map((seg) => seg.text)
		.join(" ");
	return normalizeGuideText(windowText).includes(normalizedQuote);
}

function checkJsonTag(
	tag: ParsedTag,
	index: ReferenceIndex,
	report: CompareReport,
	summary: unknown,
): boolean {
	switch (tag.kind) {
		case "row":
			return index.rowKeys.has(tag.payload);
		case "unit":
			return index.unitIds.has(tag.payload);
		case "config":
			return index.configKeys.has(tag.payload);
		case "field":
			return (
				resolvesPath(report, tag.payload) || resolvesPath(summary, tag.payload)
			);
		default:
			return true;
	}
}

function parseListItems(lines: readonly string[]): ListItem[] {
	const items: ListItem[] = [];
	let currentSection: string | null = null;
	let currentItem: ListItem | null = null;

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		const lineNumber = i + 1;
		const headingMatch = HEADING_RE.exec(line.trim());
		if (headingMatch?.[1]) {
			currentSection = headingMatch[1].trim().toLowerCase();
			currentItem = null;
			continue;
		}

		const listMatch = LIST_ITEM_RE.exec(line);
		if (listMatch) {
			const body = listMatch[2] ?? "";
			currentItem = {
				section: currentSection,
				startLine: lineNumber,
				rawFirstLine: line,
				bodyLines: [body],
				tags: extractTags(line, lineNumber),
			};
			items.push(currentItem);
			continue;
		}

		if (line.trim() === "") {
			currentItem = null;
			continue;
		}

		if (currentItem && /^\s+/.test(line)) {
			currentItem.bodyLines.push(line.trim());
			currentItem.tags.push(...extractTags(line, lineNumber));
		} else {
			currentItem = null;
		}
	}

	return items;
}

function escapeRegex(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function addThousandsSeparators(numStr: string): string {
	const [intPart, fracPart] = numStr.split(".");
	const grouped = (intPart ?? "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	return fracPart !== undefined ? `${grouped}.${fracPart}` : grouped;
}

function buildForbiddenDpsPatterns(report: CompareReport): RegExp[] {
	const rawValues = [
		report.mainSkill.guide.CombinedDPS,
		report.mainSkill.guide.FullDPS,
		report.mainSkill.guide.TotalDPS,
		report.mainSkill.guide.AverageDamage,
		report.mainSkill.user.CombinedDPS,
		report.mainSkill.user.FullDPS,
		report.mainSkill.user.TotalDPS,
		report.mainSkill.user.AverageDamage,
	];

	const variants = new Set<string>();
	for (const val of rawValues) {
		if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) continue;
		const baseStrings = [
			String(val),
			val.toFixed(0),
			val.toFixed(1),
			val.toFixed(2),
		];
		for (const str of baseStrings) {
			variants.add(str);
			variants.add(addThousandsSeparators(str));
		}
	}

	return [...variants].map(
		(variant) =>
			new RegExp(
				`(?<![0-9])(?<![0-9][.,])${escapeRegex(variant)}(?![0-9])(?![.,][0-9])`,
			),
	);
}

function stripUnmeasuredSlotBackticks(
	text: string,
	tags: readonly ParsedTag[],
	unitSlots: ReadonlyMap<string, string>,
): string {
	let cleaned = text;
	for (const tag of tags) {
		const slot = unitSlots.get(tag.payload);
		if (slot) {
			cleaned = cleaned.replaceAll(`\`${slot}\``, "");
		}
	}
	return cleaned;
}

function checkAllTags(
	lines: readonly string[],
	guideText: string,
	refIndex: ReferenceIndex,
	report: CompareReport,
	summary: unknown,
): Violation[] {
	const violations: Violation[] = [];
	const normalizedFullGuide = normalizeGuideText(guideText);
	const guideSegments = parseGuideSegments(guideText);

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		const lineNumber = i + 1;
		for (const tag of extractTags(line, lineNumber)) {
			if (tag.kind === "guide") {
				if (!checkGuideTag(tag, normalizedFullGuide, guideSegments)) {
					violations.push({ check: "a", line: lineNumber, text: tag.raw });
				}
			} else if (!checkJsonTag(tag, refIndex, report, summary)) {
				violations.push({ check: "b", line: lineNumber, text: tag.raw });
			}
		}
	}
	return violations;
}

function checkItemRules(
	items: readonly ListItem[],
	refIndex: ReferenceIndex,
): Violation[] {
	const violations: Violation[] = [];
	for (const item of items) {
		const fullBody = item.bodyLines.join(" ");

		if (item.section === "top changes" && item.tags.length === 0) {
			violations.push({
				check: "c",
				line: item.startLine,
				text: item.rawFirstLine,
			});
		}

		if (
			item.section === "numbers to distrust" &&
			item.tags.length === 0 &&
			!TO_REVIEW_RE.test(fullBody)
		) {
			violations.push({
				check: "d",
				line: item.startLine,
				text: item.rawFirstLine,
			});
		}

		const onlyUnmeasuredUnits =
			item.tags.length > 0 &&
			item.tags.every(
				(t) => t.kind === "unit" && refIndex.unmeasuredUnitIds.has(t.payload),
			);
		if (onlyUnmeasuredUnits) {
			const withoutTags = fullBody.replace(TAG_RE, " ");
			const withoutSlots = stripUnmeasuredSlotBackticks(
				withoutTags,
				item.tags,
				refIndex.unitSlots,
			);
			if (/\d/.test(withoutSlots)) {
				violations.push({
					check: "e",
					line: item.startLine,
					text: item.rawFirstLine,
				});
			}
		}
	}
	return violations;
}

function checkMainSkillDps(
	lines: readonly string[],
	report: CompareReport,
): Violation[] {
	if (report.dpsComparable) return [];
	const violations: Violation[] = [];
	const forbiddenPatterns = buildForbiddenDpsPatterns(report);
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		const lineWithoutTags = line.replace(TAG_RE, " ");
		if (forbiddenPatterns.some((re) => re.test(lineWithoutTags))) {
			violations.push({ check: "f", line: i + 1, text: line });
		}
	}
	return violations;
}

export function checkExplanation(md: string, input: CheckInput): Violation[] {
	const { guideText, report, summary } = input;
	const lines = md.split(/\r?\n/);
	const refIndex = buildReferenceIndex(report, summary);

	const violations: Violation[] = [
		...checkAllTags(lines, guideText, refIndex, report, summary),
		...checkItemRules(parseListItems(lines), refIndex),
		...checkMainSkillDps(lines, report),
	];

	violations.sort(
		(a, b) =>
			a.line - b.line || (a.check < b.check ? -1 : a.check > b.check ? 1 : 0),
	);

	return violations;
}
