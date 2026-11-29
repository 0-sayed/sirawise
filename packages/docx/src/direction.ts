import type { IContext, INumberingOptions, IParagraphOptions, IRunOptions } from "docx";
import {
	AlignmentType,
	ExternalHyperlink,
	ImportedXmlComponent,
	LevelFormat,
	LevelSuffix,
	Paragraph,
	TextRun,
} from "docx";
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

// docx accepts TextRun children but has no class for the w:dir inline container.
class LeftToRightText extends TextRun {
	private readonly embedding = new ImportedXmlComponent("w:dir", { "w:val": "ltr" });

	constructor(runs: TextRun[]) {
		super({});
		for (const run of runs) this.embedding.push(run);
	}

	override prepForXml(context: IContext) {
		return this.embedding.prepForXml(context);
	}
}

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
	const matches = [...text.matchAll(tokens)];
	const directions = textDirections(text, baseDirection);
	for (const match of matches) {
		for (const [index, direction] of textDirections(match[0], "ltr").entries()) {
			directions[match.index + index] = direction;
		}
	}
	let offset = 0;
	let tokenIndex = 0;
	let embedded: TextRun[] = [];
	const result: TextRun[] = [];

	for (const [index, run] of runs.entries()) {
		const segment = segments[index] ?? "";
		let cursor = 0;
		if (run.break) result.push(new TextRun({ break: run.break }));
		while (cursor < segment.length) {
			const match = matches[tokenIndex];
			const position = offset + cursor;
			const inToken = match && position >= match.index;
			const tokenEnd = inToken ? match.index + match[0].length : undefined;
			const boundary = tokenEnd ?? match?.index ?? text.length;
			const limit = Math.min(segment.length, boundary - offset);
			const direction = directions[position] ?? baseDirection;
			let end = cursor + 1;
			while (end < limit && directions[offset + end] === direction) end++;
			const nextRun = styledRun(run, segment.slice(cursor, end), direction);
			if (inToken && embedTokens) embedded.push(nextRun);
			else result.push(nextRun);
			cursor = end;
			if (offset + cursor === tokenEnd) {
				if (embedded.length) result.push(new LeftToRightText(embedded));
				embedded = [];
				tokenIndex++;
			}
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
	const renderRuns = (runs: IRunOptions[]) =>
		profile ? directionalRuns(runs, direction, direction === "rtl") : runs.map((run) => new TextRun(run));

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
					bidirectional: direction === "rtl",
					alignment: direction === "rtl" ? AlignmentType.RIGHT : AlignmentType.LEFT,
					...(options.heading ? { keepNext: true } : {}),
					...(bullet ? { numbering: profile.addList(false, bullet.level, direction, 1) } : {}),
				}
			: bullet
				? { bullet }
				: {}),
		children: content,
	});
}
