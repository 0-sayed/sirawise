import type { RawExtraction } from "@reactive-resume/resume/ats-pdf";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { harvestPdfDocument, PDF_IMPORT_OPERATOR_PAGE_BUDGET_MS } from "@reactive-resume/resume/ats-pdf";

export type PdfImportWorkerInput = {
	kind: "resume-pdf-import";
	data: Uint8Array;
	file: RawExtraction["file"];
	operatorBudgetMs: number;
};

export const pdfImportWorkerUrl = import.meta.url;

export async function readPdf(input: PdfImportWorkerInput, signal?: AbortSignal) {
	const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
	signal?.throwIfAborted();
	const task = getDocument({ data: input.data, fontExtraProperties: true, useSystemFonts: false });
	const cancel = () => void task.destroy().catch(() => {});
	signal?.addEventListener("abort", cancel, { once: true });
	try {
		return await harvestPdfDocument(await task.promise, {
			file: input.file,
			operatorBudgetMs: input.operatorBudgetMs,
			...(signal ? { signal } : { operatorBudgetPerPageMs: PDF_IMPORT_OPERATOR_PAGE_BUDGET_MS }),
			onOperatorTimeout: cancel,
		});
	} finally {
		signal?.removeEventListener("abort", cancel);
		await task.destroy().catch(() => {});
	}
}

if (!isMainThread && workerData?.kind === "resume-pdf-import") {
	void readPdf(workerData as PdfImportWorkerInput).then(
		(raw) => parentPort?.postMessage(raw),
		(error: unknown) => {
			// An exception raised inside the worker is forwarded through its error event.
			queueMicrotask(() => {
				throw error;
			});
		},
	);
}
