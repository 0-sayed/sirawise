import type { readPdfImport } from "@reactive-resume/import/pdf-lines";
import type { ImportReviewIssue } from "@reactive-resume/import/plain-text";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { parseJSONResume } from "@reactive-resume/import/json-resume";
import { parseReactiveResumeJSON } from "@reactive-resume/import/reactive-resume-json";
import { parseReactiveResumeV4JSON } from "@reactive-resume/import/reactive-resume-v4-json";
import { convertLegacyStylesheet, needsLegacyStyleConversion } from "@reactive-resume/pdf/semantic-legacy";
import { forEachDatedEntry } from "@reactive-resume/schema/resume/dates";

/** What a file holds, read from its bytes and shape rather than its extension or type. */
export type ImportKind =
	| "pdf"
	| "docx"
	| "linkedin"
	| "reactive-resume-json"
	| "reactive-resume-v4-json"
	| "json-resume-json"
	| "cover-letter-json";

type ResumeJsonKind = "reactive-resume-json" | "reactive-resume-v4-json" | "json-resume-json";

/** An import failure worded for the person importing. */
export class ImportError extends Error {}

type PdfImport = ReturnType<typeof readPdfImport>;

export class PdfReadError extends ImportError {
	readonly pageLimitNotice: string | undefined;

	constructor(
		readonly quality: PdfImport["quality"],
		readonly pages: PdfImport["pages"],
		pageLimit?: number,
		readonly pageCount?: number,
	) {
		super(
			quality.tier === "warn"
				? t({
						context: "onboarding.import.unreliable",
						message:
							"Some text could not be read reliably. Export a new PDF from the original document, or enter your information manually.",
					})
				: quality.reasons.some(({ code }) => code === "scan")
					? t({
							context: "onboarding.import.scan",
							message: "This PDF is a scan. Choose a PDF with selectable text or enter your information manually.",
						})
					: t({
							context: "onboarding.import.unreadable",
							message: "This PDF has no readable text. Choose another PDF or enter your information manually.",
						}),
		);
		if (pageLimit !== undefined)
			this.pageLimitNotice = t({
				context: "onboarding.import.pageLimit",
				message: `Only the first ${pageLimit} pages were read.`,
			});
	}
}

// Exports from before Semantic CSS carry legacy style rules, which nothing renders any more: they come in converted.
const withLegacyStylesConverted = (data: ResumeData): ResumeData =>
	needsLegacyStyleConversion(data.metadata)
		? { ...data, metadata: { ...data.metadata, stylesheet: convertLegacyStylesheet(data) } }
		: data;

export function detectJsonImportKind(parsed: unknown): ImportKind | null {
	if (!parsed || typeof parsed !== "object") return null;
	const data = parsed as Record<string, unknown>;
	// Account archives retain document metadata around the importable resume content.
	if (data.data && typeof data.data === "object" && !("sections" in data) && !("metadata" in data)) {
		return detectJsonImportKind(data.data);
	}

	// A saved cover letter exported from Reactive Resume.
	if (data.format === "reactive-resume-cover-letter") return "cover-letter-json";

	// JSON Resume standard: top-level `basics`, without Reactive Resume's `sections`/`metadata`.
	if ("basics" in data && !("sections" in data) && !("metadata" in data)) return "json-resume-json";

	// Reactive Resume exports carry `sections` + `metadata`. V4 stores layout as nested arrays, while the current
	// schema stores a layout object. Both versions can have `metadata.page`, so that key alone cannot distinguish them.
	if ("sections" in data || "metadata" in data) {
		const metadata = data.metadata as Record<string, unknown> | undefined;
		if (metadata && Array.isArray(metadata.layout)) return "reactive-resume-v4-json";
		if (metadata && !("page" in metadata)) return "reactive-resume-v4-json";
		return "reactive-resume-json";
	}

	return null;
}

