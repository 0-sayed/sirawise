vi.mock("@reactive-resume/db/owner-scope", () => ({
	withDatabaseOwner: (_userId: string, work: () => unknown) => work(),
}));
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { call, ORPCError } from "@orpc/server";
import { unzipSync, strFromU8 } from "fflate";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";

const { getResume, getLetter, buildDocx, config } = vi.hoisted(() => ({
	getResume: vi.fn(),
	getLetter: vi.fn(),
	buildDocx: vi.fn(),
	config: { FLAG_ENABLE_DOCX_EXPORT: false },
}));
vi.mock("@reactive-resume/env/server", async (importOriginal) => ({
	env: {
		...(await importOriginal<typeof import("@reactive-resume/env/server")>()).env,
		get FLAG_ENABLE_DOCX_EXPORT() {
			return config.FLAG_ENABLE_DOCX_EXPORT;
		},
	},
}));
vi.mock("@reactive-resume/docx", () => ({ buildDocx }));
vi.mock("../cover-letters/service", () => ({ coverLetterService: { getById: getLetter } }));
vi.mock("../resume/service", () => ({ resumeService: { getById: getResume } }));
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
const { documentExports } = await import("./exports");
const context = { locale: "en-US" as const, reqHeaders: new Headers() };
beforeEach(() => {
	vi.clearAllMocks();
	vi.stubEnv("NODE_ENV", "development");
	config.FLAG_ENABLE_DOCX_EXPORT = false;
	getLetter.mockResolvedValue({ id: "letter-1" });
	const data = structuredClone(defaultResumeData);
	data.basics.name = "Ada Lovelace";
	data.summary.content = "<p>Builds analytical engines.</p>";
	getResume.mockResolvedValue({ id: "resume-1", name: "Ada", updatedAt: new Date(1), data });
});

afterEach(() => vi.unstubAllEnvs());

it("exports saved data as round-trippable JSON and readable Markdown", async () => {
	const json = await call(documentExports.resume, { id: "resume-1", format: "json" }, { context });
	expect(JSON.parse(await json.body.text())).toMatchObject({ basics: { name: "Ada Lovelace" } });
	expect(json.headers["content-disposition"]).toContain(".json");
	const markdown = await call(documentExports.resume, { id: "resume-1", format: "md" }, { context });
	expect(await markdown.body.text()).toContain("Builds analytical engines.");
});

it("exports an editable OpenDocument Text file", async () => {
	const odt = await call(documentExports.resume, { id: "resume-1", format: "odt" }, { context });
	expect(odt.headers["content-disposition"]).toContain(".odt");
	const files = unzipSync(new Uint8Array(await odt.body.arrayBuffer()));
	expect(strFromU8(files.mimetype ?? new Uint8Array())).toBe("application/vnd.oasis.opendocument.text");
	const content = files["content.xml"];
	expect(content).toBeDefined();
	if (!content) throw new Error("Missing OpenDocument content");
	const xml = strFromU8(content);
	expect(xml).toContain("Ada Lovelace");
	expect(xml).toContain("Builds analytical engines.");
});

it.each(["development", "production"])("renders a Word CV in %s only with opt-in", async (mode) => {
	vi.stubEnv("NODE_ENV", mode);
	await expect(call(documentExports.resume, { id: "resume-1", format: "docx" }, { context })).rejects.toMatchObject({
		code: "FORBIDDEN",
	});
	expect(buildDocx).not.toHaveBeenCalled();

	config.FLAG_ENABLE_DOCX_EXPORT = true;
	const original = await vi.importActual<typeof import("@reactive-resume/docx")>("@reactive-resume/docx");
	buildDocx.mockImplementationOnce(original.buildDocx);
	const docx = await call(documentExports.resume, { id: "resume-1", format: "docx" }, { context });
	const xml = unzipSync(new Uint8Array(await docx.body.arrayBuffer()))["word/document.xml"];
	expect(strFromU8(xml ?? new Uint8Array())).toContain("Ada Lovelace");
	expect(getResume).toHaveBeenCalledWith({ id: "resume-1", userId: "owner" });
});

it("blocks Word across owners before invoking the packer", async () => {
	config.FLAG_ENABLE_DOCX_EXPORT = true;
	getResume.mockRejectedValueOnce(new ORPCError("NOT_FOUND"));
	await expect(call(documentExports.resume, { id: "other", format: "docx" }, { context })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	expect(getResume).toHaveBeenCalledWith({ id: "other", userId: "owner" });
	expect(buildDocx).not.toHaveBeenCalled();
});

it("blocks Word for unsupported templates and cover letters even with production opt-in", async () => {
	config.FLAG_ENABLE_DOCX_EXPORT = true;
	vi.stubEnv("NODE_ENV", "production");
	const request = () => call(documentExports.resume, { id: "resume-1", format: "docx" }, { context });
	const data = structuredClone(defaultResumeData);
	data.metadata.template = "gengar";
	getResume.mockResolvedValueOnce({ id: "resume-1", name: "Ada", data });
	await expect(request()).rejects.toMatchObject({ code: "FORBIDDEN" });
	await expect(call(documentExports.letter, { id: "letter-1", format: "docx" }, { context })).rejects.toMatchObject({
		code: "FORBIDDEN",
	});
	expect(getLetter).toHaveBeenCalledWith({ id: "letter-1", userId: "owner" });
	expect(buildDocx).not.toHaveBeenCalled();
});

it("rejects a Word export when the requested revision is no longer saved", async () => {
	config.FLAG_ENABLE_DOCX_EXPORT = true;
	await expect(
		call(documentExports.resume, { id: "resume-1", format: "docx", revision: new Date(0).toISOString() }, { context }),
	).rejects.toMatchObject({ code: "CONFLICT" });
	expect(buildDocx).not.toHaveBeenCalled();
});

it("accepts a revision timestamp without fractional seconds", async () => {
	const updatedAt = new Date("2026-01-01T00:00:00.000Z");
	getResume.mockResolvedValue({ name: "Ada", updatedAt, data: defaultResumeData });

	const response = await call(
		documentExports.resume,
		{ id: "resume-1", format: "json", revision: "2026-01-01T00:00:00Z" },
		{ context },
	);

	expect(response.body.type).toBe("application/json");
	expect(getResume).toHaveBeenCalledTimes(2);
});

it.each([undefined, "1970-01-01T00:00:00.001Z"])(
	"rejects Word bytes if the resume changes during rendering (revision %s)",
	async (revision) => {
		config.FLAG_ENABLE_DOCX_EXPORT = true;
		buildDocx.mockImplementationOnce(() => {
			getResume.mockResolvedValueOnce({ name: "Ada", updatedAt: new Date(2), data: defaultResumeData });
			return new Blob(["synthetic Word bytes"]);
		});

		await expect(
			call(documentExports.resume, { id: "resume-1", format: "docx", revision }, { context }),
		).rejects.toMatchObject({ code: "CONFLICT" });
		expect(buildDocx).toHaveBeenCalledOnce();
		expect(getResume).toHaveBeenNthCalledWith(2, { id: "resume-1", userId: "owner" });
	},
);
