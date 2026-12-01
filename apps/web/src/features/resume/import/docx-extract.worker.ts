import { DocxImportError, readDocxZip, type DocxImportCode } from "@reactive-resume/import/docx-zip";

export type DocxExtractResult = { parts: Map<string, Uint8Array<ArrayBuffer>> } | { error: DocxImportCode };

self.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
	try {
		const parts = readDocxZip(new Uint8Array(data));
		const transfers = [...parts.values()].map((part) => part.buffer);
		self.postMessage({ parts }, { transfer: transfers });
	} catch (error) {
		self.postMessage({ error: error instanceof DocxImportError ? error.code : "invalid" });
	}
};
