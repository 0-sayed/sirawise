import { describe, expect, it } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { copyCoverLetterStyle, createCoverLetterResumeData } from "./cover-letter";
import * as exports from "./export-sections";

describe("Word CV eligibility", () => {
	it("accepts Onyx in English and Arabic", () => {
		const data = structuredClone(defaultResumeData);
		expect(exports.isResumeDocxEligible(data)).toBe(true);
		data.metadata.page.locale = "ar-SA";
		expect(exports.isResumeDocxEligible(data)).toBe(true);
	});

	it("rejects other templates, locales and standalone letters", () => {
		const data = structuredClone(defaultResumeData);
		data.metadata.template = "gengar";
		expect(exports.isResumeDocxEligible(data)).toBe(false);
		data.metadata.template = "onyx";
		data.metadata.page.locale = "fa-IR";
		expect(exports.isResumeDocxEligible(data)).toBe(false);
		const letter = createCoverLetterResumeData({
			name: "Letter",
			style: copyCoverLetterStyle(defaultResumeData),
			recipient: "",
			content: "<p>Hello</p>",
		});
		expect(exports.isResumeDocxEligible(letter)).toBe(false);
	});
});
