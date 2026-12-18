import type { ReviewDraft } from "./review-draft";
// @vitest-environment happy-dom
import type { Messages } from "@lingui/core";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DocxImportError } from "@reactive-resume/import/docx-zip";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { Dialog } from "@reactive-resume/ui/components/dialog";
import { StartCvDialog } from "./start";
import { useDialogStore } from "@/dialogs/store";
import { getUiLocaleMessages } from "@/libs/locale";
const mocks = vi.hoisted(() => ({
	create: vi.fn(),
	list: vi.fn(),
	usageOptions: vi.fn(),
	linkApplication: vi.fn(),
	navigate: vi.fn(),
	readResumeFile: vi.fn(),
	detectImportKind: vi.fn(),
	saveReviewDraft: vi.fn<(draft: ReviewDraft) => Promise<void>>(),
}));
vi.mock("./read-file", async (importOriginal) => ({
	...(await importOriginal<typeof import("./read-file")>()),
	detectNativeImportKind: mocks.detectImportKind,
	readResumeFile: mocks.readResumeFile,
}));
vi.mock("./review-draft", async (importOriginal) => ({
	...(await importOriginal<typeof import("./review-draft")>()),
	saveReviewDraft: mocks.saveReviewDraft,
}));
vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => mocks.navigate,
	useRouteContext: () => ({ session: { user: { id: "owner" } } }),
}));
vi.mock("@/libs/orpc/client", () => ({
	client: { resume: { create: mocks.create, list: mocks.list }, documents: { linkApplication: mocks.linkApplication } },
	orpc: {
		ai: {
			usage: { get: { queryOptions: mocks.usageOptions } },
		},
		documents: { counts: { queryKey: () => ["documents", "counts"] }, key: () => ["documents"] },
		applications: { key: () => ["applications"] },
	},
}));
beforeEach(() => {
	vi.resetAllMocks();
	mocks.usageOptions.mockReturnValue({ queryKey: ["ai-usage"], initialData: {}, queryFn: async () => ({}) });
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	useDialogStore.getState().openDialog("document.new", undefined);
});

it.each([
	["legacy.doc", "File type not supported", "save it as .docx"],
	["macros.docm", "Files with macros are not supported", "without macros"],
	["broken.docx", "We couldn't read this file", "The Word file could not be read."],
	["image-only.docx", "No selectable text found", "with selectable text"],
] as const)("shows a specific title and recovery actions for %s", async (name, title, explanation) => {
	const upload = renderImport();
	const { detectNativeImportKind } = await vi.importActual<typeof import("./read-file")>("./read-file");
	mocks.detectImportKind.mockImplementationOnce(
		name === "image-only.docx" ? async () => "docx" : detectNativeImportKind,
	);
	mocks.readResumeFile.mockRejectedValueOnce(new DocxImportError("image-only"));
	upload(name);
	const alert = await screen.findByRole("alert");
	expect(alert.querySelector('[data-slot="alert-title"]')).toHaveTextContent(title);
	expect(alert).toHaveTextContent(explanation);
	expect(within(alert).getByRole("button", { name: "Choose a file" })).toBeEnabled();
	expect(within(alert).getByRole("button", { name: "Write from scratch" })).toBeEnabled();
	expect(screen.queryByRole("button", { name: "Continue to review" })).not.toBeInTheDocument();
});

it("shows one picker for a rejected file type", async () => {
	const upload = renderImport();
	mocks.detectImportKind.mockResolvedValue(null);
	upload("rejected.txt");
	const alert = await screen.findByRole("alert");
	expect(alert).toHaveTextContent("File type not supported");
	expect(screen.getByText("rejected.txt")).toBeVisible();
	expect(screen.getByRole("button", { name: "Choose another file" })).toBeEnabled();
	expect(screen.queryByRole("button", { name: "Replace file" })).not.toBeInTheDocument();
});

it("names a PDF parse failure and offers another file or manual entry", async () => {
	const upload = renderImport();
	mocks.detectImportKind.mockResolvedValue("pdf");
	const { readResumeFile } = await vi.importActual<typeof import("./read-file")>("./read-file");
	mocks.readResumeFile.mockImplementationOnce(readResumeFile);
	upload("broken.pdf");
	const alert = await screen.findByRole("alert");
	expect(alert.querySelector('[data-slot="alert-title"]')).toHaveTextContent("PDF could not be read");
	expect(within(alert).getByRole("button", { name: "Choose a file" })).toBeEnabled();
	expect(within(alert).getByRole("button", { name: "Write from scratch" })).toBeEnabled();
	expect(screen.queryByRole("button", { name: "Continue to review" })).not.toBeInTheDocument();
});

