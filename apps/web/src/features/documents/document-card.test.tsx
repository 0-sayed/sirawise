import type { DocumentSummary } from "./filter";
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { DocumentFamilyContext } from "./cv-kind";
import { DocumentCard, DocumentRow } from "./document-card";
import { documentFamilies } from "./filter";
import { FolderContents, FolderTab } from "./folder-card";
import { indexLibraryFolders } from "./library-layout";
import { TrashDocumentRow } from "./trash-row";
import { getUiLocaleMessages } from "@/libs/locale";
const actions = vi.hoisted(() => ({
	restore: vi.fn(),
	purge: vi.fn(),
	download: vi.fn(),
	menu: vi.fn<(props: Parameters<typeof import("./document-actions").DocumentMenuContent>[0]) => null>(() => null),
}));
const rendering = vi.hoisted(() => ({
	pdf: vi.fn<(data: unknown) => Promise<Blob>>(),
	raster: vi.fn<(pdf: Blob) => Promise<string>>(),
}));
vi.mock("@/features/resume/export/pdf-document", () => ({ createResumePdfBlob: rendering.pdf }));
vi.mock("@/features/resume/preview/pdf-thumbnail", () => ({
	createPdfFirstPageImageUrl: rendering.raster,
	releaseThumbnailUrls: vi.fn(),
}));
vi.mock("./document-actions", () => ({
	useDocumentActions: () => actions,
	useDocumentPdfMenuAction: () => ({ onSelect: actions.download }),
	DocumentMenuContent: actions.menu,
	DocumentMenuItems: () => null,
}));
vi.mock("@/features/locale/provider", () => ({ useUiLocale: () => ({ locale: "en-US" }) }));
vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => vi.fn(),
	Link: ({
		children,
		to,
		params: _params,
		...props
	}: import("react").ComponentProps<"a"> & { to: string; params: unknown }) => (
		<a href={to} {...props}>
			{children}
		</a>
	),
}));
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});
const item: DocumentSummary = {
	id: "cv",
	type: "resume",
	name: "Synthetic CV",
	tags: [],
	trashedAt: new Date(),
	application: null,
	isLocked: false,
	isPublic: false,
	slug: null,
	createdAt: new Date(),
	updatedAt: new Date(),
	metadata: { template: "onyx", locale: "en-US", accent: defaultResumeData.metadata.design.colors.primary },
	letterStatus: null,
};
function show(days = 30, trashed = true) {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	render(
		<I18nProvider i18n={i18n}>
			{trashed ? (
				<ul>
					<TrashDocumentRow
						document={{ ...item, trashedAt: new Date(Date.now() - (30 - days) * 86400000) }}
						onTags={vi.fn()}
						onLink={vi.fn()}
					/>
				</ul>
			) : (
				<table>
					<tbody>
						<DocumentRow document={{ ...item, trashedAt: null }} onTags={vi.fn()} onLink={vi.fn()} />
					</tbody>
				</table>
			)}
		</I18nProvider>,
	);
}
it("makes both trash actions discoverable without hover or a menu", async () => {
	show();
	fireEvent.click(screen.getByRole("button", { name: "Restore" }));
	expect(actions.restore).toHaveBeenCalledWith(expect.objectContaining({ id: "cv" }));
	await waitFor(() => expect(screen.getByRole("button", { name: "Delete forever" })).toBeEnabled());
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
	});
	expect(actions.purge).toHaveBeenCalledWith(expect.objectContaining({ id: "cv" }));
	expect(screen.queryByText("—")).not.toBeInTheDocument();
});
it("labels remaining retention once without numeric overlap", () => {
	show(2);
	expect(screen.getByText("Deletes in 2 days")).toBeVisible();
});
it("keeps active documents linked to the editor with their ordinary options menu", () => {
	show(30, false);
	expect(screen.getByRole("link", { name: "Synthetic CV" })).toHaveAttribute("href", "/builder/$resumeId");
	expect(screen.getByRole("button", { name: "More actions" })).toBeVisible();
	expect(screen.queryByRole("button", { name: "Restore" })).not.toBeInTheDocument();
	expect(screen.queryByRole("button", { name: "Delete forever" })).not.toBeInTheDocument();
});

