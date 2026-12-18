// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { sampleResumeData } from "@reactive-resume/schema/resume/sample";
import { useResumeStore } from "../builder/draft";
import { useEditorStore } from "../editor/store";
import {
	useResumeExport,
	createExportFile,
	downloadWordExport,
	getDefaultFileName,
	normalizePdfFileNameStem,
} from "./use-resume-export";

const mocks = vi.hoisted(() => ({
	render: vi.fn(),
	download: vi.fn(),
	toast: vi.fn(),
	lostCharacters: null as string[] | null,
	fetch: vi.fn(),
	flags: vi.fn(),
}));
vi.mock("./pdf-artifact", () => ({
	getPdfArtifact: async () => ({ blob: await mocks.render(), lostCharacters: mocks.lostCharacters }),
}));
vi.mock("./pdf-document", () => ({ createResumePdfBlob: mocks.render }));
vi.mock("@reactive-resume/utils/file", () => ({ downloadWithAnchor: mocks.download }));
vi.mock("@reactive-resume/ui/components/toast", () => ({ toast: { add: mocks.toast, close: vi.fn() } }));
vi.mock("@/features/resume/public/public-pdf", () => ({ resolvePublicResumePdfBlob: mocks.render }));
vi.mock("@/libs/orpc/client", () => ({ client: { flags: { get: mocks.flags } } }));

beforeEach(() => {
	vi.resetAllMocks();
	vi.stubGlobal("fetch", mocks.fetch);
	mocks.lostCharacters = null;
	i18n.load("en-US", {});
	i18n.activate("en-US");
	document.documentElement.style.setProperty("--motion-success-hold", "1500ms");
});
afterEach(() => {
	useResumeStore.getState().reset();
	vi.unstubAllGlobals();
	vi.useRealTimers();
	document.documentElement.style.removeProperty("--motion-success-hold");
});
const resume = { name: "Synthetic sample", slug: "sample", data: sampleResumeData };

it("names Arabic CV downloads from the saved document locale", () => {
	const data = structuredClone(defaultResumeData);
	data.metadata.page.locale = "ar-SA";
	data.basics.name = "نورة مثال";
	expect(getDefaultFileName({ name: "Saved draft", slug: "draft", data })).toBe("نورة-مثال-سيرة-ذاتية");
	data.basics.name = "";
	expect(getDefaultFileName({ name: "Saved draft", slug: "draft", data })).toBe("Saved-draft");
	expect(getDefaultFileName({ name: "", slug: "", data })).toBe("سيرة-ذاتية");
});

function openWordCv() {
	const owned = {
		...resume,
		id: "owned",
		data: structuredClone(defaultResumeData),
		tags: [],
		isLocked: false,
		createdAt: new Date(0),
		updatedAt: new Date(1),
	};
	useResumeStore.getState().initialize(owned, "alice");
	useEditorStore.getState().setIdentity({
		ownerId: "alice",
		resumeId: owned.id,
		baseRevision: owned.updatedAt.toISOString(),
		editGeneration: useResumeStore.getState().editGeneration,
	});
	mocks.flags.mockResolvedValue({ resumeDocxAvailable: true });
	return owned;
}

it("fetches Word availability again and downloads a single A05 file", async () => {
	const owned = openWordCv();
	const blob = wordBlob();
	mocks.fetch.mockResolvedValue(wordResponse(blob));
	const { result } = renderHook(() => useResumeExport(owned));
	await act(async () => {
		await Promise.all([result.current.onDownloadDOCX(), result.current.onDownloadDOCX()]);
	});
	expect(mocks.flags).toHaveBeenCalledOnce();
	expect(mocks.fetch).toHaveBeenCalledExactlyOnceWith(
		`/api/openapi/resumes/owned/exports/docx?revision=${encodeURIComponent(owned.updatedAt.toISOString())}`,
		expect.objectContaining({ credentials: "same-origin" }),
	);
	expect(mocks.download).toHaveBeenCalledExactlyOnceWith(blob, "Synthetic-sample.docx");
});

