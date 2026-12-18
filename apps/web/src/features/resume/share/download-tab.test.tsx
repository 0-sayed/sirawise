import type { PdfFinding } from "@reactive-resume/resume/ats-pdf";
// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi, beforeEach } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { DownloadTab, getExportFormats, FileNameField, FormatRadioGroup } from "./download-tab";
const mocks = vi.hoisted(() => ({
	generate: vi.fn(),
	download: vi.fn(),
	toast: vi.fn(),
	saveStatus: "saved",
	pdfState: "complete",
	blockers: true,
	moreFindings: [] as PdfFinding[],
	word: vi.fn(),
	wordAvailable: false,
	ownerId: "alice",
	template: "onyx" as "onyx" | "gengar",
	locale: "en-US",
}));
vi.mock("@/features/resume/builder/draft", () => ({
	useCurrentResume: () => ({
		id: "resume",
		data: {
			...defaultResumeData,
			metadata: {
				...defaultResumeData.metadata,
				template: mocks.template,
				page: { ...defaultResumeData.metadata.page, locale: mocks.locale },
			},
		},
	}),
	useResumeStore: Object.assign((select: (state: { saveStatus: string }) => unknown) => select(mocks), {
		getState: () => mocks,
	}),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
	...(await importOriginal<typeof import("@tanstack/react-router")>()),
	useRouteContext: () => ({ flags: { resumeDocxAvailable: mocks.wordAvailable } }),
}));
vi.mock("@/features/resume/editor/check/use-readiness", () => ({
	useReadiness: () => ({
		results: { pdf: { state: mocks.pdfState } },
		pdfReport: {
			findings: [...mocks.moreFindings, ...(mocks.blockers ? [{ code: "NO_EMAIL", severity: "blocker" }] : [])],
			tips: [],
		},
	}),
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: [] }) }));
vi.mock("@/features/applications/queries", () => ({ applicationsListQueryOptions: () => ({}) }));
vi.mock("@/features/letters/export", () => ({ createLetterFile: vi.fn(), letterFileName: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({ client: {} }));
vi.mock("@reactive-resume/ui/components/toast", () => ({ toast: { add: mocks.toast } }));
vi.mock("@reactive-resume/utils/file", () => ({ downloadWithAnchor: mocks.download }));
vi.mock("@/features/resume/export/use-resume-export", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/features/resume/export/use-resume-export")>()),
	downloadResumeFile: async (resume: unknown, format: "pdf" | "docx", filename: string, isActive: () => boolean) => {
		if (format === "docx") return mocks.word(resume, filename, isActive);
		const blob = await mocks.generate();
		if (!isActive()) return false;
		mocks.download(blob, filename);
		return true;
	},
	getDefaultFileName: () => "resume",
	sanitizeFileName: (v: string) => v,
}));
beforeEach(() => {
	vi.resetAllMocks();
	mocks.saveStatus = "saved";
	mocks.pdfState = "complete";
	mocks.blockers = true;
	mocks.moreFindings = [];
	mocks.wordAvailable = false;
	mocks.template = "onyx";
	mocks.locale = "en-US";
	i18n.load("en", {});
	i18n.activate("en");
});
it("disables an already open export sheet when a save conflict arrives", () => {
	const view = render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);
	expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
	mocks.saveStatus = "conflict";
	view.rerender(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);
	expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
	fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
	expect(mocks.generate).not.toHaveBeenCalled();
});
it("offers PDF and disabled Word only until A05", () => {
	expect(getExportFormats().map((v) => v.id)).toEqual(["pdf", "docx"]);
	expect(getExportFormats().find((v) => v.id === "docx")?.disabled).toBe(true);
});
it("keeps PDF available with findings, reports failure honestly, and retries the actual download", async () => {
	i18n.load("en", {});
	i18n.activate("en");
	mocks.generate.mockRejectedValueOnce(new Error("Export unavailable"));
	render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);
	expect(screen.getByRole("button", { name: "Download Word" })).toBeDisabled();
	expect(screen.getByText("Add an email address")).toBeVisible();
	fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
	const failure = await screen.findByText(/file could not be generated/);
	expect(failure.closest('[role="alert"]')).toHaveTextContent("Download failed.");
	expect(mocks.download).not.toHaveBeenCalled();
	const blob = new Blob(["synthetic-pdf"]);
	mocks.generate.mockResolvedValueOnce(blob);
	fireEvent.click(screen.getByRole("button", { name: "Try again" }));
	await waitFor(() => expect(mocks.download).toHaveBeenCalledWith(blob, "resume.pdf"));
	expect(screen.queryByRole("link", { name: "Donate" })).toBeNull();
	expect(screen.queryByRole("link", { name: /Discord/ })).toBeNull();
});

