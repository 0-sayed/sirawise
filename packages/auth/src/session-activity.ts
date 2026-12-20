import { sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";

export async function recordSessionActivity(session: { userId: string; updatedAt: Date } | null) {
	if (!session?.userId || !(session.updatedAt instanceof Date)) return;
	try {
		await db.execute(sql`
			UPDATE public."user" SET last_active_at=greatest(last_active_at,${session.updatedAt.toISOString()}::timestamptz)
			WHERE id IN (SELECT id FROM public."user" WHERE id=${session.userId} FOR NO KEY UPDATE SKIP LOCKED)
			AND (last_active_at IS NULL OR last_active_at < ${session.updatedAt.toISOString()}::timestamptz)
		`);
	} catch {
		console.warn({ event: "auth_session_activity_write_failed" });
	}
}
