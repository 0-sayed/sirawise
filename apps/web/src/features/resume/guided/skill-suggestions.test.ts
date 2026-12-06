import { describe, expect, it } from "vite-plus/test";
import { skillKey, suggestSkills } from "./skill-suggestions";

describe("guided skill suggestions", () => {
	it("matches English and Arabic titles and uses the document language", () => {
		expect(suggestSkills("Senior Financial Accountant", "ar-SA", [])).toContain("التقارير المالية");
		expect(suggestSkills("مُحاسِبة مالية أولى", "en-US", [])).toContain("Financial reporting");
	});

	it("matches a title category but never partial words or unrelated titles", () => {
		expect(suggestSkills("Payroll Manager", "en-US", [])).toContain("Payroll administration");
		expect(suggestSkills("Retailer", "en-US", [])).toEqual([]);
		expect(suggestSkills("", "ar-SA", [])).toEqual([]);
	});

	it("deduplicates existing names across case and whitespace without losing meaningful punctuation", () => {
		expect(suggestSkills("Data Analyst", "en-US", [" sql ", "DATA   CLEANING"])).not.toEqual(
			expect.arrayContaining(["SQL", "Data cleaning"]),
		);
		expect(suggestSkills("Data Analyst", "en-US", [" sql ", "DATA   CLEANING"])).toEqual([
			"Data visualization",
			"Excel",
			"Power BI",
			"Statistical analysis",
		]);
		expect(skillKey(" C++ ")).not.toBe(skillKey("C#"));
	});
});
