import type { ExtractedDocument, PdfAnalysisCoverage, PdfCheckResult, RawExtraction, RawPage } from "./types";
import { importLineDefects } from "./analyze/text-quality";
import { buildExtractedDocument } from "./extract";
import { THRESHOLDS } from "./rules/thresholds";

type ImportReasonCode =
	| NonNullable<RawPage["glyphFallback"]>
	| "unmapped"
	| "detached-mark"
	| "suspect-spacing"
	| "ambiguous-order"
	| "partial-text"
	| "scan"
	| "no-readable-text"
	| "missing-pages";
type ImportReason = { code: ImportReasonCode; page: number; lineId?: string };

export function assessPdfImport(raw: RawExtraction, document: ExtractedDocument) {
	const coverage = pdfTextCoverage(raw, document);
	const pages = raw.pages.map((page) => {
		const lines = document.pages.find((entry) => entry.pageNumber === page.pageNumber)?.lines ?? [];
		const reasons: ImportReason[] = [];
		const add = (code: ImportReasonCode, lineId?: string) =>
			reasons.push({ code, page: page.pageNumber, ...(lineId ? { lineId } : {}) });
		let unmapped = 0;
		let invalidControls = 0;
		let usable = 0;
		let hasHorizontalText = false;
		for (const [index, { logical, spans, text, rotatedBox }] of lines.entries()) {
			const defects = importLineDefects(text);
			const lineId = logical?.id ?? `${page.pageNumber}:${index}`;
			unmapped += defects.unmapped;
			invalidControls += defects.invalidControls;
			const readableCharacters = (text.match(/[\p{L}\p{Nd}]/gu) ?? []).length;
			usable += readableCharacters;
			hasHorizontalText ||= readableCharacters > 0 && !rotatedBox;
			if (
				defects.unmapped ||
				spans.some((span) => span.glyph?.uncertain || span.attachedMarks?.some((mark) => mark.uncertain))
			)
				add("unmapped", lineId);
			if (defects.detachedMark) add("detached-mark", lineId);
			if (defects.runOn) add("suspect-spacing", lineId);
			if (logical?.recovery === "ambiguous") add("ambiguous-order", lineId);
		}
		let score = 100;
		if ((page.operators?.imageAreaRatio ?? 0) >= THRESHOLDS.images.scanCoverageRatio && usable < 24) {
			score = 34;
			add("scan");
		} else if (unmapped && (usable === 0 || unmapped >= usable)) {
			score = 34;
		} else if (!usable && lines.length) {
			score = 34;
			add("no-readable-text");
		} else {
			if (page.glyphFallback && usable) add(page.glyphFallback);
			if (usable && !hasHorizontalText && !reasons.some(({ code }) => code === "ambiguous-order")) {
				add("ambiguous-order");
			}
			if (
				coverage.pages.some((entry) => entry.pageNumber === page.pageNumber && entry.text !== "complete") &&
				!reasons.some((reason) => reason.code === "ambiguous-order")
			)
				add("partial-text");
			if (reasons.length) score = 84;
			if (
				reasons.some(({ code }) => code === "ambiguous-order" || code === "partial-text") ||
				unmapped >= 3 ||
				invalidControls > 0 ||
				reasons.filter(({ code }) => code === "suspect-spacing" || code === "detached-mark").length >= 3
			)
				score = 64;
		}
		return { page: page.pageNumber, score, usable, reasons };
	});
	const reasons = pages.flatMap((page) => page.reasons);
	const missing = raw.truncated || new Set(raw.pages.map((page) => page.pageNumber)).size !== raw.pageCount;
	const hasUsable = pages.some((page) => page.score > 34 && page.usable > 0);
	const worst = pages.reduce((score, page) => Math.min(score, page.score), 100);
	if (missing) reasons.push({ code: "missing-pages", page: 0 });
	if (!hasUsable && !reasons.some(({ code }) => code === "scan")) reasons.push({ code: "no-readable-text", page: 0 });
	const tier: "accept" | "flag" | "warn" | "reject" = !hasUsable
		? "reject"
		: missing || worst <= 64
			? "warn"
			: worst <= 84
				? "flag"
				: "accept";
	return { tier, pages: pages.map(({ page, score, reasons }) => ({ page, score, reasons })), reasons };
}

export function pdfTextCoverage(raw: RawExtraction, document: ExtractedDocument) {
	const ambiguous = new Set(
		document.pages
			.filter((page) => page.lines.some((line) => line.logical?.recovery === "ambiguous"))
			.map((page) => page.pageNumber),
	);
	const pages = (raw.coverage?.pages ?? []).map((page) =>
		page.text === "complete" && ambiguous.has(page.pageNumber) ? { ...page, text: "partial" as const } : page,
	);
	return {
		pages,
		partial: raw.truncated || pages.some((page) => page.text !== "complete") || ambiguous.size > 0,
		reasons: [...ambiguous].map((pageNumber) => `page-${pageNumber}-text-order-ambiguous`),
	};
}

/** Coverage is independent of score: no findings never proves every check ran. */
export function summarizePdfCoverage(
	raw: RawExtraction,
	checks: readonly PdfCheckResult[],
	document = buildExtractedDocument(raw),
): PdfAnalysisCoverage {
	const textCoverage = pdfTextCoverage(raw, document);
	const reasons = [...(raw.coverage?.reasons ?? []), ...textCoverage.reasons];
	if (!raw.coverage) reasons.push("coverage-unknown");
	if (raw.truncated) reasons.push("pages-truncated");
	const pages = textCoverage.pages;
	const validPages = (values: readonly { pageNumber: number }[]) =>
		values.length === raw.pageCount &&
		new Set(values.map((page) => page.pageNumber)).size === raw.pageCount &&
		values.every(
			(page) => Number.isInteger(page.pageNumber) && page.pageNumber >= 1 && page.pageNumber <= raw.pageCount,
		);
	if (!validPages(pages) || !validPages(raw.pages)) reasons.push("pages-missing");
	for (const page of pages)
		for (const key of ["text", "annotations", "operators"] as const)
			if (page[key] !== "complete") reasons.push(`page-${page.pageNumber}-${key}-${page[key]}`);
	for (const check of checks)
		if (
			check.status === "skip" &&
			(check.skipReason === "execution-failed" ||
				check.skipReason === "no-operators" ||
				check.skipReason === "encrypted")
		)
			reasons.push(`check-${check.code}-${check.skipReason}`);
	const unique = [...new Set(reasons)];
	const readablePages = new Set(
		raw.pages
			.filter((page) => page.items.some((item) => (item.glyphText ?? item.str).trim()))
			.map((page) => page.pageNumber),
	);
	const hasText = readablePages.size > 0;
	const noSuccessfulText =
		!!raw.coverage &&
		!pages.some((page) => page.text === "complete" || (page.text === "partial" && readablePages.has(page.pageNumber)));
	return {
		status: !hasText || noSuccessfulText ? "failed" : unique.length ? "partial" : "complete",
		reasons: !hasText ? [...unique, "no-usable-text"] : unique,
	};
}
