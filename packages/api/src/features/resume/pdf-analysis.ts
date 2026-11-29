import type { PdfImportWorkerInput } from "./pdf-import-worker";
import type { RawExtraction } from "@reactive-resume/resume/ats-pdf";
import { Worker } from "node:worker_threads";
import { ORPCError } from "@orpc/server";
import { PDF_IMPORT_OPERATOR_BUDGET_MS } from "@reactive-resume/resume/ats-pdf";

/** Server adapter for the same bounded extraction used by the browser's checker and importer. */
export async function extractPdf(file: File, signal?: AbortSignal, operatorBudgetMs = 30_000) {
	if (file.size > 25_000_000) throw new ORPCError("BAD_REQUEST", { message: "Provide a PDF no larger than 25 MB." });

	const timeout = AbortSignal.timeout(45_000);
	const aborted = signal ? AbortSignal.any([signal, timeout]) : timeout;
	try {
		aborted.throwIfAborted();
		const data = new Uint8Array(await file.arrayBuffer());
		if (![0x25, 0x50, 0x44, 0x46].every((byte, index) => data[index] === byte)) {
			throw new Error("Invalid PDF signature.");
		}
		const { pdfImportWorkerUrl, readPdf } = await import("./pdf-import-worker");
		aborted.throwIfAborted();
		const input: PdfImportWorkerInput = {
			kind: "resume-pdf-import",
			data,
			file: { name: file.name, sizeBytes: file.size, magicBytesOk: true },
			operatorBudgetMs,
		};
		if (operatorBudgetMs !== PDF_IMPORT_OPERATOR_BUDGET_MS) return await readPdf(input, aborted);

		const url = new URL(pdfImportWorkerUrl);
		const worker = new Worker(url, {
			workerData: input,
			transferList: [data.buffer],
			execArgv: url.pathname.endsWith(".ts") ? ["--import", import.meta.resolve("tsx")] : [],
		});
		const cancel = () => void worker.terminate();
		aborted.addEventListener("abort", cancel, { once: true });
		try {
			return await new Promise<RawExtraction>((resolve, reject) => {
				worker.once("message", (raw: RawExtraction) => resolve(raw));
				worker.once("error", reject);
				worker.once("exit", (code) => reject(aborted.reason ?? new Error(`PDF worker exited with code ${code}.`)));
			});
		} finally {
			aborted.removeEventListener("abort", cancel);
			await worker.terminate();
		}
	} catch (cause) {
		throw new ORPCError("BAD_REQUEST", {
			message: "The PDF could not be read. Use an unencrypted PDF with a readable text layer.",
			cause,
		});
	}
}