// These literal expectations cover Arabic dual, few and many rather than interpolating a bare noun.
it.each([
	[1, "يوم واحد حتى الحذف"],
	[2, "يومان حتى الحذف"],
	[3, "3 أيام حتى الحذف"],
	[10, "10 أيام حتى الحذف"],
	[11, "11 يومًا حتى الحذف"],
	[30, "30 يومًا حتى الحذف"],
])("inflects Arabic retention at %s days", async (days, label) => {
	show(Number(days));
	await act(async () => i18n.loadAndActivate(await getUiLocaleMessages("ar-SA")));
	expect(screen.getByText(String(label), { exact: true })).toBeVisible();
});

it("identifies an active CV with the shared accessible type marker", () => {
	show(30, false);
	expect(screen.getAllByLabelText("CV", { selector: '[data-slot="document-type"]' })).toHaveLength(1);
});

it.each(["ar-SA", "en-US"] as const)(
	"%s: uses compact saved identity without rendering or translating document content",
	async (locale) => {
		i18n.loadAndActivate(await getUiLocaleMessages(locale));
		const name = "سيرة عربية · English product operations title that remains complete and accessible";
		const { container } = render(
			<I18nProvider i18n={i18n}>
				<DocumentCard document={{ ...item, name, trashedAt: null }} onTags={vi.fn()} onLink={vi.fn()} />
			</I18nProvider>,
		);
		const link = screen.getByRole("link", { name });
		expect(screen.getByRole("article", { name })).toContainElement(link);
		expect(link).toHaveAttribute("href", "/builder/$resumeId");
		expect(link).toHaveAttribute("dir", "auto");
		expect(screen.queryByText("Onyx")).not.toBeInTheDocument();
		expect(container.querySelector('[data-slot="document-template"]')).toBeNull();
		expect(container.querySelector('[aria-hidden="true"][data-kind] svg')).toBeInTheDocument();
		expect(screen.getByText("English")).toBeVisible();
		expect(container.querySelectorAll("img, canvas")).toHaveLength(0);
		expect(container.querySelectorAll('[data-slot="document-type"]')).toHaveLength(0);
		expect(screen.queryByText(/Open document|pages/)).not.toBeInTheDocument();
		const menu = screen.getByRole("button", { name: "More actions" });
		expect(menu).toHaveAttribute("data-size", "icon-sm");
		expect(link.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		fireEvent.focus(link);
		expect(await screen.findByRole("tooltip")).toHaveTextContent(name);
		expect(rendering.pdf).not.toHaveBeenCalled();
		expect(rendering.raster).not.toHaveBeenCalled();
	},
);

it("selects through the stretched link without navigating or swallowing the checkbox", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const select = vi.fn();
	render(
		<I18nProvider i18n={i18n}>
			<DocumentCard
				selecting
				document={{ ...item, trashedAt: null }}
				onSelectedChange={select}
				onTags={vi.fn()}
				onLink={vi.fn()}
			/>
		</I18nProvider>,
	);
	expect(fireEvent.click(screen.getByRole("link", { name: item.name }))).toBe(false);
	expect(select).toHaveBeenCalledWith(true);
	expect(screen.getByRole("checkbox").closest('[data-slot="document-card-selection"]')).not.toBeNull();
	select.mockClear();
	fireEvent.click(screen.getByRole("checkbox"));
	expect(select).toHaveBeenCalledOnce();
});

it.each([true, false])("shows the Type cell only when requested (%s) and preserves mobile details", (showType) => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const { container } = render(
		<I18nProvider i18n={i18n}>
			<table>
				<tbody>
					<DocumentRow
						showType={showType}
						document={{
							...item,
							trashedAt: null,
							type: "letter",
							letterStatus: "sent",
							application: { id: "job", role: "Engineer", company: "شركة", status: "interview" },
						}}
						onTags={vi.fn()}
						onLink={vi.fn()}
					/>
				</tbody>
			</table>
		</I18nProvider>,
	);
	expect(container.querySelectorAll('[data-slot="document-type"]')).toHaveLength(showType ? 1 : 0);
	expect(screen.getByText("English")).toBeInTheDocument();
	expect(screen.getByText("Sent")).toBeInTheDocument();
	expect(screen.getAllByText("Engineer · شركة").length).toBeGreaterThan(0);
	expect(screen.queryByText("Not linked")).not.toBeInTheDocument();
});

