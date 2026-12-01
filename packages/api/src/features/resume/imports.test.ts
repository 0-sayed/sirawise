vi.mock("@reactive-resume/db/owner-scope", () => ({
	withDatabaseOwner: (_userId: string, work: () => unknown) => work(),
}));
import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vite-plus/test";
import { call } from "@orpc/server";
const create = vi.hoisted(() => vi.fn());
vi.mock("./service", () => ({ resumeService: { create } }));
vi.mock("@reactive-resume/auth/config", () => ({
	auth: { api: { getSession: vi.fn().mockResolvedValue({ user: { id: "owner" } }) } },
	verifyOAuthToken: vi.fn(),
}));
vi.mock("@reactive-resume/db/client", () => ({
	db: {
		select: () => ({
			from: () => ({ where: () => ({ limit: async () => [{ id: "owner", banned: false, emailVerified: true }] }) }),
		}),
	},
}));
const { importResumeFile } = await import("./imports");

it("imports JSON Resume into the authenticated account and rejects invalid files before writing", async () => {
	const context = { locale: "en-US" as const, reqHeaders: new Headers() };
	const id = await call(
		importResumeFile,
		{ file: new File([JSON.stringify({ basics: { name: "Ada Lovelace" } })], "resume.json"), format: "JSON_RESUME" },
		{ context },
	);
	expect(create).toHaveBeenCalledWith(
		expect.objectContaining({
			id,
			userId: "owner",
			name: "Ada Lovelace",
			data: expect.objectContaining({ basics: expect.objectContaining({ name: "Ada Lovelace" }) }),
		}),
	);
	create.mockClear();
	await expect(
		call(importResumeFile, { file: new File(["bad json"], "resume.json"), format: "JSON_RESUME" }, { context }),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	expect(create).not.toHaveBeenCalled();
});

it("rejects incomplete PDF text before saving any resume", async () => {
	create.mockClear();
	const bytes = await readFile(
		new URL("../../../../../tooling/document-qualification/import-layout/ambiguous.pdf", import.meta.url),
	);
	await expect(
		call(
			importResumeFile,
			{ file: new File([new Uint8Array(bytes)], "ambiguous.pdf"), format: "PDF" },
			{ context: { locale: "en-US", reqHeaders: new Headers() } },
		),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	expect(create).not.toHaveBeenCalled();
});

it.each([
	["arabic-review", "PDF_REVIEW_REQUIRED", "flag"],
	["arabic-with-scan", "BAD_REQUEST", "warn"],
	["scan-with-footer", "BAD_REQUEST", "reject"],
] as const)("leaves %s unwritten when the shared PDF result is %s", async (name, code, tier) => {
	create.mockClear();
	const bytes = await readFile(
		new URL(`../../../../../tooling/document-qualification/native/${name}.pdf`, import.meta.url),
	);
	await expect(
		call(
			importResumeFile,
			{ file: new File([new Uint8Array(bytes)], `${name}.pdf`), format: "PDF" },
			{ context: { locale: "en-US", reqHeaders: new Headers() } },
		),
	).rejects.toMatchObject({ code, data: { tier } });
	expect(create).not.toHaveBeenCalled();
});

it("returns the saved ID for a clean PDF", async () => {
	create.mockClear();
	const bytes = await readFile(new URL("../../../../../tooling/document-qualification/native/en.pdf", import.meta.url));
	const id = await call(
		importResumeFile,
		{ file: new File([new Uint8Array(bytes)], "resume.pdf"), format: "PDF" },
		{ context: { locale: "ar-SA", reqHeaders: new Headers() } },
	);
	expect(create).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining({ id, name: "Ada Lovelace", userId: "owner" }),
	);
});
