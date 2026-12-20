import type { OwnerTransaction } from "@reactive-resume/db/client";
import { eq } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import { user } from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";

export async function isVerifiedAdmin(userId: string, database: Pick<OwnerTransaction, "select"> = db) {
	const [identity] = await database
		.select({ email: user.email, emailVerified: user.emailVerified })
		.from(user)
		.where(eq(user.id, userId));
	return identity?.emailVerified === true && env.ADMIN_EMAILS.includes(identity.email.trim().toLowerCase());
}
