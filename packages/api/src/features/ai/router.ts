import { ORPCError } from "@orpc/client";
import { AISDKError } from "ai";
import { flattenError, ZodError, z } from "zod";
import { operationStateSchema } from "@reactive-resume/schema/ai-operation";
import {
	operationRequestSchema,
	operationViewSchema,
	operationPreflightSchema,
	aiAvailabilitySchema,
	routeBindingSchema,
	sourceRevisionSchema,
} from "@reactive-resume/schema/ai-operation";
import { startUsageViewSchema } from "@reactive-resume/schema/ai-usage";
import { masterSectionSchema } from "@reactive-resume/schema/career-master";
import {
	reviewAnswerInputSchema,
	reviewDecisionInputSchema,
	reviewDecisionViewSchema,
	reviewEvidenceSchema,
	reviewQuestionDismissalSchema,
	reviewTargetSchema,
	reviewViewSchema,
} from "@reactive-resume/schema/resume/ai-review";
import { resumeDataSchema } from "@reactive-resume/schema/resume/data";
import { protectedProcedure } from "../../context";
import { aiRequestRateLimit } from "../../middleware/rate-limit";
import { aiProvidersService } from "../ai-providers/service";
import { atsReviewInputSchema, atsReviewOutputSchema } from "./ats-review";
import {
	getProcessingNotices,
	getProcessingStatus,
	processingAcceptanceSchema,
	processingConsentService,
	processingLocaleSchema,
	processingNoticeInputSchema,
	processingNoticeSchema,
	processingStatusSchema,
} from "./consent";
import { improveInputSchema, improveLine, improveOutputSchema } from "./improve";
import { operationService } from "./operations";
import { reportAiContent } from "./reports";
import { prepareReviewContinuation } from "./review-continuation";
import {
	decideReview,
	dismissReviewQuestion,
	getLatestResumeReview,
	getReview,
	listResumeReviews,
	resumeReviewKinds,
	recordReviewAnswer,
} from "./review-decisions";
import { createImportReviewSource, prepareResumeReview } from "./review-sources";
import { getAiAvailability } from "./route-policy";
import { fileInputSchema } from "./service";
import { usageService } from "./usage";
import { variantReviewRouter } from "./variant-router";

/**
 * Every AI procedure fails the same ways: no ENCRYPTION_SECRET, a bad base URL, the provider erroring (its cause kept
 * for upstream error reporters), or the model returning a shape that can't be used, named per procedure.
 */
function rethrowAiError(error: unknown, invalidStructure: string): never {
	if (error instanceof Error && error.message === "AI_CREDENTIAL_ENCRYPTION_UNAVAILABLE")
		throw new ORPCError("PRECONDITION_FAILED", {
			message: "AI providers are unavailable because ENCRYPTION_SECRET is not configured.",
		});
	if (error instanceof Error && error.message === "INVALID_AI_BASE_URL")
		throw new ORPCError("BAD_REQUEST", { message: "Invalid AI provider configuration." });
	if (error instanceof AISDKError)
		throw new ORPCError("BAD_GATEWAY", { message: "Could not reach the AI provider.", cause: error });
	if (error instanceof ZodError)
		throw new ORPCError("BAD_REQUEST", { message: invalidStructure, cause: flattenError(error) });
	throw error;
}

const aiErrors = {
	BAD_GATEWAY: { message: "The AI provider returned an error or is unreachable.", status: 502 },
	BAD_REQUEST: { message: "The AI returned an improperly formatted structure.", status: 400 },
} as const;

async function getRunnableProvider(userId: string, aiProviderId?: string) {
	const provider = aiProviderId
		? await aiProvidersService.getRunnableById({ id: aiProviderId, userId })
		: await aiProvidersService.getDefaultRunnable({ userId });

	if (!provider) throw new ORPCError("BAD_REQUEST", { message: "No tested AI provider is available." });

	return provider;
}

