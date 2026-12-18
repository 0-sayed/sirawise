import { describe, expect, it } from "vite-plus/test";
import { buildDocumentName, displayDocumentName } from "./document-name";

describe("document language suffixes", () => {
	it.each([
		["خطاب تقديم · English · العربية · English", "خطاب تقديم"],
		["CV · العربية", "CV"],
		["CV · English", "CV"],
		["CV", "CV"],
		["Design · English · Research · العربية", "Design · English · Research"],
		["Design · English lessons", "Design · English lessons"],
	])("omits trailing language labels for %s in the library", (name, expected) => {
		expect(displayDocumentName(name, "library")).toBe(expected);
	});

	it.each([
		["CV · English · العربية · English", "CV · English"],
		["CV · العربية", "CV · العربية"],
		["CV", "CV"],
		["Research·English · العربية notes", "Research·English · العربية notes"],
		["Research · English · Notes · English · العربية", "Research · English · Notes · العربية"],
	])("displays %s without changing its base", (name, expected) => {
		expect(displayDocumentName(name)).toBe(expected);
	});

	it.each([
		["CV · English · العربية", "CV"],
		["CV · English", "CV"],
		["CV", "CV"],
		["Design · English lessons · Research", "Design · English lessons · Research"],
	])("builds from the base of %s", (name, base) => {
		expect(buildDocumentName(name)).toBe(base);
		expect(buildDocumentName(name, "en-US")).toBe(`${base} · English`);
		expect(buildDocumentName(name, "ar-SA")).toBe(`${base} · العربية`);
	});
});
