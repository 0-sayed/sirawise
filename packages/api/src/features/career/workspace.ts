import type { OwnerTransaction } from "@reactive-resume/db/client";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import { withOwnerDatabase } from "@reactive-resume/db/owner-scope";
import * as t from "@reactive-resume/db/schema";
import { ensureCareerProfile } from "./master";

export async function completeWelcomeInTransaction(tx: OwnerTransaction, userId: string) {
	await ensureCareerProfile(userId, tx);
	await tx
		.update(t.careerProfile)
		.set({ welcomeCompletedAt: sql`now()` })
		.where(and(eq(t.careerProfile.userId, userId), isNull(t.careerProfile.welcomeCompletedAt)));
}

export const workspaceService = {
	state: (userId: string) =>
		withOwnerDatabase(userId, async () => {
			await ensureCareerProfile(userId);
			const [profile] = await db.select().from(t.careerProfile).where(eq(t.careerProfile.userId, userId));
			const resumes = await db
				.select({ id: t.resume.id })
				.from(t.resume)
				.where(and(eq(t.resume.userId, userId), isNull(t.resume.trashedAt)))
				.limit(1);
			const letters = await db
				.select({ id: t.coverLetter.id })
				.from(t.coverLetter)
				.where(and(eq(t.coverLetter.userId, userId), isNull(t.coverLetter.trashedAt)))
				.limit(1);
			return {
				welcomeCompletedAt: profile?.welcomeCompletedAt ?? null,
				hasResume: resumes.length > 0,
				hasDocuments: Boolean(resumes.length || letters.length),
			};
		}),
	completeWelcome: (userId: string) => withOwnerDatabase(userId, (tx) => completeWelcomeInTransaction(tx, userId)),
};