it("keeps blockers visible and groups extra findings before download", () => {
	mocks.moreFindings = [
		{ code: "NO_EXPERIENCE_SECTION", severity: "warning", category: "sections" },
		{ code: "NO_EDUCATION_SECTION", severity: "warning", category: "sections" },
		{ code: "NO_SKILLS_SECTION", severity: "warning", category: "sections" },
	];
	render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);
	expect(screen.getByText("Add an email address")).toBeVisible();
	const other = screen.getByRole("button", { name: "More options" });
	expect(other).toHaveAttribute("aria-expanded", "false");
	expect(screen.queryByText("Add a skills heading")).not.toBeInTheDocument();
	fireEvent.click(other);
	expect(screen.getByText("Add a skills heading")).toBeVisible();
	expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
});

it.each(["en-US", "ar-SA"])(
	"downloads Word in %s with one extension and Word-specific success copy",
	async (locale) => {
		mocks.wordAvailable = true;
		mocks.locale = locale;
		let finish!: (result: boolean) => void;
		mocks.word.mockReturnValue(
			new Promise<boolean>((resolve) => {
				finish = resolve;
			}),
		);
		render(
			<I18nProvider i18n={i18n}>
				<DownloadTab onReview={() => {}} />
			</I18nProvider>,
		);
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();

		expect(screen.getByText("ATS found a possible reading blocker.")).toBeVisible();
		fireEvent.click(screen.getByRole("button", { name: "More options" }));
		fireEvent.change(screen.getByRole("textbox", { name: "File name" }), { target: { value: "sample.docx.DOCX" } });
		const button = screen.getByRole("button", { name: "Download Word" });
		fireEvent.click(button);
		expect(button.querySelector('[data-slot="action-feedback"]')).toHaveAttribute("data-state", "pending");
		expect(button).toHaveTextContent("Preparing Word file…");
		expect(button).toBeDisabled();
		fireEvent.click(button);
		expect(mocks.word).toHaveBeenCalledTimes(1);
		finish(true);
		await screen.findByText(/Your Word file is ready/);
		expect(mocks.word).toHaveBeenCalledWith(
			expect.objectContaining({ id: "resume" }),
			"sample.docx",
			expect.any(Function),
		);
	},
);

it.each([
	["gengar", "en-US"],
	["onyx", "fr-FR"],
] as const)("explains why Word is unavailable for %s and %s", (template, locale) => {
	mocks.wordAvailable = true;
	mocks.template = template;
	mocks.locale = locale;
	render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);
	expect(screen.getByRole("button", { name: "Download Word" })).toBeDisabled();
	expect(screen.getByText("Choose a single-column Onyx template and Arabic or English for Word.")).toBeVisible();
	fireEvent.click(screen.getByRole("button", { name: "More options" }));
	expect(screen.getByText(/Word requires single-column Onyx/)).toBeVisible();
});

it("offers retry and a working PDF download after Word generation fails", async () => {
	mocks.wordAvailable = true;
	mocks.word.mockRejectedValue(new Error("Synthetic Word failure"));
	const pdf = new Blob(["%PDF"]);
	mocks.generate.mockResolvedValue(pdf);
	render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);

	fireEvent.click(screen.getByRole("button", { name: "Download Word" }));
	fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
	await waitFor(() => expect(mocks.word).toHaveBeenCalledTimes(2));
	fireEvent.click(await screen.findByRole("button", { name: /^Download PDF$/ }));
	await waitFor(() => expect(mocks.download).toHaveBeenCalledExactlyOnceWith(pdf, "resume.pdf"));
	expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
	expect(mocks.toast).not.toHaveBeenCalled();
});

