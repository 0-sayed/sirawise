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

	it.each([
		["Senior Backend Developer", "مراجعة الشفرة", "Software testing"],
		["مسؤولة تقنية المعلومات", "الدعم الفني", "Technical support"],
		["Project Manager (IT)", "تخطيط المشاريع", "Project planning"],
		["أخصائية تسويق رقمي", "تحسين محركات البحث", "Search engine optimization"],
		["مندوبة مبيعات", "التفاوض", "Negotiation"],
		["Financial Analyst", "النمذجة المالية", "Financial modeling"],
		["أخصائي موارد بشرية", "نظام العمل السعودي", "Saudi labor law"],
		["Operations Manager", "تحسين العمليات", "Process improvement"],
		["منسقة سلسلة الإمداد", "إدارة المخزون", "Inventory management"],
		["Mechanical Engineer", "الصيانة الوقائية", "Preventive maintenance"],
		["مُعَلِّمة رياضيات", "تخطيط الدروس", "Lesson planning"],
		["Staff Nurse", "مكافحة العدوى", "Infection control"],
		["منسقة رعاية صحية", "تنسيق المواعيد", "Appointment scheduling"],
		["Call Centre Agent", "حل الشكاوى", "Complaint resolution"],
		["مساعده إداريه", "إدارة المواعيد", "Calendar management"],
	])("matches the role family for %s in either document language", (title, ar, en) => {
		expect(suggestSkills(title, "ar-SA", [])).toContain(ar);
		expect(suggestSkills(title, "en-US", [])).toContain(en);
	});

	it("handles punctuation, seniority, spelling variants and small typos without changing the title", () => {
		expect(suggestSkills("Sr. Software Engiener", "en-US", [])).toContain("Software testing");
		expect(suggestSkills("مديره المشأريع", "ar-SA", [])).toContain("تخطيط المشاريع");
		expect(suggestSkills("Front-end developer", "en-US", [])).toContain("Software testing");
		expect(suggestSkills("Programme Manager", "en-US", [])).toContain("Project planning");
		expect(suggestSkills("ITinerary Planner", "en-US", [])).toEqual([]);
		expect(suggestSkills("Baker", "ar-SA", [])).toEqual([]);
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
