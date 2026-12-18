import type { ImportReviewIssue } from "@reactive-resume/import/plain-text";
import z from "zod";
import { sourceRevisionSchema } from "@reactive-resume/schema/ai-operation";
import { masterFactSchema } from "@reactive-resume/schema/career-master";
import { reviewResultSchema } from "@reactive-resume/schema/resume/ai-review";
import { resumeDataSchema } from "@reactive-resume/schema/resume/data";
import { importReviewInputSchema } from "@reactive-resume/schema/resume/import-review";

const issueSchema = z
	.object({
		field: z.enum(["name", "headline", "location", "position", "company", "phone", "dates", "description"]),
		source: z.string(),
		sourcePage: z.number().int().positive().optional(),
		section: z.enum(["basics", "experience"]).optional(),
		entryIndex: z.number().int().nonnegative().optional(),
		sourceLines: z
			.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() })
			.refine(({ start, end }) => start < end)
			.optional(),
	})
	.transform((issue): ImportReviewIssue => ({
		field: issue.field,
		source: issue.source,
		...(issue.sourcePage !== undefined ? { sourcePage: issue.sourcePage } : {}),
		...(issue.section !== undefined ? { section: issue.section } : {}),
		...(issue.entryIndex !== undefined ? { entryIndex: issue.entryIndex } : {}),
		...(issue.sourceLines !== undefined ? { sourceLines: issue.sourceLines } : {}),
	}));

const stateSchema = z.object({
	data: resumeDataSchema,
	confirmed: z.record(z.string(), z.string()).default({}),
	resolvedIssues: z.record(z.string(), z.boolean()).default({}),
	reviewedPdfPages: z.array(z.number().int().positive()).optional(),
	reviewed: z.record(z.string(), z.string()).default({}),
	active: z.string().default("basics"),
	reused: z.array(masterFactSchema).default([]),
	revision: z.number().int().nonnegative().optional(),
	confirmationFlow: z.uuid(),
	needsReconciliation: z.boolean().default(false),
	changedMasterFacts: z.array(z.string()).default([]),
	submission: importReviewInputSchema.optional(),
	aiReview: z
		.strictObject({
			version: z.literal(1),
			source: sourceRevisionSchema,
			operationId: z.string().min(1),
			result: reviewResultSchema.nullable(),
			draftGeneration: z.string(),
			appliedCandidateIds: z.array(z.string()).default([]),
			earlierFieldKeys: z.array(z.string()).optional(),
			appliedChanges: z
				.array(
					z.object({
						candidateId: z.string(),
						section: z.string(),
						entryId: z.string(),
						field: z.string(),
						before: z.unknown(),
						after: z.unknown(),
						appendedKeyword: z.string().optional(),
						retained: z.boolean().optional(),
						createdEntry: z.boolean(),
					}),
				)
				.optional(),
		})
		.optional(),
});
export type ReviewState = z.infer<typeof stateSchema>;
const draftSchema = z.object({
	version: z.literal(1),
	ownerId: z.string().min(1),
	flowId: z.uuid(),
	expiresAt: z.number(),
	file: z.instanceof(File),
	applicationId: z.string().min(1).optional(),
	initial: resumeDataSchema,
	pages: z.array(z.object({ page: z.number().int().positive(), text: z.string() })),
	docxSourceText: z.string().min(1).max(128_000).optional(),
	issues: z.array(issueSchema),
	partial: z.boolean(),
	flaggedPages: z.array(z.number().int().positive()).optional(),
	state: stateSchema,
});
export type ReviewDraft = z.infer<typeof draftSchema>;
export const createReviewState = (data: ReviewState["data"], flowId: string): ReviewState =>
	stateSchema.parse({ data, confirmationFlow: flowId });
type Identity = { ownerId: string; flowId: string };
const RETENTION_MS = 24 * 60 * 60 * 1000;
const STORE = "drafts";
const key = (identity: Identity) => JSON.stringify([identity.ownerId, identity.flowId]);
const isRetained = (expiresAt: number, now = Date.now()) => expiresAt > now && expiresAt <= now + RETENTION_MS;

