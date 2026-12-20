import { expect, it, vi } from "vite-plus/test";
import { PgDialect } from "drizzle-orm/pg-core";
import { recordSessionActivity } from "./session-activity";

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("@reactive-resume/db/client", () => ({ db: { execute } }));

it("records the session timestamp without letting a failed write break authentication", async () => {
	execute.mockRejectedValueOnce(new Error("unavailable"));
	await expect(recordSessionActivity({ userId: "test-user", updatedAt: new Date() })).resolves.toBeUndefined();
	expect(execute).toHaveBeenCalledOnce();
});

it("skips a session that was not saved", async () => {
	execute.mockClear();
	await recordSessionActivity(null);
	expect(execute).not.toHaveBeenCalled();
});

it("binds the saved session time and account to a monotonic activity update", async () => {
	execute.mockClear();
	const updatedAt = new Date("2026-12-19T15:00:00Z");
	await recordSessionActivity({ userId: "session-owner", updatedAt });
	expect(execute).toHaveBeenCalledOnce();
	const query = new PgDialect().sqlToQuery(execute.mock.calls[0]?.[0]);
	expect(query.params).toEqual([updatedAt.toISOString(), "session-owner", updatedAt.toISOString()]);
	expect(query.sql).toContain("greatest(last_active_at,");
	expect(query.sql).toContain("WHERE id=$2 FOR NO KEY UPDATE SKIP LOCKED");
});
