import type { DocxExtractResult } from "./docx-extract.worker";
import { DocxImportError } from "@reactive-resume/import/docx-zip";
import { MAX_UPLOAD_BYTES } from "@/features/ats-checker/extract-client";

export async function extractDocxParts(file: File, signal?: AbortSignal): Promise<Map<string, Uint8Array>> {
	signal?.throwIfAborted();
	if (file.size > MAX_UPLOAD_BYTES) throw new DocxImportError("limits");

	let worker: Worker | undefined;
	let done = false;
	let cleanup: (() => void) | undefined;
	try {
		return await new Promise<Map<string, Uint8Array>>((resolve, reject) => {
			const abort = () => reject(signal?.reason);
			const timeout = setTimeout(() => reject(new DocxImportError("unreadable")), 10_000);
			signal?.addEventListener("abort", abort, { once: true });
			cleanup = () => {
				clearTimeout(timeout);
				signal?.removeEventListener("abort", abort);
			};
			void file.arrayBuffer().then(
				(bytes) => {
					// Cancellation can arrive while the browser is reading the local file.
					if (done) return;
					try {
						worker = new Worker(new URL("./docx-extract.worker.ts", import.meta.url), { type: "module" });
						worker.onmessage = ({ data }: MessageEvent<DocxExtractResult>) => {
							if ("error" in data) reject(new DocxImportError(data.error));
							else resolve(data.parts);
						};
						worker.onerror = (event) => {
							event.preventDefault();
							reject(new DocxImportError("unreadable"));
						};
						worker.onmessageerror = () => reject(new DocxImportError("unreadable"));
						worker.postMessage(bytes, [bytes]);
					} catch {
						reject(new DocxImportError("unreadable"));
					}
				},
				() => reject(new DocxImportError("unreadable")),
			);
		});
	} finally {
		done = true;
		cleanup?.();
		worker?.terminate();
	}
}