it("isolates the Word tokens in Arabic legacy-file recovery", async () => {
	i18n.loadAndActivate(await getUiLocaleMessages("ar-SA"));
	const upload = renderImport();
	const { detectNativeImportKind } = await vi.importActual<typeof import("./read-file")>("./read-file");
	mocks.detectImportKind.mockImplementationOnce(detectNativeImportKind);
	upload("legacy.doc");
	const alert = await screen.findByRole("alert");
	expect(alert.querySelector('[data-slot="alert-title"]')).toHaveTextContent("نوع الملف غير مدعوم");
	expect(alert.textContent).toContain("افتح الملف في \u2066Word\u2069 واحفظه باسم\u00a0\u2066.docx\u2069\u00a0أولاً.");
});

it("reviews Word text in the chosen CV language without adding a page count", async () => {
	const text = "نورة مثال\nالملخص\nطورت الأدوات";
	renderImport();
	mocks.detectImportKind.mockResolvedValue("docx");
	mocks.readResumeFile.mockImplementation(async (_file, _kind, options) => {
		options.onDocxSource({
			sourceText: "نُورة مثال\nالملخص\nطوّرت الأدوات",
			parseText: text,
			locale: "ar-SA",
			partial: true,
		});
		return structuredClone(defaultResumeData);
	});
	const file = new File(["PK"], "fictional.docx");
	const input = screen.getByRole("dialog").querySelector('input[type="file"]');
	if (!input) throw new Error("Missing CV upload input");
	fireEvent.change(input, { target: { files: [file] } });
	await screen.findByText("fictional.docx");
	const change = await screen.findByRole("button", { name: "Change" });
	fireEvent.click(change);
	expect(screen.getByRole("radio", { name: "Arabic" })).toHaveFocus();
	fireEvent.click(screen.getByRole("radio", { name: "English" }));
	fireEvent.click(screen.getByRole("button", { name: /review/i }));
	await waitFor(() =>
		expect(mocks.saveReviewDraft).toHaveBeenCalledWith(
			expect.objectContaining({
				file,
				docxSourceText: expect.stringContaining("طوّرت"),
				partial: true,
				pages: [{ page: 1, text }],
				initial: expect.objectContaining({
					metadata: expect.objectContaining({ page: expect.objectContaining({ locale: "en-US" }) }),
				}),
			}),
		),
	);
	expect(screen.queryByText(/^1 page$/u)).not.toBeInTheDocument();
});

function renderImport() {
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient()}>
				<Dialog open>
					<StartCvDialog data={{ intent: "improve" }} />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	mocks.detectImportKind.mockResolvedValue("pdf");
	return (name: string) => {
		const file = new File([new Uint8Array(2048)], name, { type: "application/pdf" });
		const input = screen.getByRole("dialog").querySelector('input[type="file"]');
		if (!input) throw new Error("Missing CV upload input");
		fireEvent.change(input, { target: { files: [file] } });
		return file;
	};
}

const arabicCvText = "مهندس برمجيات بخبرة في تطوير التطبيقات";

function deferredRead() {
	let resolve = () => {};
	const promise = new Promise<void>((complete) => {
		resolve = complete;
	});
	return { promise, resolve };
}

function mockExtraction(text: string, ready = Promise.resolve()) {
	mocks.readResumeFile.mockImplementationOnce(async (_file, _kind, options) => {
		await ready;
		options.onCoverage({ partial: false, pages: [{ page: 1, text }], flaggedPages: [], pageCount: 3 });
		return structuredClone(defaultResumeData);
	});
}

