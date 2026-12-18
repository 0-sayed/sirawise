import type { PreviewPageSize } from "../preview/preview.shared.utils";
import type { ImportReviewIssue } from "@reactive-resume/import/plain-text";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { normalizeImportedText } from "@reactive-resume/import/normalize";
import { Button } from "@reactive-resume/ui/components/button";
import { SectionCard, SectionCardHeader } from "@reactive-resume/ui/components/section-card";
import { cn } from "@reactive-resume/utils/style";
import { PdfCanvasDocument, PdfCanvasPage } from "../preview/pdf-canvas";
import { DEFAULT_PDF_PAGE_SIZE } from "../preview/preview.shared.utils";

type PdfSource = {
	kind: "pdf";
	file: File;
	page: number;
	onPage: (page: number) => void;
	highlighted: boolean;
	onConfirmPage?: (() => void) | undefined;
};
type WordSource = { kind: "docx"; fileName: string; text: string; issue?: ImportReviewIssue | undefined };

const normalizeQuote = (text: string) => normalizeImportedText(text).replace(/\s+/gu, " ").trim();

export function SourcePreview(props: PdfSource | WordSource) {
	if (props.kind === "pdf") return <PdfSourcePreview {...props} />;
	const lines = props.text.split("\n");
	const quote = normalizeQuote(props.issue?.source ?? "");
	const range = props.issue?.sourceLines;
	const start = range?.start ?? 0;
	const normalizedLines = quote ? lines.slice(start, range?.end).map(normalizeQuote) : [];
	const exact = normalizedLines.findIndex((line) => line.includes(quote));
	// The parser can combine separate original lines into one issue quote.
	const fragments = quote.split(" | ").filter(Boolean);
	const matches =
		exact >= 0
			? [start + exact]
			: normalizedLines.flatMap((line, index) =>
					fragments.some((fragment) => line.includes(fragment)) ? [start + index] : [],
				);
	const firstMatch = matches[0] ?? range?.start;
	return (
		<SectionCard aria-label={t`Original Word document`}>
			<SectionCardHeader>
				<h2
					className="type-section"
					data-import-source-target={firstMatch === undefined ? "" : undefined}
					tabIndex={firstMatch === undefined ? -1 : undefined}
				>
					<Trans>Original Word document</Trans>
				</h2>
			</SectionCardHeader>
			<p className="type-meta wrap-anywhere text-ink-3" dir="auto">
				{props.fileName}
			</p>
			<p className="type-meta text-ink-3">
				<Trans>Extracted text. Word layout and images are not shown.</Trans>
			</p>
			<div className="grid gap-2" role="region" aria-label={t`Extracted text`}>
				{lines.map((line, index) => (
					<p
						key={index}
						className="type-body wrap-anywhere whitespace-pre-wrap"
						dir="auto"
						data-import-source-target={index === firstMatch ? "" : undefined}
						tabIndex={index === firstMatch ? -1 : undefined}
					>
						{matches.includes(index) ? (
							<mark className="bg-accent-soft text-accent-text">{line}</mark>
						) : (
							line || "\u00a0"
						)}
					</p>
				))}
			</div>
		</SectionCard>
	);
}

function PdfSourcePreview({ file, page, onPage, highlighted, onConfirmPage }: PdfSource) {
	const host = useRef<HTMLDivElement>(null);
	const [width, setWidth] = useState(0);
	const [total, setTotal] = useState(0);
	const [renderedPage, setRenderedPage] = useState<number>();
	const [size, setSize] = useState<PreviewPageSize>(DEFAULT_PDF_PAGE_SIZE);
	useEffect(() => {
		const node = host.current;
		if (!node) return;
		const observer = new ResizeObserver(([entry]) => {
			if (entry) setWidth(entry.contentRect.width);
		});
		observer.observe(node);
		return () => observer.disconnect();
	}, []);
	return (
		<SectionCard aria-label={t`Original PDF`}>
			<SectionCardHeader>
				<h2 className="type-section">
					<Trans>Original PDF</Trans>
				</h2>
			</SectionCardHeader>
			<p className="type-meta wrap-anywhere text-ink-3" dir="auto">
				{file.name}
			</p>
			<div
				className="flex scroll-mt-4 flex-wrap items-center justify-between gap-2"
				data-import-source-target={onConfirmPage ? "" : undefined}
				tabIndex={onConfirmPage ? -1 : undefined}
			>
				<Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
					<Trans>Previous page</Trans>
				</Button>
				<p className="type-meta" aria-live="polite">
					<Trans>
						Page {page} of {total}
					</Trans>
				</p>
				<Button variant="secondary" disabled={page >= total} onClick={() => onPage(page + 1)}>
					<Trans>Next page</Trans>
				</Button>
				{onConfirmPage && (
					<Button variant="secondary" disabled={renderedPage !== page} onClick={onConfirmPage}>
						<Trans context="review.import.confirmPage">Confirm page reviewed</Trans>
					</Button>
				)}
			</div>
			<div
				ref={host}
				role="region"
				aria-label={t`PDF preview`}
				data-import-source-target={onConfirmPage ? undefined : ""}
				tabIndex={-1}
				className={cn("min-w-0 scroll-mt-4 overflow-hidden", highlighted && "outline-2 outline-accent")}
			>
				<PdfCanvasDocument file={file} onLoadSuccess={(document) => setTotal(document.numPages)}>
					{(document) => (
						<PdfCanvasPage
							document={document}
							pageNumber={page}
							totalPages={total}
							pageScale={width ? width / size.width : 1}
							pageSize={size}
							onLoadSuccess={(_page, size) => setSize(size)}
							onRenderSuccess={() => setRenderedPage(page)}
							showPageNumbers={false}
						/>
					)}
				</PdfCanvasDocument>
			</div>
		</SectionCard>
	);
}
