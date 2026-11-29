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
	extractPdfText: vi.fn(),
	saveDraft: vi.fn(),
	navigate: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => api.navigate,
	useRouteContext: () => ({ session: { user: { id: "owner" } } }),
}));
vi.mock("@/features/resume/import/review-draft", async (original) => ({
	...(await original<typeof import("@/features/resume/import/review-draft")>()),
	saveReviewDraft: api.saveDraft,
}));
vi.mock("@/features/resume/import/pdf-text", () => ({ extractPdfText: api.extractPdfText }));
vi.mock("@/libs/orpc/client", () => ({
	client: { resume: { import: api.importResume }, ai: { parsePdf: api.parsePdf, parseDocx: api.parseDocx } },
	orpc: {
		aiProviders: {
			list: { queryOptions: () => ({ queryKey: ["providers"], queryFn: api.providers, retry: false }) },
		},
		documents: { key: () => ["documents"] },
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
function mount(file: File, applicationId?: string) {
	return render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<Dialog open>
					<NewDocumentDialog data={{ file, ...(applicationId ? { applicationId } : {}) }} />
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
it("keeps Word unavailable without a provider lookup or model call", async () => {
	mount(new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "resume.docx"));
	const alert = await screen.findByRole("alert");
	expect(within(alert).getByText("Choose a readable PDF. Word import is not available.")).toBeVisible();
	expect(screen.getByRole("button", { name: "Upload an existing CV" })).toBeEnabled();
	expect(api.navigate).not.toHaveBeenCalled();
	expect(api.providers).not.toHaveBeenCalled();
	expect(api.parseDocx).not.toHaveBeenCalled();
	expect(api.extractPdfText).not.toHaveBeenCalled();
	expect(api.importResume).not.toHaveBeenCalled();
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
