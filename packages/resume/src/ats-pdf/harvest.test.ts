import type { PdfDocumentLike, PdfPageLike } from "./harvest";
import { describe, expect, it, vi } from "vite-plus/test";
import { assessPdfImport } from "./coverage";
import { buildExtractedDocument } from "./extract";
import { harvestPdfDocument, PDF_IMPORT_OPERATOR_BUDGET_MS } from "./harvest";
import { PDF_OPS } from "./pdf-ops";

const FILE = { name: "resume.pdf", sizeBytes: 120_000, magicBytesOk: true };

it.each([
	{ name: "warns when all readable text is sideways", includeBody: false, tier: "warn" },
	{ name: "accepts sideways text with a readable page body", includeBody: true, tier: "accept" },
])("$name", async ({ includeBody, tier }) => {
	const bodyTransform = [10, 0, 0, 10, 100, 220];
	const page = makePage(1, {
		items: [
			{
				str: "Resume",
				width: 30,
				height: 10,
				fontName: "font",
				transform: [0, -10, 10, 0, 50, 200],
				hasEOL: true,
			},
			...(includeBody
				? [{ str: "Experience", width: 50, height: 10, fontName: "font", transform: bodyTransform, hasEOL: true }]
				: []),
		],
		fontObject: { name: "Example", fontMatrix: [0.001, 0, 0, 0.001, 0, 0] },
		operatorList: {
			fnArray: [
				PDF_OPS.beginText,
				PDF_OPS.setFont,
				PDF_OPS.setTextMatrix,
				PDF_OPS.showText,
				...(includeBody ? [PDF_OPS.setTextMatrix, PDF_OPS.showText] : []),
				PDF_OPS.endText,
			],
			argsArray: [
				[],
				["font", 10],
				[0, -1, 1, 0, 50, 200],
				[[{ unicode: "Resume", width: 3000 }]],
				...(includeBody ? [[1, 0, 0, 1, 100, 220], [[{ unicode: "Experience", width: 5000 }]]] : []),
				[],
			],
		},
	});
	const raw = await harvestPdfDocument(makeDocument([page]), {
		file: FILE,
		operatorBudgetMs: PDF_IMPORT_OPERATOR_BUDGET_MS,
	});
	const document = buildExtractedDocument(raw);
	expect(document.fullText).toContain("Resume");
	expect(assessPdfImport(raw, document)).toMatchObject({
		tier,
		reasons: includeBody ? [] : [{ code: "ambiguous-order", page: 1 }],
	});
});

type PageOptions = {
	items?: unknown[];
	operatorList?: unknown;
	operatorDelayMs?: number;
	fontObject?: unknown;
	rotate?: number;
};

function makePage(pageNumber: number, options: PageOptions = {}): PdfPageLike {
	return {
		pageNumber,
		rotate: options.rotate ?? 0,
		view: [0, 0, 595.28, 841.89],
		commonObjs: {
			has: () => options.fontObject !== undefined,
			get: () => options.fontObject,
		},
		getTextContent: vi.fn(async () => ({
			items: options.items ?? [
				{
					str: "Ada Lovelace",
					transform: [10, 0, 0, 10, 56, 780],
					width: 60,
					height: 10,
					fontName: "g_d0_f1",
					hasEOL: true,
				},
			],
		})),
		getAnnotations: vi.fn(async () => []),
		getOperatorList: vi.fn(async () => {
			if (options.operatorDelayMs) await new Promise((resolve) => setTimeout(resolve, options.operatorDelayMs));
			return options.operatorList ?? { fnArray: [], argsArray: [] };
		}),
		cleanup: vi.fn(),
	};
}

function makeDocument(pages: PdfPageLike[]): PdfDocumentLike {
	return {
		numPages: pages.length,
		getPage: async (pageNumber) => pages[pageNumber - 1] as PdfPageLike,
		getMetadata: async () => ({ info: { Producer: "Test", Language: "en-GB" } }),
		getMarkInfo: async () => ({ Marked: true }),
	};
}