it("keeps unavailable identity neutral and shows both saved company and role", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	render(
		<I18nProvider i18n={i18n}>
			<DocumentCard
				document={{
					...item,
					trashedAt: null,
					metadata: null,
					application: { id: "job", company: "شركة", role: "Engineer", status: "saved" },
				}}
				onTags={vi.fn()}
				onLink={vi.fn()}
			/>
		</I18nProvider>,
	);
	expect(screen.queryByText("Onyx")).not.toBeInTheDocument();
	expect(screen.queryByText("English")).not.toBeInTheDocument();
	expect(screen.getByText("Engineer · شركة")).toHaveAttribute("dir", "auto");
});

it("shows saved tags on the wide card in their own text direction", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	render(
		<I18nProvider i18n={i18n}>
			<DocumentCard
				wide
				document={{ ...item, variantKind: "base", tags: ["بحث"], trashedAt: null }}
				onTags={vi.fn()}
				onLink={vi.fn()}
			/>
		</I18nProvider>,
	);
	expect(screen.getByText("#بحث")).toHaveAttribute("dir", "auto");
});

it("shows the linked job, main CV and a single language label on a letter card", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const main = { ...item, name: "Main CV" };
	render(
		<I18nProvider i18n={i18n}>
			<DocumentFamilyContext
				value={{ families: new Map(), letterRoots: new Map([["letter", main]]), kind: "all", openFamily: vi.fn() }}
			>
				<DocumentCard
					document={{
						...item,
						id: "letter",
						type: "letter",
						trashedAt: null,
						letterStatus: "sent",
						application: { id: "job", role: "Engineer", company: "شركة", status: "interview" },
					}}
					onTags={vi.fn()}
					onLink={vi.fn()}
				/>
			</DocumentFamilyContext>
		</I18nProvider>,
	);
	expect(screen.getAllByText("English")).toHaveLength(1);
	expect(screen.getByText("Engineer · شركة")).toHaveAttribute("dir", "auto");
	expect(screen.getByText("Main CV")).toBeVisible();
	expect(screen.getByText("Sent")).toBeVisible();
});

it("omits zero letter counts and distinguishes same-name copies without losing the saved name", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const main: DocumentSummary = { ...item, id: "main", name: "Shared CV", trashedAt: null, variantKind: "base" };
	const members: DocumentSummary[] = [
		{ ...main, id: "translated", variantKind: "language", baseResumeId: main.id },
		{
			...main,
			id: "job",
			variantKind: "job",
			baseResumeId: main.id,
			application: { id: "role", role: "Designer", company: "", status: "applied" },
		},
		{ ...main, id: "plain", variantKind: "job", baseResumeId: main.id },
	];
	const folder = indexLibraryFolders(documentFamilies([main, ...members])).all.get(main.id);
	if (!folder) throw new Error("Expected a folder for the main CV");
	render(
		<I18nProvider i18n={i18n}>
			<FolderTab folder={folder} name={main.name} onOpen={vi.fn()} />
			<FolderContents folder={folder} onOpen={vi.fn()} />
		</I18nProvider>,
	);
	expect(screen.getAllByRole("button", { name: "More actions" })).toHaveLength(folder.rows.length);
	expect(screen.queryByText("0")).toBeNull();
	for (const button of screen.getAllByRole("button", { name: /Show the group/ })) {
		const chevron = button.querySelector('[data-icon="caret-right"]');
		expect(chevron).toHaveClass("rtl:-scale-x-100");
		expect(chevron).not.toHaveClass("rtl:rotate-180");
	}
	for (const title of ["Designer", "English copy", "Copy"]) {
		expect(screen.getByText(title, { exact: true })).toBeVisible();
		expect(screen.getByRole("link", { name: new RegExp(`${title}.*Shared CV`) })).toBeVisible();
	}
});

