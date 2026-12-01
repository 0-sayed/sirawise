import type { INumberingOptions, IParagraphOptions, IRunOptions } from "docx";
import { AlignmentType, ExternalHyperlink, LevelFormat, LevelSuffix, Paragraph, TextRun } from "docx";
import { normalizeNumericDigits } from "@reactive-resume/utils/string";

export type Direction = "ltr" | "rtl";
export type Inline = IRunOptions | { link: string; children: IRunOptions[] };
type ParagraphOptions = Omit<IParagraphOptions, "children"> & { children: Inline[] };

export const wordFont = { ascii: "Arial", hAnsi: "Arial", cs: "Arial", eastAsia: "Arial" };
const rtlScript = /[\p{Script_Extensions=Arabic}\p{Script_Extensions=Hebrew}]/u;
const letter = /\p{L}/u;
const combiningMark = /\p{M}/u;

// Match complete contact values and numeric ranges across source formatting runs.
// End before sentence punctuation, including the Arabic comma and semicolon.
const tokens =
	/https?:\/\/[^\s<>"،؛؟]+(?<![.,;:!?()[\]{}])|[\p{L}\d._%+-]+@[\p{L}\d.-]+\.[\p{L}]{2,}|(?<![\p{L}\d])(?:\+?\d+(?:[ /.:–—-]*\(\d+\)|[ /.:–—-]+\d+)*|\(\d+\)(?:[ -]+\d+)*)(?![\p{L}\d])/giu;
const ltrLetter = String.raw`(?!${rtlScript.source})\p{L}`;
const ltrWords = new RegExp(String.raw`${ltrLetter}(?:${ltrLetter}|[\p{M}\d])*`, "gu");

type Span = { start: number; end: number };

function matchSpans(text: string, pattern: RegExp): Span[] {
	return [...text.matchAll(pattern)].map(({ index, 0: match }) => ({ start: index, end: index + match.length }));
}

function ltrSpans(text: string, tokenSpans: Span[]): Span[] {
	const candidates = [
		...tokenSpans.map((span) => ({ ...span, needsIsolation: true })),
		...matchSpans(text, ltrWords).map((span) => ({
			...span,
			needsIsolation: /\d/u.test(text.slice(span.start, span.end)),
		})),
	].sort((a, b) => a.start - b.start);
	const spans: typeof candidates = [];
	for (const { start, end, needsIsolation } of candidates) {
		let extendedEnd = end;
		// Suffix symbols belong to the preceding word or number, even across formatting boundaries.
		while (/[®™©%°]/u.test(text[extendedEnd] ?? "")) extendedEnd++;
		const isolate = needsIsolation || extendedEnd > end;
		const previous = spans.at(-1);
		if (previous && (start <= previous.end || /^(?:\p{Zs}+|[.+/_-])$/u.test(text.slice(previous.end, start)))) {
			previous.end = Math.max(previous.end, extendedEnd);
			previous.needsIsolation ||= isolate;
		} else {
			spans.push({ start, end: extendedEnd, needsIsolation: isolate });
		}
	}
	return spans.filter((span) => span.needsIsolation);
}

export function firstStrongDirection(text: string): Direction | undefined {
	for (const character of text) {
		if (letter.test(character)) return rtlScript.test(character) ? "rtl" : "ltr";
	}
}

export function createWordProfile(baseDirection: Direction) {
	const config: INumberingOptions["config"][number][] = [];
	return {
		baseDirection,
		numbering: { config },
		addList(ordered: boolean, depth: number, direction: Direction, start: number) {
			const level = Math.min(depth, 8);
			const reference = "cv-list-" + config.length;
			config.push({
				reference,
				levels: [
					{
						level,
						format: ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
						text: ordered ? "%" + (level + 1) + "." : "•",
						alignment: direction === "rtl" ? AlignmentType.RIGHT : AlignmentType.LEFT,
						start,
						suffix: LevelSuffix.SPACE,
						style: {
							run: { font: wordFont },
							paragraph: { indent: { start: (level + 1) * 420, hanging: 260 } },
						},
					},
				],
			});
			return { reference, level };
		},
	};
}
export type WordProfile = ReturnType<typeof createWordProfile>;

function styledRun(run: IRunOptions, text: string, direction: Direction): TextRun {
	const rtl = direction === "rtl";
	const size = run.size ?? 22;
	return new TextRun({
		...run,
		text,
		font: wordFont,
		size,
		sizeComplexScript: size,
		rightToLeft: rtl,
		language: rtl ? { value: "ar-SA", bidirectional: "ar-SA" } : { value: "en-US" },
		...(rtl && run.bold ? { boldComplexScript: true } : {}),
		...(rtl && run.italics ? { italicsComplexScript: true } : {}),
	});
}

function textDirections(text: string, baseDirection: Direction): Direction[] {
	const directions = new Array<Direction>(text.length).fill(baseDirection);
	let previous: Direction = baseDirection;
	let start = 0;
	for (const match of text.matchAll(/\p{L}/gu)) {
		const direction = rtlScript.test(match[0]) ? "rtl" : "ltr";
		if (previous === direction) directions.fill(direction, start, match.index);
		start = match.index + match[0].length;
		directions.fill(direction, match.index, start);
		previous = direction;
	}
	let offset = 0;
	for (const character of text) {
		const direction = combiningMark.test(character) ? directions[offset - 1] : undefined;
		if (direction) directions.fill(direction, offset, offset + character.length);
		offset += character.length;
	}
	return directions;
}

function directionalRuns(runs: IRunOptions[], baseDirection: Direction, embedTokens: boolean): TextRun[] {
	const segments = runs.map((run) => normalizeNumericDigits(run.text ?? ""));
	let previousIndex = -1;
	for (const [index, segment] of segments.entries()) {
		const previous = segments[previousIndex];
		const marks = /^\p{M}+/u.exec(segment)?.[0];
		if (previous && marks && /[\p{L}\p{M}]$/u.test(previous)) {
			segments[previousIndex] = previous + marks;
			segments[index] = segment.slice(marks.length);
		}
		if (segments[index]) previousIndex = index;
	}
	const text = segments.join("");
	const tokenSpans = matchSpans(text, tokens);
	const directions = textDirections(text, baseDirection);
	// LibreOffice ignores inline w:dir for numeric ranges. Keep neighboring Latin words,
	// digits, and suffix symbols in one isolate within the right-to-left paragraph.
	const entirelyLtr =
		baseDirection === "ltr" && !/(?=\p{L})[\p{Script_Extensions=Arabic}\p{Script_Extensions=Hebrew}]/u.test(text);
	const mixedSpans = embedTokens && !entirelyLtr ? ltrSpans(text, tokenSpans) : tokenSpans;
	const isolates = !embedTokens ? [] : entirelyLtr ? [{ start: 0, end: text.length }] : mixedSpans;
	for (const { start, end } of mixedSpans) {
		for (const [index, direction] of textDirections(text.slice(start, end), "ltr").entries()) {
			directions[start + index] = direction;
		}
	}
	let offset = 0;
	let tokenIndex = 0;
	const result: TextRun[] = [];

	for (const [index, run] of runs.entries()) {
		const segment = segments[index] ?? "";
		let cursor = 0;
		if (run.break) result.push(new TextRun({ break: run.break }));
		while (cursor < segment.length) {
			const isolate = isolates[tokenIndex];
			const position = offset + cursor;
			const inToken = isolate && position >= isolate.start;
			const tokenEnd = inToken ? isolate.end : undefined;
			const boundary = tokenEnd ?? isolate?.start ?? text.length;
			const limit = Math.min(segment.length, boundary - offset);
			const direction = directions[position] ?? baseDirection;
			let end = cursor + 1;
			while (end < limit && directions[offset + end] === direction) end++;
			const startMark = isolate?.start === position ? "\u2066" : "";
			const endMark = tokenEnd === offset + end ? "\u2069" : "";
			result.push(styledRun(run, startMark + segment.slice(cursor, end) + endMark, direction));
			cursor = end;
			if (endMark) tokenIndex++;
		}
		offset += segment.length;
	}
	return result;
}

export function renderParagraph(
	{ children, bullet, ...options }: ParagraphOptions,
	profile?: WordProfile,
	authoredDirection?: Direction,
): Paragraph {
	const plainText = children
		.flatMap((child) => ("link" in child ? child.children : [child]))
		.map((run) => run.text ?? "")
		.join("");
	const direction = authoredDirection ?? firstStrongDirection(plainText) ?? profile?.baseDirection ?? "ltr";
	const paragraphDirection = profile?.baseDirection;
	const renderRuns = (runs: IRunOptions[]) =>
		profile ? directionalRuns(runs, direction, paragraphDirection === "rtl") : runs.map((run) => new TextRun(run));

	const content: (TextRun | ExternalHyperlink)[] = [];
	let pending: IRunOptions[] = [];
	for (const child of children) {
		if ("link" in child) {
			content.push(
				...renderRuns(pending),
				new ExternalHyperlink({
					link: child.link,
					children: renderRuns(child.children),
				}),
			);
			pending = [];
		} else if (child.break && pending.length > 0) {
			content.push(...renderRuns(pending));
			pending = [child];
		} else {
			pending.push(child);
		}
	}
	content.push(...renderRuns(pending));

	return new Paragraph({
		...options,
		...(profile
			? {
					bidirectional: paragraphDirection === "rtl",
					alignment: AlignmentType.START,
					...(options.heading && options.keepNext === undefined ? { keepNext: true } : {}),
					...(bullet ? { numbering: profile.addList(false, bullet.level, profile.baseDirection, 1) } : {}),
				}
			: bullet
				? { bullet }
				: {}),
		children: content,
	});
}
