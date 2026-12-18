import type { SeedOnlyResumeAdmission } from "../resume/service";
import { buildDocumentName } from "@reactive-resume/utils/string";
export type { SeedOnlyResumeAdmission } from "../resume/service";
import type { DocumentSummary } from "../../dto/documents";
import type { DbOrTx } from "@reactive-resume/db/client";
import { ORPCError } from "@orpc/client";
import { and, count, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@reactive-resume/db/client";
import * as schema from "@reactive-resume/db/schema";
import {
	countDocumentTags,
	documentTagKey,
	documentTagMaxLength,
	normalizeDocumentTags,
} from "@reactive-resume/utils/ui-format";
import { documentIdentitySchema } from "../../dto/documents";
import { applicationService } from "../applications/service";
import { coverLetterService } from "../cover-letters/service";
import { resumeService } from "../resume/service";
import { lockDocumentOwner } from "./ownership";

type DocumentType = DocumentSummary["type"];
type DocumentRef = { userId: string; type: DocumentType; id: string };

// Resumes keep their existing error code, which API and MCP clients already handle.
const locked = (type: DocumentType) =>
	type === "resume"
		? new ORPCError("RESUME_LOCKED", { status: 403 })
		: new ORPCError("DOCUMENT_LOCKED", { status: 400, message: "Unlock the letter first." });

/** "{source} — {company}" for a copy made for a job, "{source} (copy)" without one. */
function suggestCopyName(sourceName: string, company?: string) {
	const base = buildDocumentName(sourceName.split(" — ")[0]?.trim() || sourceName);
	return (company ? `${base} — ${company}` : `${base} (copy)`).slice(0, 100);
}

async function assertOwnedApplication(userId: string, applicationId: string) {
	const [application] = await db
		.select({
			id: schema.application.id,
			company: schema.application.company,
			resumeId: schema.application.resumeId,
			status: schema.application.status,
			sentResumeVersionId: schema.application.sentResumeVersionId,
		})
		.from(schema.application)
		.where(and(eq(schema.application.id, applicationId), eq(schema.application.userId, userId)));

	if (!application) throw new ORPCError("NOT_FOUND", { message: "Application not found." });
	return application;
}

/** A resume's or letter's row in its own table, scoped to its owner. */
const owned = ({ type, id, userId }: DocumentRef) =>
	type === "resume"
		? and(eq(schema.resume.id, id), eq(schema.resume.userId, userId))
		: and(eq(schema.coverLetter.id, id), eq(schema.coverLetter.userId, userId));

type ResumeChanges = Partial<typeof schema.resume.$inferInsert>;
type LetterChanges = Partial<typeof schema.coverLetter.$inferInsert>;

/** The same change to either table; `letter` differs only where the columns do (the linked application). */
async function updateDocument(
	tx: DbOrTx,
	ref: DocumentRef,
	resume: ResumeChanges,
	letter: LetterChanges = resume as LetterChanges,
	trashedOnly = false,
) {
	const rows =
		ref.type === "resume"
			? await tx
					.update(schema.resume)
					.set(resume)
					.where(and(owned(ref), trashedOnly ? isNotNull(schema.resume.trashedAt) : undefined))
					.returning({ id: schema.resume.id })
			: await tx
					.update(schema.coverLetter)
					// Letters carry a revision for their editor's optimistic saves; any change moves it on.
					.set({ ...letter, revision: sql`${schema.coverLetter.revision} + 1` })
					.where(and(owned(ref), trashedOnly ? isNotNull(schema.coverLetter.trashedAt) : undefined))
					.returning({ id: schema.coverLetter.id });

	if (rows.length === 0) throw new ORPCError("NOT_FOUND");
}

async function update(ref: DocumentRef, resume: ResumeChanges, letter?: LetterChanges, trashedOnly = false) {
	await db.transaction(async (tx) => {
		await lockDocumentOwner(tx, ref.userId);
		await updateDocument(tx, ref, resume, letter, trashedOnly);
	});
}

async function readState(ref: DocumentRef, tx: DbOrTx = db) {
	const [row] =
		ref.type === "resume"
			? await tx
					.select({ isLocked: schema.resume.isLocked, trashedAt: schema.resume.trashedAt, tags: schema.resume.tags })
					.from(schema.resume)
					.where(owned(ref))
			: await tx
					.select({
						isLocked: schema.coverLetter.isLocked,
						trashedAt: schema.coverLetter.trashedAt,
						tags: schema.coverLetter.tags,
					})
					.from(schema.coverLetter)
					.where(owned(ref));

	if (!row) throw new ORPCError("NOT_FOUND");
	return row;
}

async function assertUnlocked(ref: DocumentRef, tx?: DbOrTx) {
	const state = await readState(ref, tx);
	if (state.isLocked) throw locked(ref.type);
	return state;
}

async function readLibraryTagRows(tx: DbOrTx, userId: string, includeLetters: boolean) {
	const resumes = await tx
		.select({ tags: schema.resume.tags })
		.from(schema.resume)
		.where(and(eq(schema.resume.userId, userId), isNull(schema.resume.trashedAt)));
	if (!includeLetters) return resumes;
	const letters = await tx
		.select({ tags: schema.coverLetter.tags })
		.from(schema.coverLetter)
		.where(and(eq(schema.coverLetter.userId, userId), isNull(schema.coverLetter.trashedAt)));
	return [...resumes, ...letters];
}

/** Automatic retention is policy gated and runs through the recorded worker, never a customer maintenance call. */
function purgeExpired(_userId: string): Promise<void> {
	return Promise.reject(
		new ORPCError("FORBIDDEN", { message: "Automatic purge requires an approved retention policy." }),
	);
}

export const documentsService = {
	/** Every live resume and letter (or everything in Trash), newest edit first. The app filters and sorts them. */
	purgeExpired,

	list: async (input: { userId: string; trashed: boolean; includeLetters?: boolean }): Promise<DocumentSummary[]> => {
		const mainResume = alias(schema.resume, "main_resume");
		const letterSource = alias(schema.resume, "letter_source");
		const [resumes, letters] = await Promise.all([
			db
				.select({
					id: schema.resume.id,
					name: schema.resume.name,
					tags: schema.resume.tags,
					isLocked: schema.resume.isLocked,
					isPublic: schema.resume.isPublic,
					slug: schema.resume.slug,
					variantKind: schema.resume.variantKind,
					baseResumeName: mainResume.name,
					baseResumeId: mainResume.id,
					sourceResumeId: sql<null>`null`,
					sourceFamilyId: sql<null>`null`,
					trashedAt: schema.resume.trashedAt,
					createdAt: schema.resume.createdAt,
					updatedAt: schema.resume.updatedAt,
					metadata: sql<unknown>`jsonb_build_object('template', ${schema.resume.data}->'metadata'->>'template', 'locale', ${schema.resume.data}->'metadata'->'page'->>'locale', 'accent', ${schema.resume.data}->'metadata'->'design'->'colors'->>'primary')`,
					letterStatus: sql<null>`null`,
					applicationId: schema.application.id,
					company: schema.application.company,
					role: schema.application.role,
					applicationStatus: schema.application.status,
				})
				.from(schema.resume)
				.leftJoin(
					schema.application,
					and(eq(schema.resume.applicationId, schema.application.id), eq(schema.application.userId, input.userId)),
				)
				.leftJoin(
					mainResume,
					and(
						eq(schema.resume.baseResumeId, mainResume.id),
						eq(mainResume.userId, input.userId),
						eq(mainResume.variantKind, "base"),
					),
				)
				.where(
					and(
						eq(schema.resume.userId, input.userId),
						input.trashed ? isNotNull(schema.resume.trashedAt) : isNull(schema.resume.trashedAt),
					),
				),
			db
				.select({
					id: schema.coverLetter.id,
					name: schema.coverLetter.name,
					tags: schema.coverLetter.tags,
					isLocked: schema.coverLetter.isLocked,
					isPublic: sql<boolean>`false`,
					slug: sql<string | null>`null`,
					variantKind: sql<null>`null`,
					baseResumeName: letterSource.name,
					baseResumeId: sql<null>`null`,
					sourceResumeId: schema.coverLetter.sourceResumeId,
					sourceFamilyId: sql<string | null>`coalesce(${letterSource.baseResumeId}, ${letterSource.id})`,
					trashedAt: schema.coverLetter.trashedAt,
					createdAt: schema.coverLetter.createdAt,
					updatedAt: schema.coverLetter.updatedAt,
					metadata: sql<unknown>`case when latest_sent.id is not null then latest_sent.identity else jsonb_build_object(
                        'template', case when ${schema.coverLetter.designLinked} and ${schema.resume.id} is not null then ${schema.resume.data}->'metadata'->>'template' else ${schema.coverLetter.style}->'metadata'->>'template' end,
                        'locale', ${schema.coverLetter.style}->'metadata'->'page'->>'locale',
                        'accent', case when ${schema.coverLetter.designLinked} and ${schema.resume.id} is not null then ${schema.resume.data}->'metadata'->'design'->'colors'->>'primary' else ${schema.coverLetter.style}->'metadata'->'design'->'colors'->>'primary' end
                    ) end`,
					letterStatus: sql<"draft" | "sent">`case when latest_sent.id is null then 'draft' else 'sent' end`,
					applicationId: schema.application.id,
					company: schema.application.company,
					role: schema.application.role,
					applicationStatus: schema.application.status,
				})
				.from(schema.coverLetter)
				.leftJoin(
					letterSource,
					and(eq(schema.coverLetter.sourceResumeId, letterSource.id), eq(letterSource.userId, input.userId)),
				)
				.leftJoin(
					schema.application,
					and(
						eq(schema.coverLetter.sourceApplicationId, schema.application.id),
						eq(schema.application.userId, input.userId),
					),
				)
				.leftJoin(
					schema.resume,
					and(
						eq(schema.coverLetter.sourceResumeId, schema.resume.id),
						eq(schema.resume.userId, input.userId),
						isNull(schema.resume.trashedAt),
					),
				)
				.leftJoin(
					sql`lateral (
                    select ${schema.coverLetterVersion.id}, jsonb_build_object(
                        'template', ${schema.coverLetterVersion.data}->'style'->'metadata'->>'template',
                        'locale', ${schema.coverLetterVersion.data}->'style'->'metadata'->'page'->>'locale',
                        'accent', ${schema.coverLetterVersion.data}->'style'->'metadata'->'design'->'colors'->>'primary'
                    ) as identity
                    from ${schema.coverLetterVersion}
                    where ${schema.coverLetterVersion.coverLetterId} = ${schema.coverLetter.id}
                      and ${schema.coverLetterVersion.userId} = ${input.userId}
                      and ${schema.coverLetterVersion.kind} = 'sent'
                    order by ${schema.coverLetterVersion.createdAt} desc, ${schema.coverLetterVersion.id} desc
                    limit 1
                ) latest_sent`,
					sql`true`,
				)
				.where(
					and(
						eq(schema.coverLetter.userId, input.userId),
						input.trashed ? isNotNull(schema.coverLetter.trashedAt) : isNull(schema.coverLetter.trashedAt),
					),
				),
		]);

		const toSummary =
			(type: DocumentType) =>
			({
				applicationId,
				company,
				role,
				applicationStatus,
				metadata,
				variantKind,
				baseResumeName,
				baseResumeId,
				sourceResumeId,
				sourceFamilyId,
				...row
			}: (typeof resumes | typeof letters)[number]): DocumentSummary => ({
				type,
				...row,
				...(variantKind && { variantKind, baseResumeId, baseResumeName }),
				...(sourceResumeId && { sourceResumeId, sourceFamilyId, baseResumeName }),
				metadata: documentIdentitySchema.safeParse(metadata).success ? documentIdentitySchema.parse(metadata) : null,
				application:
					applicationId && applicationStatus
						? { id: applicationId, company: company ?? "", role: role ?? "", status: applicationStatus }
						: null,
			});

		return [
			...resumes.map(toSummary("resume")),
			...(input.includeLetters === false ? [] : letters.map(toSummary("letter"))),
		].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
	},

	counts: async (input: { userId: string; includeLetters?: boolean }) => {
		const [[resumes], [letters], [trashedResumes], [trashedLetters]] = await Promise.all([
			db
				.select({ total: count() })
				.from(schema.resume)
				.where(and(eq(schema.resume.userId, input.userId), isNull(schema.resume.trashedAt))),
			db
				.select({ total: count() })
				.from(schema.coverLetter)
				.where(and(eq(schema.coverLetter.userId, input.userId), isNull(schema.coverLetter.trashedAt))),
			db
				.select({ total: count() })
				.from(schema.resume)
				.where(and(eq(schema.resume.userId, input.userId), isNotNull(schema.resume.trashedAt))),
			db
				.select({ total: count() })
				.from(schema.coverLetter)
				.where(and(eq(schema.coverLetter.userId, input.userId), isNotNull(schema.coverLetter.trashedAt))),
		]);

		return {
			resume: resumes?.total ?? 0,
			letter: input.includeLetters === false ? 0 : (letters?.total ?? 0),
			trash: (trashedResumes?.total ?? 0) + (input.includeLetters === false ? 0 : (trashedLetters?.total ?? 0)),
		};
	},

	/** A name typed by hand ends a blank resume's automatic naming. Locked documents keep their details. */
	rename: async (input: DocumentRef & { name: string }) => {
		await assertUnlocked(input);
		await update(input, { name: input.name, autoName: false }, { name: input.name });
	},

	tags: async ({ userId, includeLetters = true }: { userId: string; includeLetters?: boolean }) => {
		const byName = new Intl.Collator("en-US");
		return countDocumentTags(await readLibraryTagRows(db, userId, includeLetters)).sort(
			(a, b) => b.count - a.count || byName.compare(a.tag, b.tag),
		);
	},

	setTags: async (input: DocumentRef & { tags: string[]; includeLetters?: boolean }) => {
		const tags = normalizeDocumentTags(input.tags);
		await db.transaction(async (tx) => {
			await lockDocumentOwner(tx, input.userId);
			const document = await assertUnlocked(input, tx);
			const current = new Set(document.tags.map(documentTagKey));
			const newLongTags = tags.filter((tag) => tag.length > documentTagMaxLength && !current.has(documentTagKey(tag)));
			if (newLongTags.length > 0) {
				const library = await readLibraryTagRows(tx, input.userId, input.includeLetters ?? true);
				const existing = new Set(library.flatMap(({ tags }) => tags.map(documentTagKey)));
				if (newLongTags.some((tag) => !existing.has(documentTagKey(tag)))) {
					throw new ORPCError("BAD_REQUEST", {
						message: `New tags must be ${documentTagMaxLength} characters or fewer.`,
						data: { issues: [{ code: "too_big", origin: "string", path: ["tags"], maximum: documentTagMaxLength }] },
					});
				}
			}
			await updateDocument(tx, input, { tags });
		});
	},

	setLocked: (input: DocumentRef & { isLocked: boolean }) =>
		input.type === "resume"
			? resumeService.setLocked({ id: input.id, userId: input.userId, isLocked: input.isLocked })
			: update(input, { isLocked: input.isLocked }),

	linkApplication: async (input: DocumentRef & { applicationId: string | null }) => {
		await assertUnlocked(input);
		const application = input.applicationId ? await assertOwnedApplication(input.userId, input.applicationId) : null;
		if (input.type === "resume") {
			await update(input, { applicationId: input.applicationId });
			if (application && !application.sentResumeVersionId && (!application.resumeId || application.status === "saved"))
				await applicationService.update({ userId: input.userId, id: application.id, resumeId: input.id });
			return;
		}

		const letter = await coverLetterService.getById({ id: input.id, userId: input.userId });
		await coverLetterService.update({
			id: input.id,
			userId: input.userId,
			expectedRevision: letter.revision,
			applicationId: input.applicationId,
		});
	},

	/** Undoable: Trash hides the document and stops its public link; Restore brings it back intact. */
	trash: async (input: DocumentRef, trashedAt = new Date()) => {
		await assertUnlocked(input);
		await update(input, { trashedAt, isPublic: false }, { trashedAt });
	},

	restore: async (input: DocumentRef) => {
		const state = await readState(input);
		if (!state.trashedAt) throw new ORPCError("BAD_REQUEST", { message: "Document is not in Trash." });
		return update(input, { trashedAt: null, isPublic: false, showDownloadButtons: false }, { trashedAt: null }, true);
	},

	/** "Delete now…": only for documents already in Trash. */
	purge: async (input: DocumentRef) => {
		const state = await readState(input);
		if (!state.trashedAt) throw new ORPCError("BAD_REQUEST", { message: "Move the document to Trash first." });
		await (await import("./purge")).requestDocumentPurge(input);
	},

	/** Duplicates a resume for a job, selecting the working copy while preserving submitted versions. */
	copyForJob: async (
		input: {
			userId: string;
			resumeId: string;
			applicationId?: string | undefined;
			name?: string | undefined;
		},
		options: { seedOnlyAdmission?: SeedOnlyResumeAdmission } = {},
	) => {
		const source = await resumeService.getById({ id: input.resumeId, userId: input.userId });
		const application = input.applicationId ? await assertOwnedApplication(input.userId, input.applicationId) : null;

		const id = await resumeService.create(
			{
				userId: input.userId,
				name: input.name ?? suggestCopyName(source.name, application?.company),
				creation: { variantKind: "job", baseResumeId: source.id },
				tags: source.tags,
				locale: source.data.metadata.page.locale as never,
				data: source.data,
			},
			options,
		);

		if (application) {
			await update({ userId: input.userId, type: "resume", id }, { applicationId: application.id });
			if (!application.sentResumeVersionId && (!application.resumeId || application.status === "saved"))
				await applicationService.update({ userId: input.userId, id: application.id, resumeId: id });
		}

		return id;
	},
};
