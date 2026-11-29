import { expect, it } from "vite-plus/test";
import { detectCvLanguage } from "./detect-language";

it.each([
	["Arabic", "مُهَنْدِس برمجيات بخبرة في تطوير تطبيقات الويب", "ar-SA"],
	["English", "Software engineer with experience building web applications", "en-US"],
	["Arabic with English skills", "مهندس برمجيات بخبرة في تطوير التطبيقات React Node", "ar-SA"],
	["English with an Arabic name", "أحمد محمد Software engineer and product designer", "en-US"],
	["near tie", "مهندســــ خبرة تطوير Software engineer", null],
	["empty scan", " \n  ", null],
	["contacts and numbers", "01234 ١٢٣٤ +966 (50) 123-4567 résumé@example.com https://example.com/مهندس", null],
	[
		"Arabic with Latin contact details",
		"مهندس برمجيات\nfirstname.lastname@example.com www.example.com/portfolio example.org/profile",
		"ar-SA",
	],
] as const)("detects the dominant script in %s", (_name, text, language) => {
	expect(detectCvLanguage(text)).toBe(language);
});
