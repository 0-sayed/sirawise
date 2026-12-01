import type { OperatorListLike } from "./analyze/operators";
import type { PdfGlyphCluster, RawFont, TextSpan } from "./types";
import { IDENTITY, multiply, toMatrix } from "./analyze/operators";
import { bidi } from "./bidi";
import { PDF_OPS } from "./pdf-ops";

type Matrix = typeof IDENTITY;
export const PDF_GLYPH_OPERATION_LIMIT = 250_000;
type Glyph = { unicode?: unknown; width?: unknown; isSpace?: boolean; mappingMissing?: boolean; vmetric?: number[] };
type Limits = { maxOperations?: number; maxClusters?: number; maxNesting?: number; deadline?: number };
type GraphicsState = {
	ctm: Matrix;
	font: string;
	size: number;
	charSpacing: number;
	wordSpacing: number;
	hScale: number;
	rise: number;
	leading: number;
};
type Mark = { id?: string; text?: string; start: number };
type Point = PdfGlyphCluster["baseline"][0];

function baselineDirection(start: Point, end: Point) {
	const x = end[0] - start[0];
	const y = end[1] - start[1];
	if (Math.abs(y) <= Math.abs(x) * 0.2) return "horizontal";
	if (Math.abs(x) <= Math.abs(y) * 0.2) return y > 0 ? "up" : "down";
	return "oblique";
}

export function glyphBaselineDirection({ baseline: [start, end], quarterTurn }: PdfGlyphCluster) {
	return quarterTurn ?? baselineDirection(start, end);
}

const arabicMarks = /^[\p{M}\uFE70-\uFE7F]+$/u;
const arabicLetter = /(?=\p{Script=Arabic})\p{L}/u;
const positionBin = 16;

export function attachPositionedMarks(spans: TextSpan[]): TextSpan[] {
	const buckets = new Map<number, TextSpan[]>();
	for (const span of spans) {
		if (!arabicLetter.test(span.text) && !/^ +$/u.test(span.text)) continue;
		const start = Math.floor(span.x / positionBin);
		const end = Math.floor((span.x + span.width) / positionBin);
		// Large ActualText units are not candidates for a mark far from their edges.
		for (let offset = 0; offset <= Math.min(16, end - start); offset++) {
			const bin = start + offset;
			const bucket = buckets.get(bin) ?? [];
			if (!buckets.has(bin)) buckets.set(bin, bucket);
			bucket.push(span);
		}
	}
	const attached = new Map<TextSpan, PdfGlyphCluster[]>();
	const remaining = spans.filter((mark) => {
		if (!mark.glyph || !arabicMarks.test(mark.text)) return true;
		const text = mark.text.replace(/[\uFE70-\uFE7F]/gu, (form) => form.normalize("NFKC").replace(/[ ـ]/gu, ""));
		if (!/^\p{M}+$/u.test(text)) return true;
		let x = mark.x + mark.width;
		const size = Math.max(mark.fontSize, 1);
		const baseline = mark.y + mark.height;
		const bin = Math.floor(x / positionBin);
		const blank = buckets
			.get(bin)
			?.find(
				(span) =>
					/^ +$/u.test(span.text) &&
					span.width > 0 &&
					Math.abs(span.x - x) < 0.1 &&
					Math.abs(span.y + span.height - baseline) < 0.1 &&
					Math.abs(span.streamIndex - mark.streamIndex) === 1,
			);
		if (blank) x += blank.width;
		let best: TextSpan | undefined;
		let bestScore = Number.POSITIVE_INFINITY;
		const radius = Math.min(16, Math.ceil((0.75 * size) / positionBin));
		const center = Math.floor(x / positionBin);
		for (let offset = -radius; offset <= radius; offset++) {
			const index = center + offset;
			for (const base of buckets.get(index) ?? []) {
				if (!arabicLetter.test(base.text) || (blank && base.x < x - 0.1)) continue;
				const vertical = Math.abs(base.y + base.height - baseline);
				const horizontal = Math.max(base.x - x, x - base.x - base.width, 0);
				if (vertical > size || horizontal > 0.75 * size) continue;
				const streamDistance = Math.abs(mark.streamIndex - base.streamIndex);
				// A left-to-right paint stream can place a mark just before its base.
				const trailingEdge =
					base.streamIndex < mark.streamIndex ? Math.max(0, size * 0.15 - Math.abs(base.x + base.width - x)) : 0;
				const score = horizontal * 2 + vertical + Math.min(streamDistance, 12) * 0.15 + trailingEdge;
				if (score >= bestScore) continue;
				best = base;
				bestScore = score;
			}
		}
		if (!best) return true;
		const marks = attached.get(best) ?? [];
		marks.push({ ...mark.glyph, text });
		attached.set(best, marks);
		return false;
	});
	return remaining.map((span) => {
		const marks = attached.get(span);
		return marks ? { ...span, attachedMarks: marks } : span;
	});
}