describe("harvestPdfDocument", () => {
	it.each([null, {}, "invalid"])("does not mark malformed annotation evidence complete: %s", async (annotations) => {
		const page = makePage(1);
		page.getAnnotations = async () => annotations;
		const raw = await harvestPdfDocument(makeDocument([page]), { file: FILE });
		expect(raw.coverage?.pages[0]?.annotations).toBe("failed");
		expect(raw.coverage?.reasons).toContain("page-1-annotations-invalid");
	});
	it("preserves per-page text, annotation and operator failures", async () => {
		const first = makePage(1);
		const second = makePage(2);
		second.getTextContent = async () => {
			throw new Error("text unavailable");
		};
		second.getAnnotations = async () => {
			throw new Error("annotations unavailable");
		};
		second.getOperatorList = async () => {
			throw new Error("operators unavailable");
		};
		const raw = await harvestPdfDocument(makeDocument([first, second]), { file: FILE });
		expect(raw.coverage?.pages).toEqual([
			{ pageNumber: 1, text: "complete", annotations: "complete", operators: "complete" },
			{ pageNumber: 2, text: "failed", annotations: "failed", operators: "failed" },
		]);
		expect(raw.coverage?.reasons).toContain("page-2-text-failed");
	});
	it("preserves RTL direction evidence without modifying the string", async () => {
		const raw = await harvestPdfDocument(
			makeDocument([
				makePage(1, {
					items: [
						{ str: "أحمد", dir: "rtl", transform: [10, 0, 0, 10, 56, 780], width: 40, height: 10, fontName: "arabic" },
					],
				}),
			]),
			{ file: FILE },
		);
		expect(raw.pages[0]?.items[0]).toMatchObject({ str: "أحمد", dir: "rtl" });
	});
	it("harvests text, metadata and fonts into plain JSON", async () => {
		const raw = await harvestPdfDocument(
			makeDocument([makePage(1, { fontObject: { name: "AAAAAA+Inter", isType3Font: false } })]),
			{ file: FILE },
		);

		expect(raw.pages).toHaveLength(1);
		expect(raw.pages[0]?.items[0]?.str).toBe("Ada Lovelace");
		expect(raw.pages[0]?.width).toBeCloseTo(595.28, 2);
		expect(raw.metadata.language).toBe("en-GB");
		expect(raw.metadata.isTagged).toBe(true);
		expect(raw.fonts[0]?.name).toBe("AAAAAA+Inter");
		expect(JSON.parse(JSON.stringify(raw))).toEqual(raw);
	});

	it("stops at the page ceiling and says so", async () => {
		const pages = Array.from({ length: 5 }, (_, index) => makePage(index + 1));
		const raw = await harvestPdfDocument(makeDocument(pages), { file: FILE, maxPages: 2 });

		expect(raw.pages).toHaveLength(2);
		expect(raw.pageCount).toBe(5);
		expect(raw.truncated).toBe(true);
	});

	it("leaves operators null when the page blows its budget", async () => {
		const page = makePage(1, { operatorDelayMs: 50 });
		const raw = await harvestPdfDocument(makeDocument([page]), {
			file: FILE,
			operatorBudgetPerPageMs: 5,
		});

		expect(raw.pages[0]?.operators).toBeNull();
		expect(raw.operatorsAvailable).toBe(false);
	});

	it("summarises the operator list when it arrives in time", async () => {
		const page = makePage(1, {
			operatorList: {
				fnArray: [PDF_OPS.setTextRenderingMode, PDF_OPS.showText],
				argsArray: [[3], [[]]],
			},
		});

		const raw = await harvestPdfDocument(makeDocument([page]), { file: FILE });

		expect(raw.pages[0]?.operators?.invisibleTextItems).toBe(1);
		expect(raw.operatorsAvailable).toBe(true);
	});

	it("drops text items the reader could not describe rather than throwing", async () => {
		const raw = await harvestPdfDocument(
			makeDocument([
				makePage(1, {
					items: [{ type: "beginMarkedContent" }, { str: 42 }, { str: "ok", transform: [10, 0, 0, 10, 0, 0] }],
				}),
			]),
			{ file: FILE },
		);

		expect(raw.pages[0]?.items.map((item) => item.str)).toEqual(["ok"]);
	});

	it("tolerates a font object the reader refuses to resolve", async () => {
		const page = makePage(1);
		page.commonObjs = {
			get: () => {
				throw new Error("not resolved");
			},
		};

		const raw = await harvestPdfDocument(makeDocument([page]), { file: FILE });
		expect(raw.fonts).toEqual([]);
	});
});

it("propagates cancellation when the last getPage rejects", async () => {
	const controller = new AbortController();
	const document = makeDocument([makePage(1)]);
	document.getPage = async () => {
		controller.abort();
		throw new Error("page destroyed");
	};
	await expect(harvestPdfDocument(document, { file: FILE, signal: controller.signal })).rejects.toMatchObject({
		name: "HarvestAbortedError",
	});
});

