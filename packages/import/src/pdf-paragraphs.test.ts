import type { PdfLogicalLine } from "@reactive-resume/resume/ats-pdf";
import { expect, it } from "vite-plus/test";
import { assemblePdfParagraphs } from "./pdf-paragraphs";
import { parsePdfResume } from "./plain-text";

function line(text: string, y: number, options: Partial<PdfLogicalLine> = {}): PdfLogicalLine {
	return {
		id: `1:${y}`,
		text,
		words: text.split(" "),
		box: { x: 20, y, width: 220, height: 10 },
		blockId: null,
		role: "paragraph",
		direction: "ltr",
		recovery: "exact",
		...options,
	};
}

it.each([false, true])("recognizes a typed hyphen between RTL Summary bullets (separate blocks: %s)", (separate) => {
	const bullet = { blockId: "summary-list", direction: "rtl", role: "list-item" } as const;
	const result = assemblePdfParagraphs([
		line("الملخص", 10, { role: "heading", direction: "rtl" }),
		line("• أدير المشاريع", 24, bullet),
		line("-أصمم خطط التدريب - للمبتدئين", 38, {
			...bullet,
			blockId: separate ? "unmarked-item" : bullet.blockId,
			role: "paragraph",
		}),
		line("• أكتب التقارير", 52, { ...bullet, blockId: separate ? "next-item" : bullet.blockId }),
		line("-ملاحظة مستقلة", 80, { ...bullet, blockId: "separate", role: "line" }),
	]);

	expect(result.map(({ role }) => role)).toEqual(["heading", "list-item", "list-item", "list-item", "paragraph"]);
	expect(parsePdfResume(result, { locale: "ar-SA" }).summary.content).toBe(
		"<ul><li>أدير المشاريع</li><li>أصمم خطط التدريب - للمبتدئين</li><li>أكتب التقارير</li></ul><p>-ملاحظة مستقلة</p>",
	);
});

it("joins tagged RTL summary bullet wraps and preserves separate blocks and literal hyphens", () => {
	const options = { direction: "rtl", fontRef: "body" } as const;
	const data = parsePdfResume(
		assemblePdfParagraphs([
			line("الملخص المهني", 0, { ...options, role: "heading" }),
			line("- أراجع تقارير المختبر", 24, { ...options, blockId: "first", role: "list-item" }),
			line("وأرتب الملاحظات حسب الموضوع", 37, { ...options, blockId: "first" }),
			line("في سجل المتابعة.", 50, {
				...options,
				blockId: "first",
				box: { x: 20, y: 50, width: 212, height: 10 },
			}),
			line("- أكتب وثائق الفريق", 63, { ...options, blockId: "second", role: "list-item" }),
			line("وأراجعها في نهاية الأسبوع.", 76, {
				...options,
				blockId: "second",
				box: { x: 20, y: 76, width: 228, height: 10 },
			}),
			line("-أحفظ نسخة محلية.", 89, { ...options, blockId: "aside" }),
			line("- أنسق مواعيد الورش", 102, { ...options, blockId: "third", role: "list-item" }),
			line("هذه فقرة مستقلة.", 115, { ...options, blockId: "paragraph" }),
			line("- أراجع النماذج.", 128, { ...options, blockId: "fourth", role: "list-item" }),
			line("أرسل النتائج كل جمعة.", 141, { ...options, blockId: "fourth" }),
		]),
		{ locale: "ar-SA" },
	);

	expect(data.summary.content).toBe(
		"<ul><li>أراجع تقارير المختبر وأرتب الملاحظات حسب الموضوع في سجل المتابعة.</li>" +
			"<li>أكتب وثائق الفريق وأراجعها في نهاية الأسبوع.</li></ul>" +
			"<p>-أحفظ نسخة محلية.</p><ul><li>أنسق مواعيد الورش</li></ul>" +
			"<p>هذه فقرة مستقلة.</p><ul><li>أراجع النماذج.</li></ul><p>أرسل النتائج كل جمعة.</p>",
	);
});