function wordBlob() {
	return new Blob(["PK\x03\x04synthetic"], {
		type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	});
}

function wordResponse(blob: Blob) {
	return { ok: true, blob: async () => blob };
}

it.each([403, 409, 500])("does not announce Word success after HTTP %s", async (status) => {
	const owned = openWordCv();
	mocks.fetch.mockResolvedValue({ ok: false, status });
	const { result } = renderHook(() => useResumeExport(owned));
	await act(async () => void (await result.current.onDownloadDOCX()));
	expect(mocks.download).not.toHaveBeenCalled();
	expect(result.current.downloadState).toBe("failed");
});

it("rejects an empty or non-Word response even when the request succeeds", async () => {
	const owned = openWordCv();
	mocks.fetch.mockResolvedValue(wordResponse(new Blob(["error page"], { type: "text/html" })));
	await expect(downloadWordExport(owned, "CV.docx")).rejects.toThrow();
	expect(mocks.download).not.toHaveBeenCalled();
});

it("does not hand off a Word file after the download panel closes", async () => {
	const owned = openWordCv();
	let active = true;
	mocks.fetch.mockImplementation(async () => {
		active = false;
		return wordResponse(wordBlob());
	});
	await expect(downloadWordExport(owned, "CV.docx", () => active)).resolves.toBe(false);
	expect(mocks.download).not.toHaveBeenCalled();
});

it.each(["flag", "template", "conflict"])("blocks Word for %s before packing", async (reason) => {
	const owned = openWordCv();
	if (reason === "flag") mocks.flags.mockResolvedValue({});
	if (reason === "template") {
		const changed = structuredClone(owned);
		changed.data.metadata.template = "gengar";
		useResumeStore.getState().initialize(changed, "alice");
	}
	if (reason === "conflict") useResumeStore.getState().setSaveStatus("conflict");
	const { result } = renderHook(() => useResumeExport(owned));
	await act(async () => void (await result.current.onDownloadDOCX()));
	expect(mocks.fetch).not.toHaveBeenCalled();
	expect(mocks.download).not.toHaveBeenCalled();
	expect(result.current.downloadState).toBe("failed");
});

it.each(["revision", "owner", "edit"])("discards a packed file after a %s change", async (change) => {
	const owned = openWordCv();
	const { result } = renderHook(() => useResumeExport(owned));
	const packed = wordResponse(wordBlob());
	mocks.fetch.mockImplementation(async () => {
		const state = useResumeStore.getState();
		if (change === "revision") useResumeStore.setState({ acknowledgedUpdatedAt: new Date(2) });
		if (change === "owner") useResumeStore.setState({ ownerId: "bob" });
		if (change === "edit") useResumeStore.setState({ editGeneration: state.editGeneration + 1 });
		return packed;
	});
	await act(async () => void (await result.current.onDownloadDOCX()));
	expect(mocks.fetch).toHaveBeenCalledOnce();
	expect(mocks.download).not.toHaveBeenCalled();
	expect(result.current.downloadState).toBe("failed");
});

it.each([
	{ characters: null, warning: false },
	{ characters: [], warning: true },
	{ characters: ['"₹" (U+20B9)'], warning: true },
])("exports an owned PDF with loss=$characters and warning=$warning", async ({ characters, warning }) => {
	const owned = { ...resume, id: "owned", tags: [], isLocked: false, createdAt: new Date(0), updatedAt: new Date(1) };
	useResumeStore.getState().initialize(owned, "alice");
	useEditorStore.getState().setIdentity({
		ownerId: "alice",
		resumeId: "owned",
		baseRevision: owned.updatedAt.toISOString(),
		editGeneration: useResumeStore.getState().editGeneration,
	});
	mocks.lostCharacters = characters;
	const blob = new Blob(["pdf"]);
	mocks.render.mockResolvedValueOnce(blob);
	await expect(createExportFile(owned, "pdf")).resolves.toBe(blob);
	if (warning) {
		expect(mocks.toast).toHaveBeenCalledWith(
			expect.objectContaining({
				type: "warning",
				id: "pdf-lost-characters",
				description: characters?.length
					? expect.stringContaining('"₹" (U+20B9)')
					: expect.stringContaining("can't display some characters"),
			}),
		);
	} else expect(mocks.toast).not.toHaveBeenCalled();
});