it("suggests Arabic from the extracted text and saves the user's later English selection", async () => {
	const upload = renderImport();
	mockExtraction(arabicCvText);
	const file = upload("arabic.pdf");

	const continueButton = await screen.findByRole("button", { name: "Continue to review" });
	const summary = screen.getByRole("status");
	expect(summary).toHaveTextContent("CV language: Arabic · detected automatically");
	const fileName = screen.getByText("arabic.pdf", { exact: true });
	expect(fileName).toHaveAttribute("dir", "auto");
	expect(fileName).toHaveAttribute("title", "arabic.pdf");
	expect(fileName).toHaveClass("truncate");
	expect(screen.getByText("2 KB", { exact: true })).toHaveAttribute("dir", "ltr");
	expect(screen.getByText(/3 pages/u)).toBeVisible();
	expect(fileName.compareDocumentPosition(summary)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	expect(summary.compareDocumentPosition(continueButton)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
	expect(mocks.navigate).not.toHaveBeenCalled();
	expect(mocks.saveReviewDraft).not.toHaveBeenCalled();

	fireEvent.click(screen.getByRole("button", { name: "Change" }));
	expect(screen.getByRole("radio", { name: "Arabic" })).toBeChecked();
	fireEvent.click(screen.getByRole("radio", { name: "English" }));
	expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
	fireEvent.click(continueButton);
	await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
	expect(mocks.saveReviewDraft).toHaveBeenCalledWith(
		expect.objectContaining({
			file,
			pages: [{ page: 1, text: arabicCvText }],
			initial: expect.objectContaining({
				metadata: expect.objectContaining({ page: expect.objectContaining({ locale: "en-US" }) }),
			}),
		}),
	);
});

it("shows only the upload step before extraction completes", async () => {
	const upload = renderImport();
	expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
	expect(screen.queryByRole("button", { name: "Continue to review" })).not.toBeInTheDocument();

	const read = deferredRead();
	mockExtraction(arabicCvText, read.promise);
	upload("arabic.pdf");
	await screen.findByText("Reading the file");
	expect(screen.getByText("arabic.pdf", { exact: true })).toBeVisible();
	expect(screen.getByRole("button", { name: "Replace file" })).toBeDisabled();
	expect(screen.queryByText(/3 pages/u)).not.toBeInTheDocument();
	expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();

	read.resolve();
	await screen.findByRole("button", { name: "Continue to review" });
});

it("offers the interface language after inconclusive detection on a replacement PDF", async () => {
	const upload = renderImport();
	mockExtraction(arabicCvText);
	upload("arabic.pdf");
	const change = await screen.findByRole("button", { name: "Change" });
	fireEvent.click(change);
	expect(screen.getByRole("radio", { name: "Arabic" })).toBeChecked();
	const replace = screen.getByRole("button", { name: "Replace file" });
	const picker = vi.spyOn(screen.getByLabelText("Choose a file to import"), "click");
	fireEvent.click(replace);
	expect(picker).toHaveBeenCalledOnce();

	mockExtraction("");
	const replacement = new File(["%PDF-"], "mixed.pdf", { type: "application/pdf" });
	fireEvent.drop(screen.getByText("arabic.pdf", { exact: true }), { dataTransfer: { files: [replacement] } });
	const continueButton = await screen.findByRole("button", { name: "Continue to review" });
	const fileName = screen.getByText("mixed.pdf", { exact: true });
	const language = screen.getByRole("radiogroup");
	expect(fileName.compareDocumentPosition(language)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	expect(language.compareDocumentPosition(continueButton)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	expect(screen.queryByText("arabic.pdf", { exact: true })).not.toBeInTheDocument();
	expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
	expect(screen.queryByRole("button", { name: "Change" })).not.toBeInTheDocument();
	expect(continueButton).toBeEnabled();
	fireEvent.click(continueButton);
	await waitFor(() =>
		expect(mocks.saveReviewDraft).toHaveBeenCalledWith(
			expect.objectContaining({
				file: replacement,
				initial: expect.objectContaining({
					metadata: expect.objectContaining({ page: expect.objectContaining({ locale: "en-US" }) }),
				}),
			}),
		),
	);
});

it("announces detection in the interface language and keeps that language when opening review", async () => {
	const catalogs = import.meta.glob<{ messages: Messages }>("../../../../locales/*.po");
	const load = catalogs["../../../../locales/ar-SA.po"];
	if (!load) throw new Error("Arabic catalog was not found");
	const { messages } = await load();
	i18n.loadAndActivate({ locale: "ar-SA", messages });

	const upload = renderImport();
	mockExtraction("Software engineer and product designer");
	upload("english.pdf");

	const continueButton = await screen.findByRole("button", { name: "متابعة إلى المراجعة" });
	expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
	expect(screen.getByRole("status")).toHaveTextContent("لغة السيرة الذاتية: الإنجليزية · تم تحديدها تلقائيًا");
	expect(screen.getByRole("button", { name: "استبدال الملف" })).toBeEnabled();
	fireEvent.click(continueButton);
	await waitFor(() =>
		expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { locale: "ar-SA" } })),
	);
});

it.each([
	["create", "Create a new CV", "Create CV", "Upload an existing CV"],
	["improve", "Improve my existing CV", "Upload an existing CV", "Create CV"],
] as const)(
	"opens only the %s action and saves nothing on opening or cancellation",
	(intent, title, action, absent) => {
		render(
			<I18nProvider i18n={i18n}>
				<QueryClientProvider client={new QueryClient()}>
					<Dialog
						open
						onOpenChange={(open) => {
							if (!open) useDialogStore.getState().closeDialog();
						}}
					>
						<StartCvDialog data={{ intent }} />
					</Dialog>
				</QueryClientProvider>
			</I18nProvider>,
		);
		expect(screen.getByRole("heading", { name: title })).toBeVisible();
		if (intent === "create") expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
		else expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: action })).toBeEnabled();
		expect(screen.queryByRole("button", { name: absent })).toBeNull();
		if (intent === "improve") {
			const picker = screen.getByLabelText("Choose a file to import");
			const choose = vi.spyOn(picker, "click");
			expect(choose).not.toHaveBeenCalled();
			fireEvent.click(screen.getByRole("button", { name: action }));
			expect(choose).toHaveBeenCalledOnce();
		}
		fireEvent.click(screen.getByRole("button", { name: "Close" }));
		expect(mocks.create).not.toHaveBeenCalled();
		expect(mocks.navigate).not.toHaveBeenCalled();
		expect(useDialogStore.getState().open).toBe(false);
	},
);
it("names the 1 main CV limit and opens the existing CV instead of retrying creation", async () => {
	mocks.create.mockRejectedValue(
		new ORPCError("PRECONDITION_FAILED", {
			data: { reason: "BASE_CV_LIMIT", allowance: { limit: 1, used: 1, reserved: 0, remaining: 0 } },
		}),
	);
	mocks.list.mockResolvedValue([
		{ id: "existing", name: "My CV", variantKind: "base" },
		{ id: "copy", name: "English copy", variantKind: "language" },
	]);
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient()}>
				<Dialog open>
					<StartCvDialog />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	fireEvent.click(screen.getByRole("button", { name: /^Write from scratch/ }));
	await screen.findByText(/includes one main CV/);
	expect(screen.queryByText("1 of 1 main CVs used.")).not.toBeInTheDocument();
	await waitFor(() => expect(screen.getByRole("button", { name: "Open existing CV" })).toBeEnabled());
	expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
	fireEvent.click(screen.getByRole("button", { name: "Open existing CV" }));
	expect(mocks.navigate).toHaveBeenCalledWith({
		to: "/builder/$resumeId",
		params: { resumeId: "existing" },
		search: { mode: "write", locale: "en-US" },
	});
});

