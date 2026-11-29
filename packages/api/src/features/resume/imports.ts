import { call, ORPCError } from "@orpc/server";
import z from "zod";
import { PDF_IMPORT_OPERATOR_BUDGET_MS } from "@reactive-resume/resume/ats-pdf";
import { protectedProcedure } from "../../context";
import { storageUploadRateLimit } from "../../middleware/rate-limit";
import { crudRouter } from "./crud";

export const importResumeFile = protectedProcedure
	.route({
		method: "POST",
		path: "/resumes/file-imports",
		tags: ["Resumes"],
		operationId: "importResumeFile",
		summary: "Import a PDF, resume JSON or LinkedIn archive",
		description:
			"Multipart form with file and format fields. PDF imports read the text layer without AI. Original attachments cannot be processed by AI. Word import is unavailable.",
	})
	.input(
		z.object({
			file: z.file().max(10 * 1024 * 1024),
			format: z.enum(["REACTIVE_RESUME", "REACTIVE_RESUME_V4", "JSON_RESUME", "LINKEDIN", "PDF"]),
		}),
	)
	.output(z.string().describe("The imported resume ID."))
	.use(storageUploadRateLimit)
	.handler(async ({ input, context, signal }) => {
		let data;
		try {
			if (input.format === "PDF") {
				const [{ extractPdf }, { pdfImportText, readPdfImport }] = await Promise.all([
					import("./pdf-analysis"),
					import("@reactive-resume/import/pdf-lines"),
				]);
				const raw = await extractPdf(input.file, signal, PDF_IMPORT_OPERATOR_BUDGET_MS);
				const result = readPdfImport(pdfImportText(raw));
				if (result.quality.tier === "flag")
					throw new ORPCError("PDF_REVIEW_REQUIRED", {
						status: 422,
						message: "Review the imported PDF before saving.",
						data: {
							tier: result.quality.tier,
							reasons: result.quality.reasons,
							fields: result.issues.map((issue) => issue.field),
						},
					});
				if (!result.data)
					throw new ORPCError("BAD_REQUEST", {
						message: "The PDF text could not be read reliably.",
						data: { tier: result.quality.tier, reasons: result.quality.reasons },
					});
				data = result.data;
			} else if (input.format === "LINKEDIN") {
				const { parseLinkedInExport } = await import("@reactive-resume/import/linkedin");
				data = parseLinkedInExport(new Uint8Array(await input.file.arrayBuffer()));
			} else {
				const text = await input.file.text();
				if (input.format === "JSON_RESUME") {
					const { parseJSONResume } = await import("@reactive-resume/import/json-resume");
					data = parseJSONResume(text);
				} else if (input.format === "REACTIVE_RESUME_V4") {
					const { parseReactiveResumeV4JSON } = await import("@reactive-resume/import/reactive-resume-v4-json");
					data = parseReactiveResumeV4JSON(text);
				} else {
					const { parseReactiveResumeJSON } = await import("@reactive-resume/import/reactive-resume-json");
					data = parseReactiveResumeJSON(text);
				}
			}
			const { convertLegacyStylesheet, needsLegacyStyleConversion } =
				await import("@reactive-resume/pdf/semantic-legacy");
			if (needsLegacyStyleConversion(data.metadata)) data.metadata.stylesheet = convertLegacyStylesheet(data);
		} catch (error) {
			if (error instanceof ORPCError) throw error;
			throw new ORPCError("BAD_REQUEST", {
				message: "The file is not a valid resume in the selected format.",
				cause: error,
			});
		}
		return call(crudRouter.import, { data }, { context });
	});
