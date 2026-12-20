import { ORPCError } from "@orpc/server";
import { sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import { isVerifiedAdmin } from "./admin";
import { countryLookup } from "./country";
import { aggregateUsers, type UserSnapshot } from "./insights";

type SnapshotRow = Omit<UserSnapshot, "createdAt" | "lastActiveAt" | "sessionUpdatedAt"> & {
	createdAt: number;
	lastActiveAt: number | null;
	sessionUpdatedAt: number | null;
};

const snapshotDate = (value: number | null) => (value === null ? null : new Date(value));

const productKeys = [
	"madeCv",
	"main",
	"main30",
	"copies",
	"copies30",
	"letters",
	"letters30",
	"applications",
	"applications30",
	"arabicCv",
	"englishCv",
	"aiCompleted",
	"aiFailed",
	"aiRejected",
	"aiUsers",
] as const;

export async function readUserInsights(userId: string) {
	const snapshot = await db.transaction(
		async (tx) => {
			if (!(await isVerifiedAdmin(userId, tx))) throw new ORPCError("FORBIDDEN");
			const {
				rows: [clock],
			} = await tx.execute<{ now: number }>(sql`SELECT (extract(epoch FROM now()) * 1000)::float8 AS now`);
			const { rows } = await tx.execute<SnapshotRow>(sql`
			WITH latest_session AS (
				SELECT DISTINCT ON (user_id) user_id, ip_address, user_agent,
					max(updated_at) OVER (PARTITION BY user_id) AS latest_activity
				FROM public.session ORDER BY user_id, created_at DESC, id DESC
			)
			SELECT (extract(epoch FROM u.created_at) * 1000)::float8 AS "createdAt",
				u.email_verified AS "emailVerified", u.ui_locale AS "uiLocale",
				(extract(epoch FROM u.last_active_at) * 1000)::float8 AS "lastActiveAt",
				(extract(epoch FROM s.latest_activity) * 1000)::float8 AS "sessionUpdatedAt",
				s.ip_address AS "ipAddress", s.user_agent AS "userAgent",
				EXISTS (SELECT 1 FROM public.account a WHERE a.user_id=u.id AND a.provider_id='google') AS google,
				EXISTS (SELECT 1 FROM public.account a WHERE a.user_id=u.id AND a.provider_id='credential') AS credential
			FROM public."user" u
			LEFT JOIN latest_session s ON s.user_id=u.id
			WHERE NOT u.is_anonymous
		`);
			const {
				rows: [product],
			} = await tx.execute<Record<(typeof productKeys)[number], string>>(sql`
			SELECT * FROM public.master_cv_admin_user_insights()
		`);
			if (!clock || !product) throw new Error("User insights snapshot did not return a row");
			return { now: clock.now, rows, product };
		},
		{ isolationLevel: "repeatable read", accessMode: "read only" },
	);

	const product = Object.fromEntries(productKeys.map((key) => [key, Number(snapshot.product[key])])) as Record<
		(typeof productKeys)[number],
		number
	>;
	const users = snapshot.rows.map((row) => ({
		...row,
		createdAt: new Date(row.createdAt),
		lastActiveAt: snapshotDate(row.lastActiveAt),
		sessionUpdatedAt: snapshotDate(row.sessionUpdatedAt),
	}));
	return { ...aggregateUsers(users, new Date(snapshot.now), countryLookup()), product };
}
