import type { RouterOutput } from "@/libs/orpc/client";
import type { UiLocale } from "@reactive-resume/utils/locale";
import { displayDocumentName } from "@reactive-resume/utils/string";
import { countDocumentTags, normalizeSearchText } from "@reactive-resume/utils/ui-format";

export type DocumentSummary = RouterOutput["documents"]["list"][number];
export type DocumentTypeFilter = "all" | "resume" | "letter";
export type DocumentKindFilter = "all" | "main" | "copies";
export type DocumentSort = "edited" | "name" | "created";

type DocumentFilters = {
	type: DocumentTypeFilter;
	kind?: DocumentKindFilter | undefined;
	q: string;
	tags: readonly string[];
	sort: DocumentSort;
	/** Only resumes whose public link is on. */
	public?: boolean | undefined;
};

/** Search covers titles, tags and linked applications; every chosen tag must be on the document, and Public keeps shared resumes. */
export function filterDocuments(documents: readonly DocumentSummary[], filters: DocumentFilters, uiLocale: UiLocale) {
	const byName = new Intl.Collator(uiLocale, { sensitivity: "variant", numeric: true });
	const compareText = (value: string) => normalizeSearchText(value).toLocaleLowerCase(uiLocale);
	const query = compareText(filters.q.trim());

	return documents
		.filter((document) => filters.type === "all" || document.type === filters.type)
		.filter((document) => {
			if (filters.type !== "resume" || !filters.kind || filters.kind === "all") return true;
			return filters.kind === "main" ? document.variantKind === "base" : isResumeCopy(document);
		})
		.filter((document) => filters.tags.every((tag) => document.tags.includes(tag)))
		.filter((document) => !filters.public || document.isPublic)
		.filter((document) => {
			if (!query) return true;
			const haystack = [
				displayDocumentName(document.name, "library"),
				...document.tags,
				document.application?.company,
				document.application?.role,
			];
			return haystack.some((text) => text !== undefined && compareText(text).includes(query));
		})
		.sort((a, b) => {
			const primary =
				filters.sort === "name"
					? byName.compare(a.name, b.name)
					: filters.sort === "created"
						? b.createdAt.getTime() - a.createdAt.getTime()
						: b.updatedAt.getTime() - a.updatedAt.getTime();
			return primary || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.type.localeCompare(b.type, "en-US"));
		});
}

/** Every tag in use, alphabetically; the tag chips appear only when there are some. */
export const collectTags = (documents: readonly DocumentSummary[], uiLocale: UiLocale) =>
	[...new Set(documents.flatMap((document) => document.tags))].sort(
		new Intl.Collator(uiLocale, { numeric: true, sensitivity: "variant" }).compare,
	);

export const collectTagCounts = (documents: readonly DocumentSummary[]) => countDocumentTags(documents);

/** Days until a document in Trash is deleted for good (at least 0). */
export function daysLeftInTrash(trashedAt: Date, now = Date.now()) {
	const left = trashedAt.getTime() + 30 * 24 * 60 * 60 * 1000 - now;
	return Math.max(0, Math.ceil(left / (24 * 60 * 60 * 1000)));
}

/** A resume's public address, or null while its link is off. */
export const publicResumeUrl = (document: DocumentSummary, username: string | null | undefined) =>
	document.type === "resume" && document.isPublic && document.slug && username
		? `${window.location.origin}/${username}/${document.slug}`
		: null;

export function isResumeCopy(document: DocumentSummary) {
	return document.variantKind === "language" || document.variantKind === "job";
}

type DocumentFamily = {
	main: DocumentSummary;
	copies: DocumentSummary[];
	letters: DocumentSummary[];
};

export function documentFamilies(documents: readonly DocumentSummary[]) {
	const families = new Map<string, DocumentFamily>();
	const resumes = new Map<string, DocumentSummary>();
	const jobs = new Map<string, Set<string>>();
	for (const document of documents) {
		if (document.type !== "resume") continue;
		resumes.set(document.id, document);
		if (document.variantKind === "base" && !document.trashedAt) {
			families.set(document.id, { main: document, copies: [], letters: [] });
		}
	}
	for (const resume of resumes.values()) {
		if (resume.trashedAt) continue;
		const family = families.get(resume.baseResumeId ?? resume.id);
		if (!family) continue;
		if (isResumeCopy(resume)) family.copies.push(resume);
		const job = resume.application?.id;
		if (!job) continue;
		const candidates = jobs.get(job) ?? new Set<string>();
		candidates.add(family.main.id);
		jobs.set(job, candidates);
	}
	for (const letter of documents) {
		if (letter.type !== "letter" || letter.trashedAt) continue;
		const source = letter.sourceResumeId ? resumes.get(letter.sourceResumeId) : undefined;
		const candidates = letter.application ? jobs.get(letter.application.id) : undefined;
		const familyId = letter.sourceResumeId
			? (letter.sourceFamilyId ?? source?.baseResumeId ?? source?.id)
			: candidates?.size === 1
				? candidates.values().next().value
				: undefined;
		if (familyId) families.get(familyId)?.letters.push(letter);
	}
	const newest = (a: DocumentSummary, b: DocumentSummary) => b.createdAt.getTime() - a.createdAt.getTime();
	for (const { copies, letters } of families.values()) {
		copies.sort(newest);
		letters.sort(newest);
	}
	return families;
}