export type ReviewDraftSummary = Pick<ReviewDraft, "flowId" | "expiresAt"> & { fileName: string };
function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open("master-cv-import-review", 1);
		request.onupgradeneeded = () => request.result.createObjectStore(STORE);
		request.onerror = () => reject(request.error);
		request.onsuccess = () => resolve(request.result);
	});
}
async function transaction<T>(work: (store: IDBObjectStore, result: (value: T) => void) => void): Promise<T> {
	const db = await open();
	try {
		return await new Promise<T>((resolve, reject) => {
			const tx = db.transaction(STORE, "readwrite");
			let result: T;
			tx.oncomplete = () => resolve(result);
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error ?? new Error("Import draft transaction aborted"));
			work(tx.objectStore(STORE), (value) => {
				result = value;
			});
		});
	} finally {
		db.close();
	}
}
export async function saveReviewDraft(value: ReviewDraft): Promise<void> {
	const parsed = draftSchema.parse(value);
	if (parsed.file.size > 25_000_000 || !isRetained(parsed.expiresAt)) throw new Error("Invalid import draft");
	await transaction<void>((store) => {
		// Retention cleanup is local only. No file is uploaded or attached to a CV.
		const cursor = store.openCursor();
		cursor.onsuccess = () => {
			const row = cursor.result;
			if (!row) return;
			if (row.value.expiresAt <= Date.now()) row.delete();
			row.continue();
		};
		store.put(parsed, key(parsed));
	});
}
// A tab that still has a review open must not recreate a discarded, completed or expired draft.
export async function updateReviewDraft(value: ReviewDraft): Promise<void> {
	const parsed = draftSchema.parse(value);
	const updated = await transaction<boolean>((store, result) => {
		const id = key(parsed);
		const request = store.get(id);
		request.onsuccess = () => {
			const current = request.result;
			if (current?.expiresAt === parsed.expiresAt && isRetained(parsed.expiresAt)) {
				store.put(parsed, id);
				result(true);
			} else {
				result(false);
			}
		};
	});
	if (!updated) throw new Error("Import draft is no longer available");
}

export function listReviewDrafts(ownerId: string): Promise<ReviewDraftSummary[]> {
	return transaction<ReviewDraftSummary[]>((store, result) => {
		const drafts: ReviewDraftSummary[] = [];
		const ownerPrefix = JSON.stringify([ownerId]).slice(0, -1) + ",";
		const cursor = store.openCursor();
		cursor.onsuccess = () => {
			const row = cursor.result;
			if (!row) {
				result(drafts.sort((a, b) => b.expiresAt - a.expiresAt));
				return;
			}
			if (typeof row.key === "string" && row.key.startsWith(ownerPrefix)) {
				const parsed = draftSchema.safeParse(row.value);
				if (parsed.success && parsed.data.ownerId === ownerId && key(parsed.data) === row.key) {
					const { flowId, file, expiresAt } = parsed.data;
					if (isRetained(expiresAt)) drafts.push({ flowId, fileName: file.name, expiresAt });
					else row.delete();
				}
			}
			row.continue();
		};
	});
}

export function readReviewDraft(identity: Identity): Promise<ReviewDraft | null> {
	return transaction<ReviewDraft | null>((store, result) => {
		const request = store.get(key(identity));
		request.onsuccess = () => {
			const parsed = draftSchema.safeParse(request.result);
			if (
				!parsed.success ||
				parsed.data.ownerId !== identity.ownerId ||
				parsed.data.flowId !== identity.flowId ||
				!isRetained(parsed.data.expiresAt)
			) {
				store.delete(key(identity));
				result(null);
				return;
			}
			result(parsed.data);
		};
	});
}
export async function removeReviewDraft(identity: Identity): Promise<void> {
	await transaction<void>((store) => {
		store.delete(key(identity));
	});
}