it("binds marked content and font metrics to unmodified reader strings", async () => {
	const text = "نواف السهلي";
	const page = {
		...makePage(1),
		getTextContent: vi.fn(async () => ({
			items: [
				{ type: "beginMarkedContentProps", id: "p0" },
				{ str: text, transform: [10, 0, 0, 10, 20, 40], width: 60, height: 10, fontName: "f", dir: "rtl" },
				{ type: "endMarkedContent" },
			],
			styles: { f: { ascent: 0.85, descent: -0.2 } },
		})),
		getStructTree: async () => ({
			role: "Document",
			children: [{ role: "P", children: [{ type: "content", id: "p0" }] }],
		}),
	};
	const raw = await harvestPdfDocument(makeDocument([page]), {
		file: FILE,
		operatorBudgetMs: PDF_IMPORT_OPERATOR_BUDGET_MS,
	});
	expect(page.getTextContent).toHaveBeenCalledWith({ disableNormalization: true, includeMarkedContent: true });
	expect(page.getOperatorList).toHaveBeenCalledTimes(1);
	expect(raw.pages[0]?.structure).toContainEqual(expect.objectContaining({ role: "P", contentIds: ["p0"] }));
	expect(raw.pages[0]?.items[0]).toMatchObject({
		str: text,
		markedContentId: "p0",
		rawStart: 0,
		rawEnd: text.length,
		fontMetrics: { ascent: 0.85, descent: -0.2 },
	});
});

it("keeps measurable text without a structure tree and retains unmeasurable text", async () => {
	const page = makePage(1, { items: [{ str: "Readable", width: 40, height: 10 }] });
	const raw = await harvestPdfDocument(makeDocument([page]), { file: FILE });
	expect(raw.pages[0]?.structure).toEqual([]);
	expect(raw.pages[0]?.items[0]).toMatchObject({ str: "Readable", geometryUncertain: true });
	expect(raw.coverage?.pages[0]?.text).toBe("partial");
});

it("keeps readable Forme text on glyph timeout and shares the operator request", async () => {
	const page = makePage(1, {
		items: [{ str: "مهندس", dir: "rtl", transform: [10, 0, 0, 10, 20, 40], width: 60, height: 10 }],
		operatorDelayMs: 50,
	});
	const document = makeDocument([page]);
	document.getMetadata = async () => ({ info: { Producer: "Forme" } });
	const raw = await harvestPdfDocument(document, { file: FILE, operatorBudgetPerPageMs: 5 });
	expect(page.getOperatorList).toHaveBeenCalledTimes(1);
	expect(raw.pages[0]?.items[0]?.str).toBe("مهندس");
	expect(raw.coverage?.pages[0]?.text).toBe("partial");
});

it("keeps readable text when the glyph layer has an unmapped character", async () => {
	const page = makePage(1, {
		fontObject: { name: "Example", fontMatrix: [0.001, 0, 0, 0.001, 0, 0] },
		operatorList: {
			fnArray: [PDF_OPS.beginText, PDF_OPS.setFont, PDF_OPS.setTextMatrix, PDF_OPS.showText, PDF_OPS.endText],
			argsArray: [[], ["g_d0_f1", 10], [1, 0, 0, 1, 56, 780], [[{ unicode: "\uFFFD", width: 550 }]], []],
		},
	});

	const raw = await harvestPdfDocument(makeDocument([page]), { file: FILE });
	expect(raw.pages[0]?.items[0]?.str).toBe("Ada Lovelace");
	expect(raw.pages[0]?.glyphs).toBeUndefined();
	expect(raw.pages[0]?.glyphFallback).toBe("glyph-unavailable");
});

it("retains all item pages and stops requesting operators after a timeout", async () => {
	const first = makePage(1, { operatorDelayMs: 50 });
	const second = makePage(2);
	const stop = vi.fn();
	const raw = await harvestPdfDocument(makeDocument([first, second]), {
		file: FILE,
		operatorBudgetMs: PDF_IMPORT_OPERATOR_BUDGET_MS,
		operatorBudgetPerPageMs: 5,
		onOperatorTimeout: stop,
	});
	expect(stop).toHaveBeenCalledTimes(1);
	expect(first.getOperatorList).toHaveBeenCalledTimes(1);
	expect(second.getOperatorList).not.toHaveBeenCalled();
	expect(raw.pages.map((page) => page.items[0]?.str)).toEqual(["Ada Lovelace", "Ada Lovelace"]);
	expect(raw.pages.map((page) => page.glyphFallback)).toEqual(["operator-timeout", "operator-timeout"]);
});