it("keeps existing LTR summary handling for a tagged bullet followed by a paragraph", () => {
	const data = parsePdfResume(
		assemblePdfParagraphs([
			line("Summary", 0, { role: "heading" }),
			line("- I review lab reports", 24, { blockId: "first", role: "list-item" }),
			line("and document the findings.", 37, { blockId: "first" }),
		]),
	);

	expect(data.summary.content).toBe("<ul><li>I review lab reports</li></ul><p>and document the findings.</p>");
});

it("recognizes aligned label and value rows with their own fonts in Arabic lists", () => {
	const options = { direction: "rtl" } as const;
	const heading = { ...options, role: "heading", fontRef: "section" } as const;
	const label = { ...options, fontRef: "bold" };
	const value = { ...options, fontRef: "regular" };
	const indentedLabel = (y: number) => ({ ...label, box: { x: 20, y, width: 208, height: 10 } });
	const data = parsePdfResume(
		assemblePdfParagraphs([
			line("المهارات", 0, heading),
			line("البيانات", 24, indentedLabel(24)),
			line("SQL، Redis", 40, value),
			line("التطوير", 60, indentedLabel(60)),
			line("TypeScript، React", 76, value),
			line("اللغات", 103, heading),
			line("العربية", 125, label),
			line("اللغة الأم", 140, value),
			line("الإنجليزية", 171, label),
			line("إجادة مهنية", 186, value),
		]),
		{ locale: "ar-SA" },
	);
	expect(data.sections.skills.items.map(({ name, keywords }) => [name, keywords])).toEqual([
		["البيانات", ["SQL", "Redis"]],
		["التطوير", ["TypeScript", "React"]],
	]);
	expect(data.sections.languages.items.map(({ language, fluency }) => [language, fluency])).toEqual([
		["العربية", "اللغة الأم"],
		["الإنجليزية", "إجادة مهنية"],
	]);
});

it("unwraps a summary without merging headings bullets or columns", () => {
	const result = assemblePdfParagraphs([
		line("Summary", 0, { role: "heading" }),
		line("Built AI-", 20, { blockId: "summary-a" }),
		line("assisted tools.", 34, { blockId: "summary-a" }),
		line("Recorded decision-", 62, { blockId: "summary-b" }),
		line("next day.", 76, { blockId: "summary-b" }),
		line("• Kept a list", 103, { role: "list-item" }),
		line("Work Experience", 121, { role: "heading" }),
		line("Horizon Systems | Software Engineer", 140, { role: "line" }),
		line("2020 - 2022", 155, { role: "line" }),
		line("• Built secure services", 172, { role: "list-item" }),
		line("Skills", 20, { role: "heading", column: 1 }),
		line("TypeScript", 35, { role: "line", column: 1 }),
	]);
	expect(result.filter((paragraph) => paragraph.role === "paragraph").map((paragraph) => paragraph.text)).toEqual([
		"Built AI-assisted tools.",
		"Recorded decision- next day.",
	]);
	expect(result[1]?.sourceLineIds).toEqual(["1:20", "1:34"]);
	expect(result.filter(({ role }) => role === "list-item")).toHaveLength(2);
	const data = parsePdfResume(result);
	expect(data.summary.content).toContain("AI-assisted");
	expect(data.summary.content).not.toContain("<p>AI-</p>");
	expect(data.summary.content.match(/<p>/gu)).toHaveLength(2);
	expect(data.summary.content).toContain("decision- next");
	expect(data.sections.experience.items[0]?.company).toBe("Horizon Systems");
});

it("removes a soft hyphen only at a proven wrap", () => {
	expect(
		assemblePdfParagraphs([line("Used docu\u00ad", 0, { blockId: "p" }), line("mentation.", 14, { blockId: "p" })])[0]
			?.text,
	).toBe("Used documentation.");
});

