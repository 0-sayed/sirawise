import { normalizeNumericDigits } from "@reactive-resume/utils/string";

const normalizeWhitespace = (text: string) =>
	text
		.replace(/[\u2066-\u2069]/gu, "")
		.replace(/\s+/gu, " ")
		.trim();

export function compareWordParagraphs(actual: readonly string[], source: readonly string[]): boolean {
	return (
		actual.length === source.length &&
		actual.every(
			(paragraph, index) =>
				normalizeWhitespace(paragraph) === normalizeWhitespace(normalizeNumericDigits(source[index] ?? "")),
		)
	);
}

export function compareWordPdfText(actual: string, source: readonly string[]): boolean {
	return compareWordParagraphs([actual.replace(/[\u202a-\u202e\u2066-\u2069]/gu, "")], [source.join(" ")]);
}
