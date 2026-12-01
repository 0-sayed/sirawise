import type { OperatorListLike } from "./analyze/operators";
import type {
	PageCoverage,
	RawExtraction,
	RawFont,
	RawLinkAnnotation,
	RawPage,
	RawTextItem,
	PdfStructureBlock,
} from "./types";
import { summarizePageOperators, toMatrix } from "./analyze/operators";
import { restoreFormatMarkGlyphs } from "./extract";
import { extractGlyphClusters, glyphBaselineDirection, PDF_GLYPH_OPERATION_LIMIT } from "./glyph-clusters";
import { PDF_OPS } from "./pdf-ops";

// ---------------------------------------------------------------------------
// Structural views of the reader API.
//
// Nothing here names pdf.js. The browser glue passes a real PDFDocumentProxy;
// a Node or MCP adapter can pass anything with the same shape, and every layer
// above this file only ever sees the plain JSON that comes out.
// ---------------------------------------------------------------------------

type PdfTextItemLike = {
	dir?: unknown;
	str?: unknown;
	transform?: unknown;
	width?: unknown;
	height?: unknown;
	fontName?: unknown;
	hasEOL?: unknown;
};

type PdfTextContentLike = { items?: unknown; styles?: Record<string, unknown> };

type PdfStructureNode = { role?: unknown; type?: unknown; id?: unknown; children?: unknown };

type PdfCommonObjsLike = {
	has?: (id: string) => boolean;
	get: (id: string) => unknown;
};

type PdfAnnotationLike = {
	subtype?: unknown;
	url?: unknown;
	unsafeUrl?: unknown;
	rect?: unknown;
};

export type PdfPageLike = {
	pageNumber?: unknown;
	rotate?: unknown;
	/** [x0, y0, x1, y1] in unrotated PDF user space. */
	view?: unknown;
	commonObjs: PdfCommonObjsLike;
	getTextContent: (options: { disableNormalization: boolean; includeMarkedContent: boolean }) => Promise<unknown>;
	getStructTree?: () => Promise<unknown>;
	getAnnotations: (options?: { intent: string }) => Promise<unknown>;
	getOperatorList: () => Promise<unknown>;
	cleanup?: () => void;
};

export type PdfDocumentLike = {
	numPages: number;
	getPage: (pageNumber: number) => Promise<PdfPageLike>;
	getMetadata: () => Promise<unknown>;
	getMarkInfo?: () => Promise<unknown>;
};

export type HarvestProgress = {
	phase: "text" | "operators";
	page: number;
	pageCount: number;
};

export type HarvestOptions = {
	file: { name: string; sizeBytes: number; magicBytesOk: boolean };
	/** Pages beyond this are not harvested; the report says so rather than pretending. */
	maxPages?: number;
	/** Set to 0 to skip the operator pass entirely; dependent checks then report as skipped. */
	operatorBudgetMs?: number;
	operatorBudgetPerPageMs?: number;
	onProgress?: (progress: HarvestProgress) => void;
	onOperatorTimeout?: () => void;
	signal?: { aborted: boolean };
};

export const HARVEST_DEFAULTS = {
	maxPages: 30,
	operatorBudgetMs: 30_000,
	operatorBudgetPerPageMs: 10_000,
} as const;
export const PDF_IMPORT_OPERATOR_BUDGET_MS = 5000;
export const PDF_IMPORT_OPERATOR_PAGE_BUDGET_MS = 1000;

class HarvestAbortedError extends Error {
	constructor() {
		super("PDF analysis was cancelled.");
		this.name = "HarvestAbortedError";
	}
}

// ---------------------------------------------------------------------------

const asString = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);

const asBoolean = (value: unknown): boolean => value === true;

const asNullableBoolean = (value: unknown): boolean | null => (typeof value === "boolean" ? value : null);

function asNumberTuple6(value: unknown): RawTextItem["transform"] | null {
	if (!Array.isArray(value) || value.length < 6) return null;

	const [a, b, c, d, e, f] = value;
	if (![a, b, c, d, e, f].every((entry) => typeof entry === "number" && Number.isFinite(entry))) return null;

	return [a, b, c, d, e, f] as RawTextItem["transform"];
}