export const aiRouter = {
	variantReview: variantReviewRouter,
	review: {
		list: protectedProcedure
			.route({ method: "GET", path: "/ai/reviews", tags: ["AI"], operationId: "listResumeReviews" })
			.input(z.strictObject({ resumeId: z.string().min(1).max(200) }))
			.output(
				z.array(
					z.strictObject({
						operationId: z.string(),
						kind: z.enum(resumeReviewKinds),
						state: operationStateSchema,
						createdAt: z.iso.datetime(),
						failureCode: z.string().nullable(),
						stale: z.boolean(),
						continued: z.boolean(),
						continuationOf: z.string().nullable(),
						continuationAvailable: z.boolean(),
						hasResult: z.boolean(),
						pendingCount: z.number().int().nonnegative(),
						unansweredQuestionCount: z.number().int().nonnegative(),
						answeredCount: z.number().int().nonnegative(),
						acceptedCount: z.number().int().nonnegative(),
						rejectedCount: z.number().int().nonnegative(),
						targets: z.array(
							z.strictObject({ target: reviewTargetSchema, pendingCount: z.number().int().nonnegative() }),
						),
					}),
				),
			)
			.handler(({ context, input }) => listResumeReviews(context.user.id, input.resumeId)),
		continue: protectedProcedure
			.route({
				method: "POST",
				path: "/ai/reviews/{operationId}/continuation",
				tags: ["AI"],
				operationId: "prepareReviewContinuation",
			})
			.use(aiRequestRateLimit)
			.input(z.strictObject({ operationId: z.string().min(1).max(200), answerId: z.string().min(1).max(200) }))
			.output(z.strictObject({ sources: z.array(sourceRevisionSchema), parameters: z.record(z.string(), z.unknown()) }))
			.handler(({ context, input }) => prepareReviewContinuation(context.user.id, input.operationId, input.answerId)),
		latest: protectedProcedure
			.route({ method: "GET", path: "/ai/reviews/latest", tags: ["AI"], operationId: "latestResumeReview" })
			.input(z.strictObject({ resumeId: z.string().min(1).max(200) }))
			.output(z.string().nullable())
			.handler(({ context, input }) => getLatestResumeReview(context.user.id, input.resumeId)),
		prepare: protectedProcedure
			.route({ method: "POST", path: "/ai/reviews/prepare", tags: ["AI"], operationId: "prepareResumeReview" })
			.use(aiRequestRateLimit)
			.input(
				z.strictObject({
					resumeId: z.string().min(1).max(200),
					expectedUpdatedAt: z.iso.datetime(),
					targets: z.array(reviewTargetSchema).min(1).max(10),
				}),
			)
			.output(z.strictObject({ sources: z.array(sourceRevisionSchema), evidence: z.array(reviewEvidenceSchema) }))
			.handler(({ context, input }) => prepareResumeReview(context.user.id, input)),
		importSource: protectedProcedure
			.route({
				method: "POST",
				path: "/ai/reviews/import-sources",
				tags: ["AI"],
				operationId: "createImportReviewSource",
			})
			.use(aiRequestRateLimit)
			.input(
				z.strictObject({
					flowId: z.string().min(1).max(200),
					section: masterSectionSchema,
					text: z.string().min(1).max(128000),
					partial: z.boolean(),
					contactValues: z.array(z.string().max(1000)).max(100),
				}),
			)
			.output(z.strictObject({ source: sourceRevisionSchema, expiresAt: z.iso.datetime() }))
			.handler(({ context, input }) => createImportReviewSource(context.user.id, input)),
		get: protectedProcedure
			.route({ method: "GET", path: "/ai/reviews/{operationId}", tags: ["AI"], operationId: "getAiReview" })
			.input(z.strictObject({ operationId: z.string().min(1).max(200) }))
			.output(reviewViewSchema)
			.handler(({ context, input }) => getReview(context.user.id, input.operationId)),
		decide: protectedProcedure
			.route({
				method: "POST",
				path: "/ai/reviews/{operationId}/decisions",
				tags: ["AI"],
				operationId: "decideAiReview",
			})
			.use(aiRequestRateLimit)
			.input(reviewDecisionInputSchema)
			.output(reviewDecisionViewSchema)
			.handler(({ context, input }) => decideReview(context.user.id, input)),
		answer: protectedProcedure
			.route({
				method: "POST",
				path: "/ai/reviews/{operationId}/answers",
				tags: ["AI"],
				operationId: "answerAiReviewQuestion",
			})
			.use(aiRequestRateLimit)
			.input(reviewAnswerInputSchema)
			.output(reviewEvidenceSchema)
			.handler(({ context, input }) => recordReviewAnswer(context.user.id, input)),
		dismissQuestion: protectedProcedure
			.route({
				method: "POST",
				path: "/ai/reviews/{operationId}/question-dismissals",
				tags: ["AI"],
				operationId: "dismissAiReviewQuestion",
			})
			.use(aiRequestRateLimit)
			.input(reviewQuestionDismissalSchema)
			.output(z.void())
			.handler(({ context, input }) => dismissReviewQuestion(context.user.id, input)),
	},
	processing: {
		status: protectedProcedure
			.route({ method: "GET", path: "/ai/processing-consent", tags: ["AI"], operationId: "aiProcessingConsentStatus" })
			.input(z.strictObject({ locale: processingLocaleSchema }))
			.output(processingStatusSchema)
			.handler(({ context, input }) => getProcessingStatus(context.user.id, input.locale)),
		notices: protectedProcedure
			.route({ method: "GET", path: "/ai/processing-notices", tags: ["AI"], operationId: "aiProcessingNotices" })
			.input(processingNoticeInputSchema)
			.output(z.array(processingNoticeSchema))
			.handler(({ context, input }) => getProcessingNotices(context.user.id, input)),
		grant: protectedProcedure
			.route({ method: "POST", path: "/ai/processing-consent", tags: ["AI"], operationId: "grantAiProcessingConsent" })
			.input(processingAcceptanceSchema)
			.output(z.strictObject({ id: z.string() }))
			.handler(({ context, input }) => processingConsentService.grant(context.user.id, input)),
		revoke: protectedProcedure
			.route({
				method: "POST",
				path: "/ai/processing-consent/revoke",
				tags: ["AI"],
				operationId: "revokeAiProcessingConsent",
			})
			.input(z.strictObject({ routeId: z.string().min(1).max(200).optional() }))
			.output(z.void())
			.handler(({ context, input }) => processingConsentService.revoke(context.user.id, input.routeId)),
	},
	availability: protectedProcedure
		.route({ method: "GET", path: "/ai/availability", tags: ["AI"], operationId: "aiAvailability" })
		.input(z.object({}).optional())
		.output(aiAvailabilitySchema)
		.handler(() => getAiAvailability()),
	usage: {
		get: protectedProcedure
			.route({ method: "GET", path: "/ai/usage", tags: ["AI"], operationId: "aiUsage" })
			.input(z.object({}).optional())
			.output(startUsageViewSchema)
			.handler(({ context }) => usageService.getStartUsage(context.user.id)),
	},
	operations: {
		retryTranslation: protectedProcedure
			.route({
				method: "POST",
				path: "/ai/operations/{id}/translation-retries",
				tags: ["AI"],
				operationId: "retryTranslationPart",
			})
			.use(aiRequestRateLimit)
			.input(
				z
					.strictObject({
						id: z.string().min(1).max(200),
						requestKey: z.string().min(1).max(200),
						scope: z.literal("failed_parts").optional(),
						partIndex: z.number().int().nonnegative().optional(),
						segmentId: z.string().min(1).max(200).optional(),
						execution: z
							.strictObject({ route: routeBindingSchema, consentVersion: z.string().min(1).max(200) })
							.optional(),
					})
					.refine(({ scope, partIndex, segmentId }) =>
						partIndex === undefined ? segmentId === undefined : scope === undefined,
					),
			)
			.output(operationViewSchema)
			.handler(({ context, input }) =>
				operationService.retryTranslation(
					context.user.id,
					input.id,
					input.requestKey,
					input.execution,
					input.partIndex === undefined ? input.scope : { partIndex: input.partIndex, segmentId: input.segmentId },
				),
			),
		preflight: protectedProcedure
			.route({ method: "POST", path: "/ai/operations/preflight", tags: ["AI"], operationId: "preflightAiOperation" })
			.use(aiRequestRateLimit)
			.input(operationRequestSchema)
			.output(operationPreflightSchema)
			.handler(({ context, input }) => operationService.preflight(context.user.id, input)),
		start: protectedProcedure
			.route({ method: "POST", path: "/ai/operations", tags: ["AI"], operationId: "startAiOperation" })
			.input(operationRequestSchema)
			.use(aiRequestRateLimit)
			.output(operationViewSchema)
			.handler(({ context, input }) => operationService.start(context.user.id, input)),
		get: protectedProcedure
			.route({ method: "GET", path: "/ai/operations/{id}", tags: ["AI"], operationId: "getAiOperation" })
			.input(z.strictObject({ id: z.string().min(1).max(200) }))
			.output(operationViewSchema)
			.handler(({ context, input }) => operationService.get(context.user.id, input.id)),
		cancel: protectedProcedure
			.route({ method: "POST", path: "/ai/operations/{id}/cancel", tags: ["AI"], operationId: "cancelAiOperation" })
			.input(z.strictObject({ id: z.string().min(1).max(200) }))
			.output(operationViewSchema)
			.handler(({ context, input }) => operationService.cancel(context.user.id, input.id)),
		result: protectedProcedure
			.route({ method: "GET", path: "/ai/operations/{id}/result", tags: ["AI"], operationId: "getAiOperationResult" })
			.input(z.strictObject({ id: z.string().min(1).max(200) }))
			.output(z.record(z.string(), z.unknown()))
			.handler(({ context, input }) => operationService.getResult(context.user.id, input.id)),
	},
	reportContent: reportAiContent,
	parsePdf: protectedProcedure
		.route({
			method: "POST",
			path: "/ai/parse-pdf",
			tags: ["AI"],
			operationId: "parseResumePdf",
			summary: "Parse a PDF file into resume data",
			description: "Unavailable: original CV attachments cannot be sent to a model. Use native PDF import and review.",
			successDescription: "The PDF was successfully parsed into structured resume data.",
		})
		.input(z.object({ aiProviderId: z.string().optional(), file: fileInputSchema }))
		.use(aiRequestRateLimit)
		.errors(aiErrors)
		.output(resumeDataSchema)
		.handler(() => {
			throw new ORPCError("FORBIDDEN", {
				message: "Attachment processing by AI is unavailable. Use native PDF import and review.",
			});
		}),

	parseDocx: protectedProcedure
		.route({
			method: "POST",
			path: "/ai/parse-docx",
			tags: ["AI"],
			operationId: "parseResumeDocx",
			summary: "Parse a DOCX file into resume data",
			description: "Word import is not available. Use native PDF import or manual entry.",
			successDescription: "The DOCX was successfully parsed into structured resume data.",
		})
		.input(
			z.object({
				aiProviderId: z.string().optional(),
				file: fileInputSchema,
				mediaType: z.enum([
					"application/msword",
					"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
				]),
			}),
		)
		.use(aiRequestRateLimit)
		.errors(aiErrors)
		.output(resumeDataSchema)
		.handler(() => {
			throw new ORPCError("FORBIDDEN", {
				message: "Attachment processing by AI is unavailable. Use native PDF import and review.",
			});
		}),

	atsReview: protectedProcedure
		.route({
			method: "POST",
			path: "/ai/ats-review",
			tags: ["AI"],
			operationId: "atsReview",
			summary: "Review extracted resume text",
			description:
				"Unavailable until approved consent, model routing and payload minimization are implemented in T005/T006.",
			successDescription: "Qualitative review returned successfully.",
		})
		.input(atsReviewInputSchema)
		.use(aiRequestRateLimit)
		.output(atsReviewOutputSchema)
		.errors(aiErrors)
		.handler(() => {
			throw new ORPCError("FORBIDDEN", { message: "AI writing review is not available." });
		}),

	improve: protectedProcedure
		.route({
			method: "POST",
			path: "/ai/improve",
			tags: ["AI"],
			operationId: "improveLine",
			summary: "Suggest a rewrite of one line",
			description:
				"Suggests a rewrite of one line of a resume or cover letter: a stronger verb, an added result, a shorter version, or the user's own request. Returns the new line, a short reason, and whether it states anything the input didn't, so the user can check it. Writes nothing. Requires authentication and AI credentials.",
			successDescription: "The suggested line.",
		})
		.input(improveInputSchema)
		.use(aiRequestRateLimit)
		.output(improveOutputSchema)
		.errors(aiErrors)
		.handler(async ({ context, input }) => {
			try {
				const provider = await getRunnableProvider(context.user.id, input.aiProviderId);

				return await improveLine({
					...input,
					provider: provider.provider,
					model: provider.model,
					apiKey: provider.apiKey,
					baseURL: provider.baseURL ?? "",
				});
			} catch (error) {
				rethrowAiError(error, "Invalid suggestion structure");
			}
		}),
};
