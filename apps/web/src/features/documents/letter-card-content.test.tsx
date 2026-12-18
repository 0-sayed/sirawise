// @vitest-environment happy-dom
import type { DocumentSummary } from "./filter";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { documentFamilies } from "./filter";
import { FolderTab } from "./folder-card";
import { DocumentApplication, DocumentMetadata, getDocumentFact } from "./letter-card-content";
import { indexLibraryFolders, libraryLayout } from "./library-layout";
import { getUiLocaleMessages } from "@/libs/locale";

it("picks one useful fact, preferring a job to the source CV", () => {
	const main = { ...document, id: "main", type: "resume", variantKind: "base", name: "Sayed Ashraf--------=" } as const;
	const copy = { ...main, id: "copy", variantKind: "language", baseResumeId: main.id } as const;
	const letter = { ...document, sourceResumeId: main.id };
	expect(getDocumentFact(main)).toBeUndefined();
	expect(getDocumentFact(copy, main)).toEqual({ kind: "source", name: main.name, id: main.id });
	expect(getDocumentFact(letter, main)).toEqual({ kind: "source", name: main.name, id: main.id });
	expect(getDocumentFact(letter, { ...main, name: "CV · English · العربية" })).toEqual({
		kind: "source",
		name: "CV · العربية",
		id: main.id,
	});
	expect(
		getDocumentFact(
			{ ...copy, application: { id: "job", role: "Engineer", company: "شركة", status: "interview" } },
			main,
		),
	).toEqual({ kind: "job", name: "Engineer · شركة" });
	expect(getDocumentFact({ ...copy, baseResumeName: main.name })).toEqual({
		kind: "source",
		name: main.name,
		id: undefined,
	});
});
const reads = vi.hoisted(() =>
	vi.fn(() => {
		throw new Error("Per-card document/history/words request forbidden");
	}),
);
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		coverLetters: {
			getById: { queryOptions: reads },
			listVersions: { queryOptions: reads },
			getVersion: { queryOptions: reads },
		},
		applications: { list: { queryOptions: reads } },
	},
}));
vi.mock("@/features/letters/compose", () => ({ letterWordsQueryOptions: reads, letterPageData: reads }));
const document: DocumentSummary = {
	type: "letter",
	id: "letter",
	name: "My saved title",
	tags: [],
	isLocked: false,
	isPublic: false,
	slug: null,
	trashedAt: null,
	createdAt: new Date(),
	updatedAt: new Date(),
	application: null,
	metadata: { template: "onyx", locale: "en-US", accent: defaultResumeData.metadata.design.colors.primary },
	letterStatus: "draft",
};
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});
function show(item: DocumentSummary) {
	return render(
		<I18nProvider i18n={i18n}>
			<DocumentMetadata document={item} />
			<DocumentApplication document={item} />
		</I18nProvider>,
	);
}
it("uses summary-only draft identity and no unlinked placeholder", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	show(document);
	expect(screen.getByText("Draft")).toBeVisible();
	expect(screen.getByText("English")).toBeVisible();
	expect(screen.queryByText("Not linked")).not.toBeInTheDocument();
	expect(reads).not.toHaveBeenCalled();
});
it("uses the saved sent identity and linked stage without loading draft/history bodies", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	show({
		...document,
		letterStatus: "sent",
		application: { id: "job", company: "شركة", role: "Engineer", status: "interview" },
	});
	expect(screen.getByText("Sent")).toBeVisible();
	expect(screen.getByText("Engineer · شركة")).toHaveAttribute("dir", "auto");
	expect(reads).not.toHaveBeenCalled();
});
it.each(["ar-SA", "en-US"] as const)(
	"%s: keeps saved language and names independent of interface locale",
	async (locale) => {
		i18n.loadAndActivate(await getUiLocaleMessages(locale));
		show({
			...document,
			metadata: { template: "onyx", accent: defaultResumeData.metadata.design.colors.primary, locale: "ar-SA" },
		});
		expect(screen.getByText("العربية")).toHaveAttribute("aria-label", locale === "ar-SA" ? "العربية" : "Arabic");
		expect(reads).not.toHaveBeenCalled();
	},
);
it("does not invent language or status when unavailable", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	show({ ...document, metadata: null, letterStatus: null });
	expect(screen.queryByText("English")).not.toBeInTheDocument();
	expect(screen.queryByText("Draft")).not.toBeInTheDocument();
	expect(screen.queryByText("Not linked")).not.toBeInTheDocument();
});

it("keeps a full accessible count on the family button when the Main CV filter is active", async () => {
	i18n.loadAndActivate(await getUiLocaleMessages("en-US"));
	const main: DocumentSummary = { ...document, id: "main", type: "resume", variantKind: "base" };
	const documents = [
		main,
		{ ...main, id: "copy", variantKind: "job" as const, baseResumeId: main.id },
		{ ...document, sourceResumeId: main.id },
	];
	const { folders } = libraryLayout(
		documents,
		indexLibraryFolders(documentFamilies(documents)),
		{
			type: "resume",
			kind: "main",
			q: "",
			tags: [],
			sort: "edited",
		},
		"en-US",
		"folders",
	);
	const folder = folders.get(main.id);
	if (!folder) throw new Error("Expected a folder for the main CV");
	const openFamily = vi.fn();
	render(
		<I18nProvider i18n={i18n}>
			<FolderTab folder={folder} name={main.name} onOpen={openFamily} />
		</I18nProvider>,
	);
	const button = screen.getByRole("button", { name: `Show the group for ${main.name}, 1 copy · 1 letter` });
	expect(button.textContent).toMatch(/1\s*1/);
	expect(button).not.toHaveTextContent("Main CV");
	button.click();
	expect(openFamily).toHaveBeenCalledOnce();
});