const translate = (matrix: Matrix, x: number, y: number): Matrix => multiply(matrix, [1, 0, 0, 1, x, y]);
const project = ([a, b, c, d, e, f]: Matrix, x: number, y: number): Point => [a * x + c * y + e, b * x + d * y + f];
const number = (value: unknown, fallback = 0): number =>
	typeof value === "number" && Number.isFinite(value) ? value : fallback;

function bounds(points: readonly Point[]) {
	const xs = points.map(([x]) => x);
	const ys = points.map(([, y]) => y);
	const x = Math.min(...xs);
	const y = Math.min(...ys);
	return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function replaceMarkedText(clusters: PdfGlyphCluster[], mark: Mark, end: number) {
	const covered = clusters.slice(mark.start);
	const positioned = covered.filter(({ text }) => text !== "\u200B");
	const first = positioned[0];
	const last = positioned.at(-1);
	const startSource = covered[0]?.source;
	const endSource = covered.at(-1)?.source;
	if (!first || !last || !mark.text || !startSource || !endSource) return;
	// Combining marks can be offset from the line even when they advance.
	const letters = positioned.filter(({ text }) => !arabicMarks.test(text));
	const advancing = letters.filter(({ baseline: [start, end] }) => start[0] !== end[0] || start[1] !== end[1]);
	const bases = advancing.length ? advancing : letters;
	const firstBase = bases[0] ?? first;
	const [baselineStart, anchorEnd] = firstBase.baseline;
	const baselineEnd = (bases.at(-1) ?? last).baseline[1];
	const dx = anchorEnd[0] - baselineStart[0];
	const dy = anchorEnd[1] - baselineStart[1];
	const length = Math.hypot(dx, dy);
	const uncertain = (bases.length ? bases : positioned).some(({ baseline: [[x, y]] }) => {
		const offset = length ? ((y - baselineStart[1]) * dx - (x - baselineStart[0]) * dy) / length : y - baselineStart[1];
		return Math.abs(offset) > firstBase.fontSize * 0.5;
	});
	let { x, y, width, height } = first.box;
	for (const cluster of positioned.slice(1)) {
		const right = Math.max(x + width, cluster.box.x + cluster.box.width);
		const top = Math.max(y + height, cluster.box.y + cluster.box.height);
		x = Math.min(x, cluster.box.x);
		y = Math.min(y, cluster.box.y);
		width = right - x;
		height = top - y;
	}
	clusters.length = mark.start;
	// A replacement can repeat the positioned glyphs instead of giving the authored reading.
	// Require an explicit zero-width placeholder and an exact match to the positioned text.
	const drawn = covered.map(({ text }) => text).join("");
	const mirroredText = mark.text.length === 1 && bidi.getMirroredCharacter(mark.text) === drawn ? drawn : undefined;
	const visualReplacement =
		!uncertain &&
		Math.hypot(baselineEnd[0] - baselineStart[0], baselineEnd[1] - baselineStart[1]) > firstBase.fontSize &&
		/\p{Script=Arabic}/u.test(mark.text) &&
		drawn.includes("\u200B") &&
		drawn.replaceAll("\u200B", "") === mark.text;
	clusters.push({
		...firstBase,
		text: mark.text,
		box: { x, y, width, height },
		baseline: [baselineStart, baselineEnd],
		actualText: true,
		...(mirroredText ? { mirroredText } : {}),
		...(visualReplacement ? { visualReplacement } : {}),
		uncertain,
		source: { ...startSource, operatorEnd: end, glyphEnd: endSource.glyphEnd },
	});
}

/** Reads positioned Unicode mappings before PDF.js joins and reorders text items. */
export function extractGlyphClusters(
	operators: OperatorListLike,
	fonts: ReadonlyMap<string, RawFont>,
	page: number,
	limits: Limits = {},
): { clusters: PdfGlyphCluster[]; incomplete: boolean } {
	const maxOperations = limits.maxOperations ?? PDF_GLYPH_OPERATION_LIMIT;
	const maxClusters = limits.maxClusters ?? 60_000;
	const maxNesting = limits.maxNesting ?? 64;
	const deadline = limits.deadline ?? Infinity;
	const incomplete = { clusters: [], incomplete: true };
	if (operators.fnArray.length > maxOperations) return incomplete;

	let state: GraphicsState = {
		ctm: IDENTITY,
		font: "",
		size: 0,
		charSpacing: 0,
		wordSpacing: 0,
		hScale: 1,
		rise: 0,
		leading: 0,
	};
	const stack: GraphicsState[] = [];
	const marks: Mark[] = [];
	const clusters: PdfGlyphCluster[] = [];
	let replacement: Mark | undefined;
	let textMatrix = IDENTITY;
	let lineMatrix = IDENTITY;
	let glyphIndex = 0;
	const move = (x: number, y: number) => {
		lineMatrix = translate(lineMatrix, x, y);
		textMatrix = lineMatrix;
	};

	for (let index = 0; index < operators.fnArray.length; index += 1) {
		if (Date.now() >= deadline) return incomplete;
		const op = operators.fnArray[index];
		const input = operators.argsArray[index];
		const args: unknown[] = Array.isArray(input) ? input : [];
		switch (op) {
			case PDF_OPS.save:
			case PDF_OPS.paintFormXObjectBegin:
			case PDF_OPS.beginGroup: {
				if (stack.length >= maxNesting) return incomplete;
				stack.push({ ...state });
				// The pinned worker emits a Form with the same matrix immediately inside PDF groups.
				const matrix =
					op === PDF_OPS.paintFormXObjectBegin
						? toMatrix(args[0])
						: op === PDF_OPS.beginGroup && operators.fnArray[index + 1] !== PDF_OPS.paintFormXObjectBegin
							? toMatrix((args[0] as { matrix?: unknown } | undefined)?.matrix)
							: null;
				if (matrix) state.ctm = multiply(state.ctm, matrix);
				break;
			}
			case PDF_OPS.restore:
			case PDF_OPS.paintFormXObjectEnd:
			case PDF_OPS.endGroup:
				state = stack.pop() ?? state;
				break;
			case PDF_OPS.transform: {
				const matrix = toMatrix(args);
				if (matrix) state.ctm = multiply(state.ctm, matrix);
				break;
			}
			case PDF_OPS.beginText:
				textMatrix = lineMatrix = IDENTITY;
				break;
			case PDF_OPS.setTextMatrix:
				textMatrix = lineMatrix = toMatrix(args[0]) ?? toMatrix(args) ?? IDENTITY;
				break;
			case PDF_OPS.setFont:
				state.font = typeof args[0] === "string" ? args[0] : "";
				state.size = number(args[1]);
				break;
			case PDF_OPS.setCharSpacing:
				state.charSpacing = number(args[0]);
				break;
			case PDF_OPS.setWordSpacing:
				state.wordSpacing = number(args[0]);
				break;
			case PDF_OPS.setHScale:
				state.hScale = number(args[0], 100) / 100;
				break;
			case PDF_OPS.setTextRise:
				state.rise = number(args[0]);
				break;
			case PDF_OPS.setLeading:
				state.leading = number(args[0]);
				break;
			case PDF_OPS.nextLine:
				move(0, -state.leading);
				break;
			case PDF_OPS.setLeadingMoveText:
				state.leading = -number(args[1]);
				move(number(args[0]), number(args[1]));
				break;
			case PDF_OPS.moveText:
				move(number(args[0]), number(args[1]));
				break;
			case PDF_OPS.beginMarkedContent:
			case PDF_OPS.beginMarkedContentProps: {
				if (marks.length >= maxNesting) return incomplete;
				const mark: Mark = { start: clusters.length };
				if (args[0] !== "OC") {
					if (typeof args[3] === "string") mark.id = args[3];
					if (typeof args[2] === "string" && args[2].trim() && !/[\p{Co}\p{Cs}\uFFFD]/u.test(args[2])) {
						mark.text = args[2];
						replacement ??= mark;
					}
				}
				marks.push(mark);
				break;
			}
			case PDF_OPS.endMarkedContent: {
				const mark = marks.pop();
				if (mark && mark === replacement) {
					replaceMarkedText(clusters, mark, index);
					replacement = undefined;
				}
				break;
			}
			case PDF_OPS.showText: {
				if (!Array.isArray(args[0])) break;
				const font = fonts.get(state.font);
				const vertical = font?.vertical === true;
				const advance = (distance: number) => {
					textMatrix = vertical
						? translate(textMatrix, 0, -distance)
						: translate(textMatrix, distance * state.hScale, 0);
				};
				const scale = state.size * (font?.fontMatrixScale ?? 0.001);
				for (const value of args[0] as (number | Glyph | null)[]) {
					if (++glyphIndex > maxClusters || Date.now() >= deadline) return incomplete;
					if (typeof value === "number") {
						advance((number(value) * state.size) / (vertical ? 1000 : -1000));
						continue;
					}
					if (!value) continue;
					const text = typeof value.unicode === "string" ? value.unicode : "\uFFFD";
					const width = vertical ? -number(value.vmetric?.[0], -1000) * scale : number(value.width) * scale;
					const device = multiply(state.ctm, textMatrix);
					const start = project(device, 0, state.rise);
					const end = vertical
						? project(device, 0, state.rise - width)
						: project(device, width * state.hScale, state.rise);
					const direction =
						width === 0 &&
						baselineDirection(start, project(device, vertical ? 0 : state.hScale, state.rise - Number(vertical)));
					const size = Math.abs(state.size);
					const top = project(device, vertical ? size : 0, state.rise + (vertical ? 0 : size));
					const fontSize = Math.hypot(top[0] - start[0], top[1] - start[1]);
					const space = font?.spaceWidth ?? 0;
					const spaceWidth =
						space > 0 ? Math.abs(space * scale * state.hScale) * Math.hypot(device[0], device[1]) : fontSize * 0.25;
					const markedContentId = replacement?.id ?? marks.findLast((mark) => mark.id)?.id;
					clusters.push({
						text,
						baseline: [start, end],
						box: bounds([start, end, top, [end[0] + top[0] - start[0], end[1] + top[1] - start[1]]]),
						fontRef: state.font,
						fontSize,
						spaceWidth,
						...(direction === "up" || direction === "down" ? { quarterTurn: direction } : {}),
						uncertain:
							!font ||
							font.isInvalid ||
							vertical ||
							!text ||
							value.mappingMissing === true ||
							/[\p{Co}\p{Cs}\uFFFD]/u.test(text),
						source: {
							page,
							operatorStart: index,
							operatorEnd: index,
							glyphStart: glyphIndex,
							glyphEnd: glyphIndex,
							...(markedContentId ? { markedContentId } : {}),
						},
					});
					advance(width + state.charSpacing + (value.isSpace ? state.wordSpacing : 0));
				}
				break;
			}
		}
	}
	if (replacement) return incomplete;
	return { clusters, incomplete: false };
}
