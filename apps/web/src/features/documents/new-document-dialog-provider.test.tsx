// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Dialog } from "@reactive-resume/ui/components/dialog";

const api = vi.hoisted(() => ({
	providers: vi.fn(),
	importResume: vi.fn(),
	parsePdf: vi.fn(),
	parseDocx: vi.fn(),
	extractDocx: vi.fn(),
	extractPdfText: vi.fn(),
	saveDraft: vi.fn(),
	navigate: vi.fn(),
	copyForJob: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => api.navigate,
	useRouteContext: () => ({ session: { user: { id: "owner" } } }),
}));
vi.mock("@/features/resume/import/review-draft", async (original) => ({
	...(await original<typeof import("@/features/resume/import/review-draft")>()),
	saveReviewDraft: api.saveDraft,
}));
vi.mock("@/features/resume/import/docx-extract-client", () => ({ extractDocxParts: api.extractDocx }));
vi.mock("@/features/resume/import/pdf-text", () => ({ extractPdfText: api.extractPdfText }));
vi.mock("@/libs/orpc/client", () => ({
	client: { resume: { import: api.importResume }, ai: { parsePdf: api.parsePdf, parseDocx: api.parseDocx } },
	orpc: {
		ai: { usage: { get: { queryOptions: () => ({ queryKey: ["ai-usage"], queryFn: async () => ({}) }) } } },
		aiProviders: {
			list: { queryOptions: () => ({ queryKey: ["providers"], queryFn: api.providers, retry: false }) },
		},
		documents: {
			key: () => ["documents"],
			counts: { queryKey: () => ["documents", "counts"] },
			list: { queryOptions: () => ({ queryKey: ["documents", "list"], queryFn: async () => [] }) },
			copyForJob: { mutationOptions: () => ({ mutationFn: api.copyForJob }) },
		},
		applications: {
			key: () => ["applications"],
			list: { queryOptions: () => ({ queryKey: ["applications", "list"], queryFn: async () => [] }) },
		},
		resume: { create: { mutationOptions: () => ({ mutationFn: vi.fn() }) } },
		coverLetters: { create: { mutationOptions: () => ({ mutationFn: vi.fn() }) } },
	},
}));

import { NewDocumentDialog } from "./new-document-dialog";
import { useDialogStore } from "@/dialogs/store";
import { getUiLocaleMessages } from "@/libs/locale";

let queryClient: QueryClient;
beforeEach(() => {
	vi.clearAllMocks();
	useDialogStore.getState().openDialog("document.new", undefined);
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	api.providers.mockRejectedValue(new Error("Provider lookup offline"));
	api.importResume.mockResolvedValue("imported-resume");
	const lines = ["Alex Morgan", "alex@example.test", "Product Manager", "Experience", "Customer research"];
	api.extractPdfText.mockResolvedValue({
		lines,
		paragraphUnits: lines.map((text, index) => ({
			text,
			role: text === "Experience" ? "heading" : "line",
			recovery: "exact",
			sourceLineIds: [`1:${index}`],
		})),
		partial: false,
		quality: { tier: "accept", pages: [], reasons: [] },
		pages: [{ page: 1, text: lines.join("\n") }],
	});
});
afterEach(() => {
	cleanup();
	queryClient.clear();
});
function mount(file: File, applicationId?: string, copy = false) {
	return render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<Dialog open>
					<NewDocumentDialog
						data={{ file, ...(copy ? { step: "copy" as const } : {}), ...(applicationId ? { applicationId } : {}) }}
					/>
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
}

