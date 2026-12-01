// @vitest-environment happy-dom
import { expect, it } from "vite-plus/test";
import * as comparison from "./docx-compare";

if (process.env.DOCX_QUALIFICATION === "1") await import("./docx.qualification");

const email = "test.person@example.test";
const expected = [email, "+966 (50) 123-4567", "Company", "First role — 2020 / 2021", "Second role — 2022 / 2023"];

it("compares PDF text without reader-inserted bidirectional controls", () => {
	expect(comparison.compareWordPdfText("\u202bمهندس برمجيات\u202c", ["مهندس برمجيات"])).toBe(true);
});

it.each(
	[
		expected.slice(1),
		expected.map((fact) => fact.replace("123-4567", "7654-321")),
		[...expected.slice(0, 3), "First role — 2022 / 2023", "Second role — 2020 / 2021"],
		[...expected, email],
	].map((actual) => ({ actual })),
)("rejects missing, damaged, reassigned or duplicated facts ($actual)", ({ actual }) => {
	expect(comparison.compareWordParagraphs(actual, expected)).toBe(false);
});

it("accepts reader whitespace and the source's expected change to Western digits", () => {
	expect(
		comparison.compareWordParagraphs(
			["\u2066test.person@example.test\u2069", "+966  (50) 123-4567", "Company", ...expected.slice(3)],
			expected.map((fact) => fact.replace("966", "٩٦٦")),
		),
	).toBe(true);
});