it("unwraps hyphenated words on untagged summary lines", () => {
	const paragraphs = assemblePdfParagraphs([
		line("Summary", 0, { role: "heading" }),
		line("Built AI-", 20, { role: "line" }),
		line("assisted tools for full-", 34, { role: "line" }),
		line("stack development.", 48, { role: "line" }),
	]);
	expect(paragraphs[1]).toMatchObject({
		text: "Built AI-assisted tools for full-stack development.",
		sourceLineIds: ["1:20", "1:34", "1:48"],
	});
});

it("removes a painted discretionary hyphen and retains a real Unicode hyphen", () => {
	const paragraphs = assemblePdfParagraphs([
		line("Interoperability and instru\u00ad‐", 0, { column: 1 }),
		line("mentation", 14, { column: 1 }),
		line("Summary", 34, { role: "heading" }),
		line("Designed tools for community‐", 54),
		line("wide use.", 68),
	]);
	expect(paragraphs.map(({ text }) => text)).toEqual([
		"Interoperability and instrumentation",
		"Summary",
		"Designed tools for community‐wide use.",
	]);
});

it("keeps tagged paragraphs separate even when the first ends in a discretionary hyphen", () => {
	const paragraphs = assemblePdfParagraphs([
		line("First exam\u00ad‐", 0, { blockId: "p1", role: "paragraph" }),
		line("ple examples.", 14, { blockId: "p2", role: "paragraph" }),
	]);
	expect(paragraphs.map(({ text }) => text)).toEqual(["First exam\u00ad‐", "ple examples."]);
});

it.each([
	["Experience", "Built and maintained application services", "for the customer portal."],
	["Projects", "Built and maintained application services", "for the customer portal."],
	["الخبرة العملية", "طورت وصنت خدمات التطبيقات", "الخاصة ببوابة العملاء."],
])("unwraps prose in %s without merging entry metadata", (heading, first, second) => {
	const options = { role: "line", direction: heading === "الخبرة العملية" ? "rtl" : "ltr" } as const;
	const paragraphs = assemblePdfParagraphs([
		line(heading, 0, { role: "heading" }),
		line("Horizon Systems | Software Engineer", 14, options),
		line("2020 - 2022", 28, options),
		line(first, 42, options),
		line(second, 56, options),
	]);
	expect(paragraphs.map(({ text }) => text)).toEqual([
		heading,
		"Horizon Systems | Software Engineer",
		"2020 - 2022",
		`${first} ${second}`,
	]);
	expect(paragraphs[3]?.sourceLineIds).toEqual(["1:42", "1:56"]);
});

it("accepts a trailing typed job bullet and keeps a separate hyphen line", () => {
	const rtl = { direction: "rtl", fontRef: "body" } as const;
	const bullet = { ...rtl, role: "list-item" } as const;
	const paragraphs = assemblePdfParagraphs([
		line("الخبرة العملية", 10, { ...rtl, role: "heading" }),
		line("شركة السرو | مهندسة", 26, rtl),
		line("• أرتب ملفات الورش.", 44, { ...bullet, blockId: "first" }),
		line("• أراجع تقارير التدريب.", 57, { ...bullet, blockId: "second" }),
		line("-أكتب ملخص النتائج.", 70, { ...rtl, blockId: "typed" }),
		line("-ملاحظة مستقلة", 96, { ...rtl, blockId: "note" }),
	]);

	expect(parsePdfResume(paragraphs, { locale: "ar-SA" }).sections.experience.items[0]?.description).toBe(
		"<ul><li>أرتب ملفات الورش.</li><li>أراجع تقارير التدريب.</li><li>أكتب ملخص النتائج.</li></ul><p>-ملاحظة مستقلة</p>",
	);
});