it("uses folder names, company and distinct timestamps on family rows", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const copy = { ...item, name: "Shared CV", variantKind: "job" as const };
	const members = [
		{
			...copy,
			id: "first",
			updatedAt: new Date(2026, 11, 17, 9),
			application: { id: "job", role: "Designer", company: "Synthetic Studio", status: "applied" as const },
		},
		{ ...copy, id: "second", updatedAt: new Date(2026, 11, 17, 13), variantKind: "language" as const },
		{ ...copy, id: "third", updatedAt: new Date(2026, 11, 17, 14) },
	];
	render(
		<I18nProvider i18n={i18n}>
			{members.map((document) => (
				<DocumentCard
					key={document.id}
					document={document}
					familyMember
					familyMainName="Shared CV"
					showFamilyTime
					onSelectedChange={vi.fn()}
					onTags={vi.fn()}
					onLink={vi.fn()}
				/>
			))}
			<DocumentCard
				document={{ ...item, id: "letter", type: "letter", name: "Synthetic cover letter" }}
				familyMember
				onSelectedChange={vi.fn()}
				onTags={vi.fn()}
				onLink={vi.fn()}
			/>
		</I18nProvider>,
	);
	for (const title of ["Designer", "English copy", "Copy"])
		expect(screen.getByText(title, { exact: true })).toBeVisible();
	expect(screen.getByText("Synthetic Studio", { exact: true })).toBeVisible();
	expect(
		new Set(
			[...document.querySelectorAll('[data-document-id]:not([data-document-id="letter"]) time')].map(
				(time) => time.textContent,
			),
		).size,
	).toBe(3);
	expect(screen.queryByRole("button", { name: "Download PDF" })).not.toBeInTheDocument();
});

it("keeps compact selection beside the menu without a separate copy action", () => {
	const onSelectedChange = vi.fn();
	render(
		<I18nProvider i18n={i18n}>
			<DocumentCard
				document={{ ...item, variantKind: "base" }}
				onSelectedChange={onSelectedChange}
				onTags={vi.fn()}
				onLink={vi.fn()}
			/>
		</I18nProvider>,
	);
	const checkbox = screen.getByRole("checkbox");
	expect(checkbox.closest("header")).toContainElement(screen.getByRole("button", { name: "More actions" }));
	expect(screen.queryByRole("button", { name: "Copy for a job" })).not.toBeInTheDocument();
	fireEvent.click(checkbox);
	expect(onSelectedChange.mock.calls.map(([checked]) => checked)).toEqual([true]);
});

it("keeps the main CV copy action out of the family row", () => {
	render(
		<I18nProvider i18n={i18n}>
			<DocumentCard document={{ ...item, variantKind: "base" }} wide familyMember onTags={vi.fn()} onLink={vi.fn()} />
		</I18nProvider>,
	);
	expect(screen.queryByText("Copy for a job")).not.toBeInTheDocument();
	expect(screen.getByRole("button", { name: "More actions" })).toBeVisible();
});

it("leaves room for a grid title by keeping PDF download inside the menu", () => {
	render(
		<I18nProvider i18n={i18n}>
			<DocumentCard document={{ ...item, variantKind: "base", trashedAt: null }} onTags={vi.fn()} onLink={vi.fn()} />
		</I18nProvider>,
	);

	expect(screen.getByRole("link", { name: "Synthetic CV" })).toHaveAttribute("dir", "auto");
	expect(screen.queryByRole("button", { name: "Download PDF" })).not.toBeInTheDocument();
});

it.each(["base", "language", "job", "letter"] as const)("offers PDF download in the %s card and list menus", (kind) => {
	const document: DocumentSummary = kind === "letter" ? { ...item, type: "letter" } : { ...item, variantKind: kind };
	actions.menu.mockClear();
	render(
		<I18nProvider i18n={i18n}>
			<DocumentCard document={document} onTags={vi.fn()} onLink={vi.fn()} />
			<table>
				<tbody>
					<DocumentRow document={document} onTags={vi.fn()} onLink={vi.fn()} />
				</tbody>
			</table>
		</I18nProvider>,
	);

	expect(screen.queryByRole("button", { name: "Download PDF" })).not.toBeInTheDocument();
	const menus = actions.menu.mock.calls.map(([props]) => props).filter((props) => props.variant !== "context");
	expect(menus).toHaveLength(2);
	for (const menu of menus) menu.pdfDownload.onSelect();
	expect(actions.download).toHaveBeenCalledTimes(2);
});
