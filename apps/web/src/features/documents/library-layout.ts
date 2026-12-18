import type { DocumentSummary, documentFamilies } from "./filter";
import type { UiLocale } from "@reactive-resume/utils/locale";
import { filterDocuments } from "./filter";

type Family = ReturnType<typeof documentFamilies> extends Map<string, infer Value> ? Value : never;

export type LibraryFolder = ReturnType<typeof folderCover>;

export function familyRows(mainId: string, copies: DocumentSummary[], letters: DocumentSummary[]) {
	const bySource = new Map<string, DocumentSummary>();
	const byJob = new Map<string, DocumentSummary>();
	const copyIds = new Set(copies.filter((item) => item.variantKind === "job").map((item) => item.id));
	const byEdit = (a: DocumentSummary, b: DocumentSummary) => b.updatedAt.getTime() - a.updatedAt.getTime();
	for (const letter of [...letters].sort(byEdit)) {
		const source = letter.sourceResumeId;
		if (source && copyIds.has(source)) {
			if (!bySource.has(source)) bySource.set(source, letter);
		} else if (letter.application && (!source || source === mainId)) {
			if (!byJob.has(letter.application.id)) byJob.set(letter.application.id, letter);
		}
	}
	const matched = new Set<string>();
	const rows = copies.map((document) => {
		const letter =
			document.variantKind === "job"
				? (bySource.get(document.id) ?? byJob.get(document.application?.id ?? ""))
				: undefined;
		if (!letter || matched.has(letter.id)) return { document, letter: undefined };
		matched.add(letter.id);
		return { document, letter };
	});
	return { rows, standalone: letters.filter((letter) => !matched.has(letter.id)) };
}

function folderCover(family: Family, resumesOnly: boolean) {
	const byEdit = (a: DocumentSummary, b: DocumentSummary) => b.updatedAt.getTime() - a.updatedAt.getTime();
	const contents = familyRows(family.main.id, [...family.copies].sort(byEdit), family.letters);
	const rows = [
		...contents.rows,
		...(resumesOnly ? [] : contents.standalone).map((document) => ({ document, letter: undefined })),
	]
		.sort((a, b) => byEdit(a.document, b.document))
		.slice(0, 3);
	const shownCopies = rows.filter(({ document }) => document.type === "resume").length;
	const shownLetters = rows.filter(({ document, letter }) => document.type === "letter" || letter).length;
	return {
		mainName: family.main.name,
		rows,
		resumesOnly,
		copyCount: family.copies.length,
		letterCount: family.letters.length,
		hiddenCopies: family.copies.length - shownCopies,
		hiddenLetters: family.letters.length - shownLetters,
		newest: [...family.copies, ...family.letters].reduce(
			(latest, document) => Math.max(latest, document.updatedAt.getTime()),
			family.main.updatedAt.getTime(),
		),
	};
}

export function indexLibraryFolders(families: ReturnType<typeof documentFamilies>) {
	const all = new Map<string, LibraryFolder>();
	const resumes = new Map<string, LibraryFolder>();
	const nested = new Set<DocumentSummary>();
	for (const family of families.values()) {
		if (!family.copies.length && !family.letters.length) continue;
		all.set(family.main.id, folderCover(family, false));
		resumes.set(family.main.id, folderCover(family, true));
		for (const member of family.copies) nested.add(member);
		for (const member of family.letters) nested.add(member);
	}
	return { all, resumes, nested };
}

export const documentViews = ["folders", "grid", "list"] as const;
export type DocumentView = (typeof documentViews)[number];

export function libraryLayout(
	documents: readonly DocumentSummary[],
	index: ReturnType<typeof indexLibraryFolders>,
	filters: Parameters<typeof filterDocuments>[1],
	locale: UiLocale,
	view: DocumentView,
) {
	const shown = filterDocuments(documents, filters, locale);
	if (
		view !== "folders" ||
		filters.type === "letter" ||
		filters.kind === "copies" ||
		filters.q.trim() ||
		filters.tags.length ||
		filters.public
	)
		return { documents: shown, folders: new Map<string, LibraryFolder>(), folderCount: 0 };

	const folders = filters.type === "resume" ? index.resumes : index.all;
	const covers = shown.filter((document) => !index.nested.has(document));
	if (filters.sort === "edited") {
		const lastEdit = (item: DocumentSummary) =>
			(item.type === "resume" ? folders.get(item.id)?.newest : undefined) ?? item.updatedAt.getTime();
		covers.sort((a, b) => lastEdit(b) - lastEdit(a));
	}
	const folderDocuments: DocumentSummary[] = [];
	const singleDocuments: DocumentSummary[] = [];
	for (const document of covers) {
		const group = document.type === "resume" && folders.has(document.id) ? folderDocuments : singleDocuments;
		group.push(document);
	}
	return {
		documents: [...folderDocuments, ...singleDocuments],
		folders,
		folderCount: folderDocuments.length,
	};
}