it("continues an ambiguous Arabic bullet across a Latin lead and a short tail", () => {
	const rtl = { direction: "rtl", role: "line" } as const;
	expect(
		assemblePdfParagraphs([
			line("الخبرة العملية", 0, { ...rtl, role: "heading" }),
			line("• عملت مع الفريق باستخدام أدوات", 14, { ...rtl, role: "list-item", recovery: "ambiguous" }),
			line("Codex في مراجعة الشيفرة", 28, rtl),
			line("والدمج.", 42, rtl),
		])[1],
	).toMatchObject({
		text: "• عملت مع الفريق باستخدام أدوات Codex في مراجعة الشيفرة والدمج.",
		role: "list-item",
		sourceLineIds: ["1:14", "1:28", "1:42"],
		recovery: "ambiguous",
	});
});

it("unwraps capitalized English education prose", () => {
	const body = { role: "line" } as const;
	expect(
		assemblePdfParagraphs([
			line("Education", 0, { role: "heading" }),
			line("Developed an independent research project using", 14, body),
			line("Chrome and open web tooling.", 28, body),
		]).map(({ text }) => text),
	).toEqual(["Education", "Developed an independent research project using Chrome and open web tooling."]);
});

it("keeps adjacent school and qualification lines distinct even within one PDF block", () => {
	const options = { blockId: "education", producer: "Forme" } as const;
	const paragraphs = assemblePdfParagraphs([
		line("Education", 0, { role: "heading" }),
		line("Western Institute for Applied Arts 2020", 20, options),
		line("Bachelor of Arts in Design", 34, options),
		line("Design Studies | London", 48, options),
	]);
	expect(paragraphs.slice(1).map(({ sourceLineIds }) => sourceLineIds)).toEqual([["1:20"], ["1:34"], ["1:48"]]);
});

it("keeps undated project titles in their own entries", () => {
	const title = { role: "line", fontRef: "bold" } as const;
	const body = { role: "line", fontRef: "regular" } as const;
	const data = parsePdfResume(
		assemblePdfParagraphs([
			line("Projects", 0, { role: "heading" }),
			line("Dark Factory", 20, title),
			line("Built a system for review automation.", 34, body),
			line("Hena Wadeena", 55, title),
			line("Created a directory for local events.", 69, body),
			line("Auto PR", 90, title),
			line("Integrated checks with pull requests.", 104, body),
		]),
	);
	expect(data.sections.projects.items.map(({ name }) => name)).toEqual(["Dark Factory", "Hena Wadeena", "Auto PR"]);
});

it("keeps a project link label from becoming the header of the dated project below it", () => {
	const title = { fontRef: "bold" };
	const body = { fontRef: "regular" };
	const data = parsePdfResume(
		assemblePdfParagraphs([
			line("Projects", 0, { role: "heading" }),
			line("Dark Factory", 22, title),
			line("Built a system for review automation.", 38, body),
			line("Repository", 54, body),
			line("Hena Wadeena", 75, title),
			line("03/2026 – 04/2026", 75, { ...body, id: "1:76" }),
			line("Created a directory for local events.", 91, body),
		]),
	);
	expect(data.sections.projects.items.map(({ name }) => name)).toEqual(["Dark Factory", "Hena Wadeena"]);
});

it("starts a dated project when its name and range share a positioned row", () => {
	const data = parsePdfResume(
		assemblePdfParagraphs([
			line("Projects", 0, { role: "heading" }),
			line("Dark Factory", 22, { fontRef: "bold" }),
			line("Built a system for review automation.", 38, { fontRef: "regular" }),
			line("Repository", 54, { fontRef: "regular" }),
			line("Hena Wadeena  Mar 2026 – Apr 2026", 70, { fontRef: "bold" }),
			line("Created a directory for local events.", 86, { fontRef: "regular" }),
		]),
	);
	expect(data.sections.projects.items.map(({ name }) => name)).toEqual(["Dark Factory", "Hena Wadeena"]);
	expect(data.sections.projects.items[1]?.period).toBe("Mar 2026 – Apr 2026");
});