it("shows an over-limit recovery before creation while leaving upload available", async () => {
	const queryClient = new QueryClient();
	queryClient.setQueryData(["ai-usage"], { baseCvs: { limit: 1, used: 105 } });
	mocks.list.mockResolvedValue([{ id: "existing", name: "My CV", variantKind: "base" }]);
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<Dialog open>
					<StartCvDialog />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	expect(screen.getByText("Your plan includes one main CV. You already have one.")).toBeVisible();
	expect(screen.queryByText(/105/)).not.toBeInTheDocument();
	expect(screen.queryByRole("button", { name: /^Write from scratch/ })).not.toBeInTheDocument();
	expect(screen.getByRole("button", { name: /^Upload/ })).toBeEnabled();
	await waitFor(() => expect(screen.getByRole("button", { name: "Open existing CV" })).toBeEnabled());
	expect(mocks.create).not.toHaveBeenCalled();
});

it("waits for the allowance before displaying the available start choices", async () => {
	const queryClient = new QueryClient();
	let resolveAllowance!: (usage: { baseCvs: { limit: number; used: number } }) => void;
	const allowance = new Promise<{ baseCvs: { limit: number; used: number } }>((resolve) => {
		resolveAllowance = resolve;
	});
	mocks.usageOptions.mockReturnValue({ queryKey: ["ai-usage"], queryFn: () => allowance });
	mocks.list.mockResolvedValue([{ id: "existing", name: "My CV", variantKind: "base" }]);

	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<Dialog open>
					<StartCvDialog />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);

	expect(screen.getByRole("dialog", { name: "How would you like to start?" })).toBeVisible();
	expect(screen.queryByRole("button", { name: /^Write from scratch/ })).not.toBeInTheDocument();
	expect(screen.queryByRole("button", { name: /^Upload an existing CV/ })).not.toBeInTheDocument();

	resolveAllowance({ baseCvs: { limit: 1, used: 1 } });
	expect(await screen.findByRole("button", { name: /^Upload an existing CV/ })).toBeVisible();
	expect(screen.getByText("Your plan includes one main CV. You already have one.")).toBeVisible();
});

