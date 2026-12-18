import type { DocumentSummary } from "./filter";
import { expect, it } from "vite-plus/test";
import { documentFamilies } from "./filter";
import { indexLibraryFolders, libraryLayout } from "./library-layout";

const stage = { id: "job", role: "Designer", company: "Studio", status: "applied" } as const;
function item(id: string, fields: Partial<DocumentSummary> = {}): DocumentSummary {
	return {
		id,
		name: id,
		type: "resume",
		variantKind: "base",
		tags: [],
		isLocked: false,
		isPublic: false,
		slug: null,
		trashedAt: null,
		createdAt: new Date(0),
		updatedAt: new Date(0),
		application: null,
		metadata: null,
		letterStatus: null,
		...fields,
	};
}

const main = item("main");
const solo = item("solo", { updatedAt: new Date(10) });
const job = item("job", { variantKind: "job", baseResumeId: main.id, application: stage, updatedAt: new Date(20) });
const language = item("language", { variantKind: "language", baseResumeId: main.id, updatedAt: new Date(6) });
const third = item("third", { variantKind: "job", baseResumeId: main.id, updatedAt: new Date(4) });
const letter = item("letter", {
	type: "letter",
	sourceResumeId: job.id,
	application: stage,
	letterStatus: "sent",
	updatedAt: new Date(8),
});
const loose = item("loose", { type: "letter", sourceResumeId: main.id, updatedAt: new Date(5) });
const orphan = item("orphan", { variantKind: "job", baseResumeId: "gone" });
const docs = [solo, main, job, language, third, letter, loose, orphan];
const filters = { type: "all", sort: "edited", q: "", tags: [] } as const;
const index = indexLibraryFolders(documentFamilies(docs));
const layout = (options: Partial<Parameters<typeof libraryLayout>[2]> = {}) =>
	libraryLayout(docs, index, { ...filters, tags: [], ...options }, "en-US", "folders");

it("reuses the same folder covers when sort changes", () => {
	expect(layout({ sort: "name" }).folders.get(main.id)).toBe(layout().folders.get(main.id));
});

it("sorts by the family's newest edit and matches a letter to only one visible copy", () => {
	const result = layout();
	expect(result.documents.map((doc) => doc.id)).toEqual(["main", "solo", "orphan"]);
	expect(result.folders.get(main.id)).toMatchObject({
		rows: [{ document: job, letter }, { document: language }, { document: loose }],
		hiddenCopies: 1,
		hiddenLetters: 0,
	});
});

it("shows single main CVs and folder checkboxes only, with true underlying tab counts", () => {
	const result = layout({ type: "resume", kind: "main" });
	expect(result.documents.map((doc) => doc.id)).toEqual(["main", "solo"]);
	expect(result.folders.get(main.id)).toMatchObject({ copyCount: 3, letterCount: 2, hiddenLetters: 1 });
	expect(layout({ type: "letter" }).documents).toEqual([letter, loose]);
});

it("keeps matching documents flat for search and copy filtering and keeps empty results empty", () => {
	expect(layout({ q: "designer" }).documents).toEqual([job, letter]);
	expect(layout({ q: "designer" }).folders.size).toBe(0);
	expect(layout({ type: "resume", kind: "copies" }).documents).toEqual([job, language, third, orphan]);
	expect(layout({ q: "absent" }).documents).toEqual([]);
	expect(layout({ sort: "name" }).documents.map((doc) => doc.id)).toEqual(["main", "orphan", "solo"]);
});

it("puts sorted folders before sorted single documents and leaves search results flat", () => {
	const newer = item("new-folder", { updatedAt: new Date(21) });
	const copy = item("new-copy", { variantKind: "job", baseResumeId: newer.id, updatedAt: new Date(22) });
	const newest = item("new-single", { updatedAt: new Date(30) });
	const older = item("old-single", { updatedAt: new Date(10) });
	const library = [main, job, newer, copy, newest, older];
	const lookup = indexLibraryFolders(documentFamilies(library));
	const render = (q: string) => libraryLayout(library, lookup, { ...filters, tags: [], q }, "en-US", "folders");
	expect(render("").documents.map(({ id }) => id)).toEqual([newer.id, main.id, newest.id, older.id]);
	expect(render("new").documents.map(({ id }) => id)).toEqual([newest.id, copy.id, newer.id]);
});

it.each(["grid", "list"] as const)("keeps every document flat in %s view", (view) => {
	const result = libraryLayout(docs, index, { ...filters, tags: [] }, "en-US", view);
	expect(result.folderCount).toBe(0);
	expect(result.folders.size).toBe(0);
	expect(result.documents.map(({ id }) => id).sort()).toEqual(docs.map(({ id }) => id).sort());
});