it.each([false, true])(
	"blocks PDF export when conflict arrives before or during rendering (during=%s)",
	async (during) => {
		const owned = { ...resume, id: "owned", tags: [], isLocked: false, createdAt: new Date(0), updatedAt: new Date(1) };
		useResumeStore.getState().initialize(owned, "alice");
		useEditorStore.getState().setIdentity({
			ownerId: "alice",
			resumeId: "owned",
			baseRevision: owned.updatedAt.toISOString(),
			editGeneration: useResumeStore.getState().editGeneration,
		});
		let complete!: (blob: Blob) => void;
		if (during)
			mocks.render.mockReturnValueOnce(
				new Promise((resolve) => {
					complete = resolve;
				}),
			);
		else {
			mocks.render.mockResolvedValueOnce(new Blob(["pdf"]));
			useResumeStore.getState().setSaveStatus("conflict");
		}
		const pending = createExportFile(owned, "pdf");
		if (during) {
			useResumeStore.getState().setSaveStatus("conflict");
			complete(new Blob(["pdf"]));
		}
		await expect(pending).rejects.toThrow();
		if (!during) expect(mocks.render).not.toHaveBeenCalled();
	},
);

it("acknowledges only a completed download and retains its result without racing another request", async () => {
	vi.useFakeTimers();
	let finish!: (file: Blob) => void;
	mocks.render.mockReturnValueOnce(
		new Promise<Blob>((resolve) => {
			finish = resolve;
		}),
	);
	const { result } = renderHook(() => useResumeExport(resume));
	let pending!: Promise<void>;
	act(() => {
		pending = result.current.onDownloadPDF();
		void result.current.onDownloadPDF();
	});
	expect(result.current.downloadState).toBe("pending");
	expect(mocks.render).toHaveBeenCalledTimes(1);
	await act(async () => {
		finish(new Blob(["%PDF"]));
		await pending;
	});
	expect(mocks.download).toHaveBeenCalledTimes(1);
	expect(result.current.downloadState).toBe("ready");
	act(() => vi.advanceTimersByTime(1499));
	expect(result.current.downloadState).toBe("ready");
	act(() => vi.advanceTimersByTime(1));
	expect(result.current.downloadState).toBe("ready");
});
it("never reports ready after rendering or download handoff fails", async () => {
	const { result } = renderHook(() => useResumeExport(resume));
	mocks.render.mockRejectedValueOnce(new Error("Render unavailable"));
	await act(async () => result.current.onDownloadPDF());
	expect(result.current.downloadState).toBe("failed");
	expect(mocks.download).not.toHaveBeenCalled();
	mocks.render.mockResolvedValueOnce(new Blob(["%PDF"]));
	mocks.download.mockImplementationOnce(() => {
		throw new Error("Download blocked");
	});
	await act(async () => result.current.onDownloadPDF());
	expect(result.current.downloadState).toBe("failed");
});

it.each([
	[" سيرة.PDF.pdf ", "Fallback", "سيرة"],
	["CV.pdf.DOCX", "Fallback", "CV"],
	["\u202eCV\u2069\u0000/", "Fallback", "CV"],
	[" .pdf.pdf ", "Fallback", "Fallback"],
	["Sara سارة\u200d-CV.pdf", "Fallback", "Sara سارة\u200d-CV"],
	["", " /سيرة.PDF ", "سيرة"],
	["..", "\u202e/", "Resume"],
])("normalizes a PDF stem %s with the same safe fallback", (value, fallback, expected) => {
	expect(normalizePdfFileNameStem(value, fallback)).toBe(expected);
});

it.each(["resume.pdf.", "resume.PDF... ", "resume.pdf. .PDF. "])(
	"normalizes trailing punctuation after %s",
	(value) => {
		expect(normalizePdfFileNameStem(value, "Fallback")).toBe("resume");
	},
);