it("keeps a supplied file ready for review while the allowance loads", async () => {
	const queryClient = new QueryClient();
	const pending = deferredRead();
	mocks.usageOptions.mockReturnValue({ queryKey: ["ai-usage"], queryFn: () => pending.promise });
	mocks.detectImportKind.mockResolvedValue("pdf");
	mockExtraction(arabicCvText);
	const file = new File(["Synthetic CV"], "Arabic operations CV.pdf", { type: "application/pdf" });

	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<Dialog open>
					<StartCvDialog data={{ file }} />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);

	expect(await screen.findByRole("button", { name: "Continue to review" })).toBeEnabled();
	expect(screen.getByText(file.name, { exact: true })).toHaveAttribute("dir", "auto");
});

it("keeps an upload-only dialog focused on upload when usage is cached", () => {
	const queryClient = new QueryClient();
	queryClient.setQueryData(["ai-usage"], { baseCvs: { limit: 1, used: 105 } });
	mocks.list.mockResolvedValue([{ id: "existing", name: "My CV", variantKind: "base" }]);
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<Dialog open>
					<StartCvDialog data={{ intent: "improve" }} />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	expect(screen.getByRole("button", { name: /^Upload/ })).toBeEnabled();
	expect(screen.queryByText("Main CV limit reached")).not.toBeInTheDocument();
	expect(mocks.list).not.toHaveBeenCalled();
});
it.each(["ar-SA", "en-US"])(
	"manual creates an empty %s CV and opens the first guided step without review",
	async (locale) => {
		mocks.create.mockResolvedValue("new-cv");
		render(
			<I18nProvider i18n={i18n}>
				<QueryClientProvider client={new QueryClient()}>
					<Dialog open>
						<StartCvDialog />
					</Dialog>
				</QueryClientProvider>
			</I18nProvider>,
		);
		fireEvent.click(screen.getByRole("radio", { name: locale === "ar-SA" ? "Arabic" : "English" }));
		fireEvent.click(screen.getByRole("button", { name: /^Write from scratch/ }));
		await waitFor(() =>
			expect(mocks.navigate).toHaveBeenCalledWith({
				to: "/builder/$resumeId/guided/$step",
				params: { resumeId: "new-cv", step: "job-title" },
				search: { locale: "en-US" },
			}),
		);
		expect(mocks.create).toHaveBeenCalledWith(
			expect.objectContaining({ locale, empty: true, withSampleData: false }),
			expect.anything(),
		);
		expect(screen.queryByText("Review imported information")).not.toBeInTheDocument();
	},
);
it("groups language before matching option cards and keeps upload limits and file action together", () => {
	const { container } = render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient()}>
				<Dialog open>
					<StartCvDialog />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	const choices = container.ownerDocument.querySelectorAll('[data-slot="action-choice"]');
	expect(choices).toHaveLength(2);
	const create = screen.getByRole("button", { name: /^Write from scratch/ });
	const upload = screen.getByRole("button", { name: /^Upload an existing CV/ });
	expect([...choices]).toEqual([create, upload]);
	expect(create).toHaveAttribute("data-appearance", "card");
	expect(upload).toHaveAttribute("data-appearance", "card");
	expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
	expect(upload).toHaveTextContent("Choose a file or drop it here.");
	const requirements = screen.getByRole("list", { name: "File requirements" });
	expect(upload).toContainElement(requirements);
	expect(upload).toHaveAccessibleDescription(/PDF or Word/);
	expect(
		within(requirements)
			.getAllByRole("listitem")
			.map((item) => item.textContent),
	).toEqual(["PDF or Word", "Max 25 MB", "30 PDF pages"]);
	expect(within(requirements).getByText("25 MB")).toHaveAttribute("dir", "ltr");
	expect(within(requirements).getByText("25 MB").tagName).toBe("BDI");
	expect(upload).not.toHaveTextContent("Scanned");
	expect(upload).not.toHaveTextContent("unfinished review");
	fireEvent.dragOver(upload);
	expect(upload).toHaveAttribute("data-dragging", "true");
	expect(upload).toHaveClass("bg-accent-soft");
	fireEvent.dragLeave(upload);
	expect(upload).not.toHaveAttribute("data-dragging");
	expect(requirements).toHaveTextContent("Max 25 MB");
	const picker = screen.getByLabelText("Choose a file to import");
	expect(picker.getAttribute("accept")?.split(",")).toEqual(
		expect.arrayContaining([
			".pdf",
			".docx",
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		]),
	);
	const choose = vi.spyOn(picker, "click");
	fireEvent.click(upload);
	expect(choose).toHaveBeenCalledOnce();
	expect(
		screen.getByRole("radiogroup", { name: "CV language" }).compareDocumentPosition(upload) &
			Node.DOCUMENT_POSITION_FOLLOWING,
	).toBeTruthy();
	expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
});