/** Sniffs the format from magic bytes and JSON shape: several resume formats share the .json extension. */
export async function detectImportKind(file: File): Promise<ImportKind | null> {
	const name = file.name.toLowerCase();
	const mime = file.type;

	const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
	const isPdf = header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46; // "%PDF"
	const isZip = header[0] === 0x50 && header[1] === 0x4b && header[2] === 0x03 && header[3] === 0x04; // "PK\x03\x04"

	if (isPdf || mime === "application/pdf" || name.endsWith(".pdf")) return "pdf";
	if (mime === "application/msword" || name.endsWith(".doc")) {
		throw new ImportError(t`Legacy Word files aren't supported. Open the file in Word and save it as .docx first.`);
	}

	// Word documents are also ZIPs, so a bare "PK" header is ambiguous. LinkedIn's export is
	// only ever named with a .zip extension, so check that first and let it win the tie.
	if (name.endsWith(".zip") || mime === "application/zip") {
		const { unzipSync } = await import("fflate");
		let accountArchive = false;
		try {
			const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
				filter: (entry) => entry.name === "account.json",
			});
			accountArchive = "account.json" in files;
		} catch {
			// The LinkedIn reader reports malformed archives when the file is read.
		}
		if (accountArchive) {
			throw new ImportError(
				t`Extract this account archive, then import a JSON file from its resumes or letters folder.`,
			);
		}
		return "linkedin";
	}

	if (
		isZip ||
		mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
		name.endsWith(".docx")
	) {
		return "docx";
	}

	// JSON by type, extension or its first character: downloads and drag-outs can arrive without either.
	const start = new TextDecoder().decode(await file.slice(0, 64).arrayBuffer()).trimStart();
	if (mime === "application/json" || name.endsWith(".json") || start.startsWith("{")) {
		try {
			return detectJsonImportKind(JSON.parse(await file.text()));
		} catch {
			return null;
		}
	}

	return null;
}

export function parseResumeJson(text: string, kind: ResumeJsonKind): ResumeData {
	const parsed = JSON.parse(text);
	const data = parsed?.data && !parsed.sections && !parsed.metadata ? JSON.stringify(parsed.data) : text;
	if (kind === "reactive-resume-json") return withLegacyStylesConverted(parseReactiveResumeJSON(data));
	if (kind === "reactive-resume-v4-json") return parseReactiveResumeV4JSON(data);
	return parseJSONResume(data);
}

/** Native import never transmits the original attachment to a model. */
export async function readResumeFile(
	file: File,
	kind: Exclude<ImportKind, "cover-letter-json">,
	options: {
		aiAvailable: boolean;
		signal?: AbortSignal;
		onCoverage?: (
			value: Pick<PdfImport, "partial" | "pages" | "quality" | "flaggedPages"> & { pageCount: number },
		) => void;
		onRead?: (note: string) => void;
		onUncertain?: (issue: ImportReviewIssue) => void;
	},
): Promise<ResumeData> {
	if (kind === "reactive-resume-json" || kind === "reactive-resume-v4-json" || kind === "json-resume-json") {
		const text = await file.text();
		options.onRead?.(t`JSON read`);
		return parseResumeJson(text, kind);
	}

	if (kind === "linkedin") {
		const { parseLinkedInExport } = await import("@reactive-resume/import/linkedin");
		const bytes = new Uint8Array(await file.arrayBuffer());
		options.onRead?.(t`export opened`);
		return parseLinkedInExport(bytes);
	}

	if (kind === "docx")
		throw new ImportError(t`Word import is not available. Import a readable PDF or enter your information manually.`);

	const [{ extractPdfText }, { readPdfImport }] = await Promise.all([
		import("./pdf-text"),
		import("@reactive-resume/import/pdf-lines"),
	]);
	const extracted = await extractPdfText(file, options.signal);
	const { pageCount } = extracted;
	const { data, issues, partial, pages, quality, flaggedPages, pageLimit } = readPdfImport(extracted);
	if (!data) throw new PdfReadError(quality, pages, pageLimit, pageCount);
	options.onCoverage?.({ partial, pages, quality, flaggedPages, pageCount });
	for (const issue of issues) options.onUncertain?.(issue);
	options.onRead?.(t`text layer found`);
	return data;
}

/** What an import found: sections with content, their entries, and dates flagged for a look. */
export function summarizeImport(data: ResumeData) {
	const sections = [...Object.values(data.sections), ...data.customSections].filter(
		(section) => section.items.length > 0,
	);
	let flagged = 0;
	forEachDatedEntry(data, (entry) => {
		if (entry.dates?.raw) flagged++;
	});

	return {
		sections: sections.length + (data.summary.content.replace(/<[^>]*>/g, "").trim() ? 1 : 0),
		entries: sections.reduce((total, section) => total + section.items.length, 0),
		flagged,
	};
}