function toRawTextItem(value: unknown): RawTextItem | null {
	if (typeof value !== "object" || value === null) return null;

	const item = value as PdfTextItemLike;
	if (typeof item.str !== "string") return null;

	const transform = asNumberTuple6(item.transform);

	return {
		str: item.str,
		...(item.dir === "rtl" || item.dir === "ltr" || item.dir === "ttb" ? { dir: item.dir } : {}),
		transform: transform ?? [0, 0, 0, 0, 0, 0],
		width: finiteNumber(item.width) ?? 0,
		height: finiteNumber(item.height) ?? 0,
		fontRef: typeof item.fontName === "string" ? item.fontName : "",
		hasEol: asBoolean(item.hasEOL),
	};
}

function finiteNumber(value: unknown) {
	return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function textItems(content: PdfTextContentLike) {
	const items: RawTextItem[] = [];
	const markedContent: (string | undefined)[] = [];
	let offset = 0;
	if (!Array.isArray(content.items)) return items;
	for (const entry of content.items) {
		if (!entry || typeof entry !== "object") continue;
		if (entry.type === "beginMarkedContent" || entry.type === "beginMarkedContentProps") {
			markedContent.push(asString(entry.id) ?? markedContent.at(-1));
			continue;
		}
		if (entry.type === "endMarkedContent") {
			markedContent.pop();
			continue;
		}
		const item = toRawTextItem(entry);
		if (!item) continue;
		const id = markedContent.at(-1);
		const style = content.styles?.[item.fontRef] as { ascent?: unknown; descent?: unknown } | undefined;
		const ascent = finiteNumber(style?.ascent);
		const descent = finiteNumber(style?.descent);
		const [a, b, , d] = item.transform;
		const geometryUncertain = Boolean(item.str.trim()) && (item.width <= 0 || a <= 0 || d <= 0 || Math.abs(b) > 0.01);
		items.push({
			...item,
			rawStart: offset,
			rawEnd: offset + item.str.length,
			...(id ? { markedContentId: id } : {}),
			...(ascent !== undefined && descent !== undefined ? { fontMetrics: { ascent, descent } } : {}),
			...(geometryUncertain ? { geometryUncertain } : {}),
		});
		offset += item.str.length;
	}
	return items;
}

function structureBlocks(value: unknown): PdfStructureBlock[] {
	const blocks: { role: string; contentIds: string[] }[] = [];
	const pending: { value: unknown; block?: (typeof blocks)[number]; depth: number }[] = [{ value, depth: 0 }];
	while (pending.length > 0) {
		const next = pending.pop();
		if (!next || !next.value || typeof next.value !== "object" || next.depth > 64) continue;
		const node = next.value as PdfStructureNode;
		const role = asString(node.role);
		let { block } = next;
		if (role && /^(?:P|H[1-6]?|LI|LBody|T[DH]|Caption)$/u.test(role)) {
			block = { role, contentIds: [] };
			blocks.push(block);
		}
		if (node.type === "content" && block && typeof node.id === "string") block.contentIds.push(node.id);
		if (!Array.isArray(node.children)) continue;
		for (let index = node.children.length - 1; index >= 0; index--) {
			pending.push({ value: node.children[index], depth: next.depth + 1, ...(block ? { block } : {}) });
		}
	}
	return blocks.filter((block) => block.contentIds.length > 0);
}

function toLinkAnnotations(value: unknown, pageNumber: number): RawLinkAnnotation[] {
	if (!Array.isArray(value)) return [];

	const links: RawLinkAnnotation[] = [];

	for (const entry of value) {
		if (typeof entry !== "object" || entry === null) continue;

		const annotation = entry as PdfAnnotationLike;
		if (annotation.subtype !== "Link") continue;

		const url = asString(annotation.url) ?? asString(annotation.unsafeUrl);
		const rect = Array.isArray(annotation.rect) ? annotation.rect : [];
		const [x1, y1, x2, y2] = rect;

		links.push({
			page: pageNumber,
			url,
			rect: [
				typeof x1 === "number" ? x1 : 0,
				typeof y1 === "number" ? y1 : 0,
				typeof x2 === "number" ? x2 : 0,
				typeof y2 === "number" ? y2 : 0,
			],
		});
	}

	return links;
}

/**
 * Reads font truth from the font object itself. `TextContent.styles[].fontFamily` reports a
 * synthesised CSS family ("sans-serif") rather than the embedded font, so it is never consulted.
 *
 * Every field is optional-tolerant: an adapter that cannot supply one leaves it null and the
 * checks that need it skip instead of firing on a guess.
 */
function toRawFont(ref: string, value: unknown): RawFont {
	if (typeof value !== "object" || value === null) {
		return {
			ref,
			name: null,
			isType3: false,
			isInvalid: false,
			missingFile: false,
			isMonospace: null,
			isSerif: null,
			vertical: null,
		};
	}

	const font = value as Record<string, unknown>;
	const fontMatrix = toMatrix(font.fontMatrix);

	return {
		ref,
		name: asString(font.name),
		isType3: asBoolean(font.isType3Font),
		isInvalid: asBoolean(font.isInvalidPDFjsFont),
		missingFile: asBoolean(font.missingFile),
		isMonospace: asNullableBoolean(font.isMonospace),
		isSerif: asNullableBoolean(font.isSerifFont),
		vertical: asNullableBoolean(font.vertical),
		...(typeof font._spaceWidth === "number" && Number.isFinite(font._spaceWidth)
			? { spaceWidth: font._spaceWidth }
			: {}),
		...(fontMatrix ? { fontMatrixScale: fontMatrix[0] } : {}),
	};
}

function toOperatorList(value: unknown): OperatorListLike | null {
	if (typeof value !== "object" || value === null) return null;

	const list = value as { fnArray?: unknown; argsArray?: unknown };
	const fnArray = list.fnArray;
	const argsArray = list.argsArray;

	if (!fnArray || typeof (fnArray as ArrayLike<number>).length !== "number") return null;
	if (!argsArray || typeof (argsArray as ArrayLike<unknown>).length !== "number") return null;

	return { fnArray: fnArray as ArrayLike<number>, argsArray: argsArray as ArrayLike<unknown> };
}

function pageBox(page: PdfPageLike): { width: number; height: number } {
	const view = Array.isArray(page.view) ? page.view : [];
	const [x0, y0, x1, y1] = view;

	if ([x0, y0, x1, y1].every((entry) => typeof entry === "number" && Number.isFinite(entry))) {
		return { width: Math.abs((x1 as number) - (x0 as number)), height: Math.abs((y1 as number) - (y0 as number)) };
	}

	// A4 in points — a last resort so ratios stay finite rather than dividing by zero.
	return { width: 595.28, height: 841.89 };
}

function readMetadata(raw: unknown): RawExtraction["metadata"] {
	const container = typeof raw === "object" && raw !== null ? (raw as { info?: unknown }) : {};
	const info =
		typeof container.info === "object" && container.info !== null ? (container.info as Record<string, unknown>) : {};

	return {
		producer: asString(info.Producer),
		creator: asString(info.Creator),
		title: asString(info.Title),
		author: asString(info.Author),
		language: asString(info.Language),
		pdfVersion: asString(info.PDFFormatVersion),
		isEncrypted: asString(info.EncryptFilterName) !== null,
		isXfa: asBoolean(info.IsXFAPresent),
		isCollection: asBoolean(info.IsCollectionPresent),
		isTagged: false,
		hasAcroForm: asBoolean(info.IsAcroFormPresent),
	};
}

async function withTimeout<T>(work: Promise<T>, budgetMs: number): Promise<T | null> {
	if (budgetMs <= 0) return null;

	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<null>((resolve) => {
		timer = setTimeout(() => resolve(null), budgetMs);
	});

	try {
		return await Promise.race([work, timeout]);
	} finally {
		if (timer !== undefined) clearTimeout(timer);
	}
}

/**
 * Two passes per page: text and annotations always, operators only while the budget holds.
 *
 * The operator pass is where the expensive facts live (image coverage, invisible text, real
 * font objects), and it is also the pass that can hang on a pathological file. When it is cut
 * short, `operators` stays null and the report says which checks it could not run.
 */
export async function harvestPdfDocument(document: PdfDocumentLike, options: HarvestOptions): Promise<RawExtraction> {
	const maxPages = options.maxPages ?? HARVEST_DEFAULTS.maxPages;
	const totalBudgetMs = options.operatorBudgetMs ?? HARVEST_DEFAULTS.operatorBudgetMs;
	const perPageBudgetMs = options.operatorBudgetPerPageMs ?? HARVEST_DEFAULTS.operatorBudgetPerPageMs;

	const pageCount = Math.max(0, document.numPages);
	const harvestedPageCount = Math.min(pageCount, maxPages);

	const throwIfAborted = () => {
		if (options.signal?.aborted) throw new HarvestAbortedError();
	};
	const reasons: string[] = [];
	const coverage: PageCoverage[] = [];

	const [metadataRaw, markInfoRaw] = await Promise.all([
		document.getMetadata().catch(() => {
			reasons.push("metadata-failed");
			return null;
		}),
		document.getMarkInfo?.().catch(() => null) ?? Promise.resolve(null),
	]);

	const metadata = readMetadata(metadataRaw);
	const markInfo =
		typeof markInfoRaw === "object" && markInfoRaw !== null ? (markInfoRaw as { Marked?: unknown }) : null;
	metadata.isTagged = asBoolean(markInfo?.Marked);

	const pages: RawPage[] = [];
	const links: RawLinkAnnotation[] = [];
	const fontRefs = new Set<string>();
	const fonts = new Map<string, RawFont>();

	const pending: { page: PdfPageLike; raw: RawPage; state: PageCoverage }[] = [];
	let operatorsSucceeded = false;

	try {
		for (let pageNumber = 1; pageNumber <= harvestedPageCount; pageNumber += 1) {
			throwIfAborted();
			options.onProgress?.({ phase: "text", page: pageNumber, pageCount: harvestedPageCount });

			let page: PdfPageLike;
			try {
				page = await document.getPage(pageNumber);
			} catch {
				throwIfAborted();
				coverage.push({ pageNumber, text: "failed", annotations: "failed", operators: "failed" });
				reasons.push(`page-${pageNumber}-failed`);
				continue;
			}
			const state: PageCoverage = { pageNumber, text: "complete", annotations: "complete", operators: "skipped" };
			coverage.push(state);
			try {
				const box = pageBox(page);

				const [textContent, annotations, structure] = await Promise.all([
					// Keep presentation ligatures intact until layout can decode their logical order.
					page.getTextContent({ disableNormalization: true, includeMarkedContent: true }).catch(() => {
						state.text = "failed";
						reasons.push(`page-${pageNumber}-text-failed`);
						return null;
					}),
					page.getAnnotations({ intent: "display" }).catch(() => {
						state.annotations = "failed";
						reasons.push(`page-${pageNumber}-annotations-failed`);
						return null;
					}),
					page.getStructTree
						? withTimeout(
								page.getStructTree().catch(() => null),
								perPageBudgetMs,
							)
						: null,
				]);
				throwIfAborted();

				const rawItems = (textContent as PdfTextContentLike | null)?.items;
				if (!Array.isArray(annotations) && state.annotations !== "failed") {
					state.annotations = "failed";
					reasons.push(`page-${pageNumber}-annotations-invalid`);
				}
				if (!Array.isArray(rawItems) && state.text !== "failed") {
					state.text = "failed";
					reasons.push(`page-${pageNumber}-text-invalid`);
				}
				let items: RawTextItem[] = [];

				if (Array.isArray(rawItems)) {
					items = textItems(textContent as PdfTextContentLike);
					for (const item of items) if (item.fontRef) fontRefs.add(item.fontRef);
					if (items.some((item) => item.geometryUncertain)) {
						state.text = "partial";
						reasons.push(`page-${pageNumber}-text-geometry-uncertain`);
					}
				}
				links.push(...toLinkAnnotations(annotations, pageNumber));
				const raw: RawPage = {
					pageNumber,
					width: box.width,
					height: box.height,
					rotation: typeof page.rotate === "number" ? page.rotate : 0,
					items,
					structure: structureBlocks(structure),
					operators: null,
				};
				pages.push(raw);
				pending.push({ page, raw, state });
			} finally {
				page.cleanup?.();
			}
		}

		let timedOut = false;
		const operatorStartedAt = Date.now();
		for (const { page, raw, state } of pending) {
			throwIfAborted();
			const pageNumber = raw.pageNumber;
			const remaining = Math.min(perPageBudgetMs, totalBudgetMs - (Date.now() - operatorStartedAt));
			if (timedOut || remaining <= 0) {
				raw.glyphFallback = timedOut ? "operator-timeout" : "operator-budget";
				reasons.push(`page-${pageNumber}-operators-skipped`);
				continue;
			}

			options.onProgress?.({ phase: "operators", page: pageNumber, pageCount: harvestedPageCount });
			const deadline = Date.now() + remaining;
			const response = await withTimeout(
				Promise.resolve()
					.then(() => page.getOperatorList())
					.then(
						(value) => ({ operators: toOperatorList(value) }),
						() => ({ operators: null }),
					),
				remaining,
			);
			throwIfAborted();
			const operators = response?.operators;
			if (!operators) {
				state.operators = "failed";
				timedOut = response === null;
				raw.glyphFallback = timedOut ? "operator-timeout" : "operator-failed";
				reasons.push(`page-${pageNumber}-operators-failed`);
				if (timedOut) {
					options.onOperatorTimeout?.();
					if (metadata.producer === "Forme" && raw.items.some((item) => item.dir === "rtl")) state.text = "partial";
				}
				continue;
			}

			if (operators.fnArray.length > PDF_GLYPH_OPERATION_LIMIT) {
				raw.glyphFallback = "glyph-limit";
				state.operators = "failed";
				reasons.push(`page-${pageNumber}-operators-limit`);
				continue;
			}
			state.operators = "complete";
			raw.operators = summarizePageOperators(operators, raw);
			operatorsSucceeded = true;
			for (let index = 0; index < operators.fnArray.length; index += 1) {
				if (operators.fnArray[index] !== PDF_OPS.setFont) continue;
				const args = operators.argsArray[index];
				if (Array.isArray(args) && typeof args[0] === "string") fontRefs.add(args[0]);
			}
			for (const ref of fontRefs) {
				if (fonts.has(ref)) continue;
				const resolved = readCommonObject(page.commonObjs, ref);
				if (resolved !== undefined) fonts.set(ref, toRawFont(ref, resolved));
			}
			const result = extractGlyphClusters(operators, fonts, pageNumber, { deadline });
			const oblique = result.clusters.some((glyph) => glyphBaselineDirection(glyph) === "oblique");
			const unmapped = /[\p{Co}\p{Cs}\uFFFD]/u;
			if (result.incomplete) raw.glyphFallback = "glyph-limit";
			else if (oblique && raw.items.some((item) => item.str.trim())) {
				raw.glyphFallback = "glyph-geometry";
				state.text = "partial";
			} else if (
				raw.items.some(({ str }) => /[\p{L}\p{Nd}]/u.test(str)) &&
				(!result.clusters.length ||
					(result.clusters.some(({ text }) => unmapped.test(text)) &&
						raw.items.every(({ str }) => !unmapped.test(str))))
			)
				raw.glyphFallback = "glyph-unavailable";
			else {
				raw.glyphs = result.clusters;
				const textGeometry = reasons.indexOf(`page-${pageNumber}-text-geometry-uncertain`);
				if (textGeometry >= 0 && result.clusters.some(({ text }) => /[\p{L}\p{Nd}]/u.test(text))) {
					state.text = "complete";
					reasons.splice(textGeometry, 1);
				}
			}

			if (
				!raw.glyphs &&
				metadata.producer === "Forme" &&
				raw.items.some((item) => item.dir === "rtl" && item.str.trim())
			) {
				raw.items = restoreFormatMarkGlyphs(raw.items, operators);
				if (raw.items.some((item) => item.glyphRecoveryUncertain)) {
					state.text = "partial";
					reasons.push(`page-${pageNumber}-glyph-recovery-ambiguous`);
				}
			}
		}
	} finally {
		for (const { page } of pending) page.cleanup?.();
	}

	return {
		coverage: { pages: coverage, reasons },
		version: 1,
		file: options.file,
		pageCount,
		truncated: pageCount > harvestedPageCount,
		pages,
		fonts: [...fonts.values()],
		links,
		metadata,
		operatorsAvailable: operatorsSucceeded,
	};
}

/** `commonObjs.get` throws for unresolved ids, so an unguarded read would take the whole run down. */
function readCommonObject(commonObjs: PdfCommonObjsLike, ref: string): unknown {
	try {
		if (commonObjs.has && !commonObjs.has(ref)) return undefined;
		return commonObjs.get(ref);
	} catch {
		return undefined;
	}
}