it("reads PDF natively and hands off to the review route without server persistence or a provider", async () => {
	const file = new File(["%PDF-test"], "resume.pdf", { type: "application/pdf" });
	mount(file, "application-1");
	const continueButton = await screen.findByRole("button", { name: "Continue to review" });
	expect(api.saveDraft).not.toHaveBeenCalled();
	expect(api.navigate).not.toHaveBeenCalled();
	fireEvent.click(continueButton);

	await waitFor(() =>
		expect(api.navigate).toHaveBeenCalledWith({
			to: "/dashboard/import/$flowId",
			params: { flowId: expect.any(String) },
			search: { locale: "en-US" },
		}),
	);
	expect(api.saveDraft).toHaveBeenCalledWith(
		expect.objectContaining({
			ownerId: "owner",
			applicationId: "application-1",
			file,
			state: expect.objectContaining({
				data: expect.objectContaining({ basics: expect.objectContaining({ name: "Alex Morgan" }) }),
			}),
		}),
	);
	expect(api.providers).not.toHaveBeenCalled();
	expect(api.extractPdfText).toHaveBeenCalledWith(file, expect.any(AbortSignal));
	expect(api.importResume).not.toHaveBeenCalled();
	expect(api.parsePdf).not.toHaveBeenCalled();
	expect(screen.queryByRole("heading", { name: "Review imported information" })).not.toBeInTheDocument();
});
it.each(["preselected", "copy"])("routes a %s Word file through review", async (entry) => {
	const file = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "fictional.docx");
	const types = "http://schemas.openxmlformats.org/package/2006/content-types";
	const rels = "http://schemas.openxmlformats.org/package/2006/relationships";
	const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
	const encoded = new TextEncoder();
	api.extractDocx.mockResolvedValue(
		new Map([
			[
				"[Content_Types].xml",
				encoded.encode(
					`<Types xmlns="${types}"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
				),
			],
			[
				"_rels/.rels",
				encoded.encode(
					`<Relationships xmlns="${rels}"><Relationship Id="main" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
				),
			],
			[
				"word/document.xml",
				encoded.encode(
					`<w:document xmlns:w="${word}"><w:body><w:p><w:r><w:t>Nora Example</w:t></w:r></w:p><w:p><w:r><w:t>Built fictional tools for a software team.</w:t></w:r></w:p></w:body></w:document>`,
				),
			],
		]),
	);
	mount(file, "fictional-application", entry === "copy");
	await screen.findByText("fictional.docx");
	fireEvent.click(await screen.findByRole("button", { name: /review/i }));
	await waitFor(() =>
		expect(api.saveDraft).toHaveBeenCalledWith(
			expect.objectContaining({
				file,
				applicationId: "fictional-application",
				docxSourceText: expect.stringContaining("Nora Example"),
			}),
		),
	);
	expect(api.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/dashboard/import/$flowId" }));
	expect(api.providers).not.toHaveBeenCalled();
	expect(api.parseDocx).not.toHaveBeenCalled();
	expect(api.copyForJob).not.toHaveBeenCalled();
	expect(api.extractPdfText).not.toHaveBeenCalled();
	expect(api.importResume).not.toHaveBeenCalled();
});

it.each([
	["legacy.doc", "File type not supported", "save it as .docx"],
	["macros.docm", "Files with macros are not supported", "without macros"],
	["broken.docx", "We couldn't read this file", "The Word file could not be read."],
] as const)("explains why %s cannot open from the new document dialog", async (name, title, explanation) => {
	mount(new File(["broken"], name), undefined, true);
	expect(await screen.findByRole("heading", { name: title })).toBeVisible();
	expect(screen.getByRole("alert")).toHaveTextContent(explanation);
	expect(screen.getByRole("button", { name: "Choose another file" })).toBeEnabled();
	expect(screen.getByRole("button", { name: "Start blank" })).toBeEnabled();
});

it.each([
	["en-US", "This PDF is a scan", "Choose a file", "Write from scratch"],
	["ar-SA", "ملف PDF هذا ممسوح ضوئيًا", "اختر ملفًا", "الكتابة من الصفر"],
] as const)("shows translated scan recovery actions in %s", async (locale, message, chooseFile, write) => {
	i18n.loadAndActivate(await getUiLocaleMessages(locale));
	api.extractPdfText.mockResolvedValue({
		lines: [],
		paragraphUnits: [],
		partial: false,
		quality: { tier: "reject", pages: [], reasons: [{ code: "scan", page: 1 }] },
		pages: [],
	});
	mount(new File(["%PDF-test"], "scan.pdf", { type: "application/pdf" }));
	const description = await screen.findByText(new RegExp(message, "u"));
	const alert = description.closest<HTMLElement>('[data-slot="alert"]');
	if (!alert) throw new Error("Missing scan recovery notice");
	expect(within(alert).getByRole("button", { name: chooseFile })).toBeEnabled();
	expect(within(alert).getByRole("button", { name: write })).toBeEnabled();
	expect(api.navigate).not.toHaveBeenCalled();
});