it("shows the current PDF blocker advisory and allows downloading", () => {
	const review = vi.fn();
	render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={review} />
		</I18nProvider>,
	);
	expect(screen.getByText("ATS found a possible reading blocker.")).toBeVisible();
	expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
	fireEvent.click(screen.getByRole("button", { name: "Review" }));
	expect(review).toHaveBeenCalledOnce();
});
it.each(["stale", "checking", "failed", "not-checked"])("does not show old blockers for %s", (state) => {
	mocks.pdfState = state;
	render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);
	expect(screen.queryByText("ATS found a possible reading blocker.")).not.toBeInTheDocument();
});

it("keeps raw typing until blur and freezes the actual filename for an in-flight download", async () => {
	let finish!: (blob: Blob) => void;
	mocks.generate.mockReturnValueOnce(
		new Promise<Blob>((resolve) => {
			finish = resolve;
		}),
	);
	render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);
	fireEvent.click(screen.getByRole("button", { name: "More options" }));
	const input = screen.getByRole("textbox", { name: "File name" });
	fireEvent.change(input, { target: { value: " سيرة.PDF.pdf " } });
	expect(input).toHaveValue(" سيرة.PDF.pdf ");
	fireEvent.blur(input);
	expect(input).toHaveValue("سيرة");
	const previewStem = screen.getByText("سيرة", { selector: "bdi" });
	expect(previewStem).toHaveAttribute("dir", "auto");
	expect(previewStem.parentElement).toHaveAttribute("dir", "ltr");
	expect(previewStem.parentElement).toHaveTextContent("سيرة.pdf");
	expect(screen.getByText(".pdf", { selector: "bdi" })).toHaveAttribute("dir", "ltr");
	fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
	fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
	fireEvent.change(input, { target: { value: "Later" } });
	finish(new Blob(["PDF"]));
	await waitFor(() => expect(mocks.download).toHaveBeenCalledWith(expect.any(Blob), "سيرة.pdf"));
	expect(mocks.generate).toHaveBeenCalledOnce();
});
it("retains the filename after failure and offers one primary retry", async () => {
	mocks.generate.mockRejectedValueOnce(new Error("offline"));
	render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);
	fireEvent.click(screen.getByRole("button", { name: "More options" }));
	fireEvent.change(screen.getByRole("textbox"), { target: { value: "سارة CV" } });
	fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
	await screen.findByRole("button", { name: "Try again" });
	expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
	expect(screen.getByRole("textbox")).toHaveValue("سارة CV");
});
it.each(["not-checked", "checking", "complete", "partial", "skipped", "stale", "failed"])(
	"keeps free download available for %s readiness",
	(state) => {
		mocks.pdfState = state;
		mocks.blockers = false;
		render(
			<I18nProvider i18n={i18n}>
				<DownloadTab onReview={() => {}} />
			</I18nProvider>,
		);
		expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
		if (state !== "complete") expect(screen.queryByText("Review is complete. PDF download is free.")).toBeNull();
	},
);
it("retains generic letter format choices and filename callback behavior", () => {
	const change = vi.fn();
	render(
		<I18nProvider i18n={i18n}>
			<FormatRadioGroup
				formats={[
					{ id: "pdf", label: "PDF", extension: ".pdf", icon: "file-pdf", description: "PDF" },
					{ id: "md", label: "Markdown", extension: ".md", icon: "file-text", description: "Text" },
				]}
				value="pdf"
				onChange={vi.fn()}
			/>
			<FileNameField value="Letter" onChange={change} extension=".md" hint="Letter filename" />
		</I18nProvider>,
	);
	expect(screen.getAllByRole("radio")).toHaveLength(2);
	fireEvent.change(screen.getByRole("textbox"), { target: { value: "Letter/" } });
	expect(change).toHaveBeenCalledWith("Letter/");
});

it.each([
	["checking", "Checking PDF readability…"],
	["stale", "ATS check is out of date."],
	["failed", "ATS check failed."],
])("puts PDF and %s ATS status ahead of collapsed settings", (state, status) => {
	mocks.pdfState = state;
	render(
		<I18nProvider i18n={i18n}>
			<DownloadTab onReview={() => {}} />
		</I18nProvider>,
	);
	const download = screen.getByRole("button", { name: "Download PDF" });
	const more = screen.getByRole("button", { name: "More options" });
	expect(download.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect(screen.getByText(status)).toBeVisible();
	expect(screen.queryByRole("textbox", { name: "File name" })).not.toBeInTheDocument();
});