it("keeps the Arabic size value and unit together while retaining the page-count wording", async () => {
	const catalogs = import.meta.glob<{ messages: Messages }>("../../../../locales/*.po");
	const load = catalogs["../../../../locales/ar-SA.po"];
	if (!load) throw new Error("Arabic catalog is missing");
	const { messages } = await load();
	i18n.loadAndActivate({ locale: "ar-SA", messages });
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient()}>
				<Dialog open>
					<StartCvDialog />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	const requirements = screen.getByRole("list", { name: "متطلبات الملف" });
	const size = within(requirements).getByText("25 MB");
	expect(size.tagName).toBe("BDI");
	expect(size).toHaveAttribute("dir", "ltr");
	expect(
		within(requirements)
			.getAllByRole("listitem")
			.map((item) => item.textContent),
	).toEqual(["\u2066PDF\u2069 أو \u2066Word\u2069", "حتى 25 MB", "30 صفحة \u2066PDF\u2069"]);
});

it("offers creation retry after a manual start fails, rather than opening the file picker", async () => {
	mocks.create.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("new-cv");
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient()}>
				<Dialog open>
					<StartCvDialog />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	fireEvent.click(screen.getByRole("button", { name: /^Write from scratch/ }));
	expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
	fireEvent.click(screen.getByRole("button", { name: "Try again" }));
	await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
	expect(mocks.create).toHaveBeenCalledTimes(2);
});

it("blocks dialog dismissal while manual creation is pending and opens the created CV", async () => {
	let complete!: (id: string) => void;
	mocks.create.mockReturnValue(
		new Promise<string>((resolve) => {
			complete = resolve;
		}),
	);
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient()}>
				<Dialog open>
					<StartCvDialog />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	fireEvent.click(screen.getByRole("button", { name: /^Write from scratch/ }));
	fireEvent.click(screen.getByRole("button", { name: /^Write from scratch/ }));
	expect(mocks.create).toHaveBeenCalledOnce();
	const cancelDismissal = vi.fn();
	useDialogStore.getState().onOpenChange(false, { cancel: cancelDismissal });
	await waitFor(() => expect(cancelDismissal).toHaveBeenCalledOnce());
	expect(useDialogStore.getState().open).toBe(true);
	expect(mocks.create.mock.calls[0]?.[1].signal.aborted).toBe(false);
	complete("new-cv");
	await waitFor(() =>
		expect(mocks.navigate).toHaveBeenCalledWith({
			to: "/builder/$resumeId/guided/$step",
			params: { resumeId: "new-cv", step: "job-title" },
			search: { locale: "en-US" },
		}),
	);
	expect(useDialogStore.getState().open).toBe(false);
});

it("links a manually created CV to the application that opened the chooser before navigating", async () => {
	mocks.create.mockResolvedValue("new-cv");
	mocks.linkApplication.mockImplementation(async () => {
		expect(mocks.navigate).not.toHaveBeenCalled();
	});
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient()}>
				<Dialog open>
					<StartCvDialog data={{ applicationId: "saved-job" }} />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	fireEvent.click(screen.getByRole("button", { name: /^Write from scratch/ }));
	await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
	expect(mocks.linkApplication).toHaveBeenCalledWith(
		{ type: "resume", id: "new-cv", applicationId: "saved-job" },
		expect.anything(),
	);
});
