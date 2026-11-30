import { expect, it } from "vite-plus/test";
import { importPersonalValues } from "./personal-values";
import { parseResumeText } from "./plain-text";

it.each([
	{
		text: "Rania Imaginary\nrania@example.test\nDOB: May 6, 1991\nNationality: Fictionland\nPassport: ZR804126\nNational ID: 1234567890\nAddress: Fiction Road\nLinkedIn: rania-fiction\n\nEXPERIENCE\nCedar Labs | 2019–2023",
		contacts: [
			"Rania Imaginary",
			"rania@example.test",
			"May 6, 1991",
			"Fictionland",
			"ZR804126",
			"1234567890",
			"Fiction Road",
			"rania-fiction",
		],
	},
	{
		text: "رانيا الخيال\nتاريخ الميلاد: ١٩٩١/٠٦/٠٥\nالجنسية: خيالية\nرقم الإقامة: ٢٣٤٥٦٧٨٩٠١\nص.ب ٤١٨٧\nحي الخيال\n\nالخبرات\nشركة المثال | ٢٠١٩–٢٠٢٣",
		contacts: ["١٩٩١/٠٦/٠٥", "خيالية", "٢٣٤٥٦٧٨٩٠١", "٤١٨٧", "الخيال"],
	},
])("collects draft contacts outside the selected text before the CV is saved", ({ text, contacts }) => {
	const values = importPersonalValues(parseResumeText(text), text);
	expect(values).toEqual(expect.arrayContaining(contacts));
	expect(values).not.toContain("Cedar Labs");
	expect(values).not.toContain("شركة المثال");
});
