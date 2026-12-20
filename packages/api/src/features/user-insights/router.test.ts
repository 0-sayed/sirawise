import { beforeEach, expect, it, vi } from "vite-plus/test";
import { call } from "@orpc/server";

const { select, execute, transaction } = vi.hoisted(() => ({
	select: vi.fn(),
	execute: vi.fn(),
	transaction: vi.fn(),
}));
vi.mock("@reactive-resume/env/server", async (original) => ({
	...(await original<typeof import("@reactive-resume/env/server")>()),
	env: {
		...(await original<typeof import("@reactive-resume/env/server")>()).env,
		ADMIN_EMAILS: ["admin@example.test"],
	},
}));
vi.mock("@reactive-resume/db/client", () => ({
	db: { select, transaction },
	withDatabaseOwner: (_owner: string, work: () => unknown) => work(),
}));
import { userInsightsRouter } from "./router";

const caller = { user: { id: "fixture-user", role: "admin" }, permissions: ["read"] };
const context = (authentication: typeof caller | null) => ({ authentication }) as never;

beforeEach(() => {
	vi.resetAllMocks();
	transaction.mockImplementation(async (work) => work({ select, execute }));
});

function identity(email: string, emailVerified: boolean) {
	select.mockReturnValue({ from: () => ({ where: async () => [{ email, emailVerified }] }) });
}

it("rejects signed-out callers before the snapshot", async () => {
	await expect(call(userInsightsRouter.read, undefined, { context: context(null) })).rejects.toMatchObject({
		code: "UNAUTHORIZED",
	});
	expect(transaction).not.toHaveBeenCalled();
	expect(execute).not.toHaveBeenCalled();
});

it.each([
	["admin@example.test", false],
	["other@example.test", true],
])("refuses aggregate reads from %s when not verified and allowlisted", async (email, verified) => {
	identity(email, verified);
	await expect(call(userInsightsRouter.access, undefined, { context: context(caller) })).resolves.toBe(false);
	await expect(call(userInsightsRouter.read, undefined, { context: context(caller) })).rejects.toMatchObject({
		code: "FORBIDDEN",
	});
	expect(execute).not.toHaveBeenCalled();
});

it("reads aggregate data only after checking verified current identity and never exposes personal data", async () => {
	identity(" Admin@Example.Test ", true);
	execute
		.mockResolvedValueOnce({ rows: [{ now: Date.parse("2026-12-20T12:00:00Z") }] })
		.mockResolvedValueOnce({
			rows: [
				{
					createdAt: Date.parse("2026-12-19T12:00:00Z"),
					emailVerified: true,
					uiLocale: "en-US",
					lastActiveAt: null,
					sessionUpdatedAt: null,
					ipAddress: "2.88.1.10",
					userAgent: "Mozilla (Windows NT 10.0)",
					google: true,
					credential: true,
					email: "private@example.test",
					id: "personal-id",
					name: "Personal Name",
				},
			],
		})
		.mockResolvedValueOnce({
			rows: [
				Object.fromEntries(
					[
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
					].map((key) => [key, "1"]),
				),
			],
		});
	await expect(call(userInsightsRouter.access, undefined, { context: context(caller) })).resolves.toBe(true);
	const data = await call(userInsightsRouter.read, undefined, { context: context(caller) });
	expect(data.tiles.total).toBe(1);
	expect(data.product.main).toBe(1);
	expect(data.countries[0]).toEqual({ code: "SA", count: 1 });
	expect(data.methods).toEqual({ google: 1, credential: 1 });
	expect(JSON.stringify(data)).not.toMatch(
		/private@example|personal-id|Personal Name|2\.88\.1\.10|Windows NT|userAgent|ipAddress/u,
	);
	expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
		isolationLevel: "repeatable read",
		accessMode: "read only",
	});
});