it("keeps a body-font sentence with a separated year inside its project", () => {
	const data = parsePdfResume(
		assemblePdfParagraphs([
			line("Projects", 0, { role: "heading" }),
			line("Review automation", 22, { fontRef: "bold" }),
			line("Built a system for review automation.", 38, { fontRef: "regular" }),
			line("Completed the review program  2024", 54, { fontRef: "regular" }),
			line("Trained staff on the new system.", 70, { fontRef: "regular" }),
		]),
	);
	expect(data.sections.projects.items.map(({ name }) => name)).toEqual(["Review automation"]);
});

it("recognizes a dated project title that shares a font with the preceding link", () => {
	const data = parsePdfResume(
		assemblePdfParagraphs([
			line("Projects", 0, { role: "heading" }),
			line("Review automation", 22, { fontRef: "linked" }),
			line("Built a system for review automation.", 38, { fontRef: "regular" }),
			line("Repository", 54, { fontRef: "linked" }),
			line("Events directory  03/2026-04/2026", 75, { fontRef: "linked" }),
			line("Created a directory for local events.", 91, { fontRef: "regular" }),
		]),
	);
	expect(data.sections.projects.items.map(({ name, period }) => ({ name, period }))).toEqual([
		{ name: "Review automation", period: "" },
		{ name: "Events directory", period: "Mar 2026 – Apr 2026" },
	]);
});

it("keeps distinct dated roles at the same employer", () => {
	const data = parsePdfResume(
		assemblePdfParagraphs([
			line("الخبرة العملية", 0, { role: "heading", direction: "rtl" }),
			line("• عملت مهندس برمجيات في شركة المثال منذ 2020-01-01", 22, { role: "list-item", direction: "rtl" }),
			line("• أعمل مهندس أول في شركة المثال منذ 2024-01-01", 40, { role: "list-item", direction: "rtl" }),
		]),
		{ locale: "ar-SA" },
	);
	expect(data.sections.experience.items.map(({ position }) => position)).toEqual(["مهندس برمجيات", "مهندس أول"]);
});

it.each([
	["الخبرة العملية", "شركة السرو | مهندسة", "experience"],
	["التعليم", "جامعة السرو | علوم الحاسب", "education"],
	["المشاريع", "مختبر السرو | 2006-2007", "projects"],
] as const)("keeps wrapped and typed RTL bullets in %s", (heading, header, section) => {
	const rtl = { direction: "rtl" } as const;
	const bullet = { ...rtl, blockId: "work-list", role: "list-item" } as const;
	const paragraphs = assemblePdfParagraphs([
		line(heading, 10, { ...rtl, role: "heading" }),
		line(header, 26, { ...rtl, blockId: "entry" }),
		line("• أرتب ملفات الورش وأراجع", 44, bullet),
		line("خطة التدريب كل أسبوع.", 57, { ...bullet, role: "line" }),
		line("• أوزع مواد الورش.", 70, { ...bullet, blockId: "second-item" }),
		line("-أعد نماذج متابعة - للفريق.", 83, { ...rtl, blockId: "typed-item" }),
		line("• أقارن سجلات الفترة 2006-2007.", 96, { ...bullet, blockId: "next-item" }),
		line("-ملاحظة مستقلة", 123, { ...rtl, blockId: "note" }),
	]);

	expect(paragraphs.slice(2).map(({ role, text }) => [role, text])).toEqual([
		["list-item", "• أرتب ملفات الورش وأراجع خطة التدريب كل أسبوع."],
		["list-item", "• أوزع مواد الورش."],
		["list-item", "• أعد نماذج متابعة - للفريق."],
		["list-item", "• أقارن سجلات الفترة 2006-2007."],
		["paragraph", "-ملاحظة مستقلة"],
	]);
	expect(parsePdfResume(paragraphs, { locale: "ar-SA" }).sections[section].items[0]?.description).toBe(
		"<ul><li>أرتب ملفات الورش وأراجع خطة التدريب كل أسبوع.</li>" +
			"<li>أوزع مواد الورش.</li>" +
			"<li>أعد نماذج متابعة - للفريق.</li><li>أقارن سجلات الفترة 2006-2007.</li></ul><p>-ملاحظة مستقلة</p>",
	);
});
