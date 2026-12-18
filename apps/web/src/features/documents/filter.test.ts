import type { DocumentSummary } from "./filter";
import { describe, expect, it } from "vite-plus/test";
import { collectTags, documentFamilies, filterDocuments } from "./filter";
function document(id: string, name: string): DocumentSummary {
	return {
		id,
		name,
		type: "resume",
		tags: [name],
		isLocked: false,
		isPublic: false,
		slug: null,
		trashedAt: null,
		createdAt: new Date(0),
		updatedAt: new Date(0),
		application: null,
		metadata: null,
		letterStatus: null,
	};
}
const filters = { type: "all", q: "", tags: [], sort: "name" } as const;
describe("document comparison", () => {
	it.each(["ar-SA", "en-US"] as const)(
		"searches shaped Arabic and digit alphabets without changing titles in %s",
		(locale) => {
			const data = [document("a", "سِـيرة ٢")];
			expect(filterDocuments(data, { ...filters, q: "سيرة ۲" }, locale)).toEqual(data);
			expect(data[0]?.name).toBe("سِـيرة ٢");
		},
	);
	it("sorts numbers naturally and resolves equal titles by stable ID", () => {
		const data = [document("b", "Resume 2"), document("a", "Resume 2"), document("c", "Resume 10")];
		expect(filterDocuments(data, filters, "en-US").map((row) => row.id)).toEqual(["a", "b", "c"]);
		expect(collectTags(data, "en-US")).toEqual(["Resume 2", "Resume 10"]);
	});
	it("keeps timestamp ordering primary", () => {
		const data = [document("a", "A"), { ...document("b", "Z"), updatedAt: new Date(1000) }];
		expect(filterDocuments(data, { ...filters, sort: "edited" }, "ar-SA").map((row) => row.id)).toEqual(["b", "a"]);
	});
});

it("combines CV kind, search and tags without including letters", () => {
	const main = { ...document("main", "Engineering"), tags: ["work"], variantKind: "base" as const };
	const copy = { ...document("copy", "Engineer copy"), variantKind: "job" as const, tags: ["work"] };
	const letter = { ...document("letter", "Engineering letter"), type: "letter" as const, tags: ["work"] };
	const other = { ...copy, id: "other", tags: ["personal"] };
	expect(
		filterDocuments(
			[main, copy, letter, other],
			{
				type: "resume",
				kind: "copies",
				q: "engineer",
				tags: ["work"],
				sort: "name",
			},
			"en-US",
		),
	).toEqual([copy]);
});

it("groups copies and letters by owner-scoped IDs independently of library filters", () => {
	const main = { ...document("main", "Same name"), variantKind: "base" as const };
	const other = { ...main, id: "other" };
	const job = { id: "job", role: "Engineer", company: "Example", status: "saved" as const };
	const copy = { ...main, id: "copy", variantKind: "job" as const, baseResumeId: "main", application: job };
	const newerCopy = { ...copy, id: "newer-copy", createdAt: new Date(1000) };
	const trashed = { ...copy, id: "trashed", trashedAt: new Date() };
	const letter = { ...main, id: "letter", type: "letter" as const, sourceResumeId: copy.id };
	const inferred = { ...letter, id: "inferred", sourceResumeId: null, application: job };
	const noSource = { ...inferred, id: "unknown", sourceResumeId: "gone" };
	const fromTrash = { ...inferred, id: "from-trash", sourceResumeId: trashed.id };
	const onlyLetter = { ...letter, id: "only-letter", sourceResumeId: other.id };
	const families = documentFamilies([
		main,
		other,
		{ ...copy, updatedAt: new Date(2000) },
		newerCopy,
		trashed,
		letter,
		inferred,
		noSource,
		fromTrash,
		onlyLetter,
	]);
	expect(families.get("main")?.copies.map(({ id }) => id)).toEqual(["newer-copy", "copy"]);
	expect(families.get("main")?.letters.map(({ id }) => id)).toEqual(["letter", "inferred", "from-trash"]);
	expect(families.get("other")?.letters.map(({ id }) => id)).toEqual(["only-letter"]);
	const ambiguous = documentFamilies([main, { ...other, application: job }, copy, inferred]);
	expect(ambiguous.get("main")?.letters).toEqual([]);
	expect(documentFamilies([copy, letter]).has("main")).toBe(false);
});
