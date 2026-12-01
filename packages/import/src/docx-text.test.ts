import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { strToU8, strFromU8, zipSync } from "fflate";
import { extractDocxText } from "./docx-text";
import { readDocxZip } from "./docx-zip";
import { parseDocxResume, parseResumeText } from "./plain-text";

const root = existsSync("pnpm-workspace.yaml") ? process.cwd() : resolve("../..");
const fixture = (name: string) => readFileSync(resolve(root, "packages/import/src/fixtures/docx", `${name}.docx`));
const extract = (name: string) => extractDocxText(readDocxZip(fixture(name)));
const expectedJobs = [
	["Example Systems", "Software Engineer", "2021", "2024"],
	["Fictional Labs", "Release Engineer", "2018", "2021"],
];

function partsWith(path: string, replace: (xml: string) => string) {
	const parts = readDocxZip(fixture("english"));
	const original = parts.get(path);
	if (!original) throw new Error("Expected fixture part");
	parts.set(path, strToU8(replace(strFromU8(original))));
	return parts;
}

describe("Word text", () => {
	beforeEach(() => {
		// Happy DOM retains XML attribute prefixes but drops their namespace URIs.
		const getAttributeNS = Element.prototype.getAttributeNS;
		vi.spyOn(Element.prototype, "getAttributeNS").mockImplementation(function (
			this: Element,
			namespace: string | null,
			name: string,
		) {
			return (
				getAttributeNS.call(this, namespace, name) ??
				Array.from(this.attributes).find((attribute) => {
					const [prefix, local] = attribute.name.split(":");
					if (local !== name || !prefix) return false;
					let node: Element | null = this.parentElement;
					const localUri = this.getAttribute(`xmlns:${prefix}`);
					if (localUri !== null) return localUri === namespace;
					for (; node; node = node.parentElement) {
						const uri = node.getAttribute(`xmlns:${prefix}`);
						if (uri !== null) return uri === namespace;
					}
					return false;
				})?.value ??
				null
			);
		});
	});

	afterEach(() => vi.restoreAllMocks());

	it.each([
		["en-US", "Languages", "English: native", "English", "native"],
		["en-US", "Languages", "French: advanced (DELF B2)", "French", "advanced (DELF B2)"],
		["en-US", "Languages", "French — advanced (DELF B2)", "French", "advanced (DELF B2)"],
		["en-US", "Languages", "French (score: DELF B2)", "French", "score: DELF B2"],
		["ar-SA", "اللغات", "الإنجليزية: متقدّم (IELTS 7.5)", "الإنجليزية", "متقدم (IELTS 7.5)"],
	] as const)("reads %s Word language line %s / %s", (locale, section, text, language, fluency) => {
		const data = parseDocxResume(
			{ lines: [{ text: "Nora Example" }, { text: section, headingLevel: 2 }, { text, listLevel: 0 }] },
			{ locale },
		);
		expect(data.sections.languages.items).toMatchObject([{ language, fluency }]);
	});

	it("keeps Word heading levels, table columns and nested list levels", () => {
		const source = extract("structured-sections-english");
		expect(source.sourceText).toContain("Degree\t\tInstitution\t\tYear");
		expect(source).toMatchObject({
			partial: false,
			lines: expect.arrayContaining([
				{ text: "Rowan Example", headingLevel: 1 },
				{ text: "Experience", headingLevel: 2 },
				{ text: "Research Lead — Example Labs, Austin, TX", headingLevel: 3 },
				{ text: "Checked the sources", listLevel: 1 },
				expect.objectContaining({ text: "Area\t\tSkills", cells: ["Area", "Skills"] }),
			]),
		});
	});

	it("maps English headings, columns and list items to distinct CV facts", () => {
		const data = parseDocxResume(extract("structured-sections-english"), { locale: "en-US" });
		expect(data.basics).toMatchObject({
			name: "Rowan Example",
			headline: "Data Science & Research",
			location: "Austin, TX, USA (open to relocation to Riyadh)",
		});
		expect(data.sections.experience.items).toMatchObject([
			{ position: "Research Lead", company: "Example Labs", location: "Austin, TX", period: "2021 – Present" },
			{ position: "Research Intern", company: "Fictional Studio", location: "Boston, MA", period: "Summer 2020" },
		]);
		expect(data.sections.experience.items[0]?.description).toBe(
			"<ul><li>Published a guide<ul><li>Checked the sources</li></ul></li></ul>",
		);
		expect(data.sections.education.items).toMatchObject([
			{ degree: "BSc Mathematics, with distinction", school: "Example College", period: "2020" },
		]);
		expect(data.sections.skills.items).toMatchObject([{ name: "Analysis", keywords: ["SQL", "R", "Python"] }]);
		expect(data.sections.certifications.items).toMatchObject([
			{ title: "Data Methods", date: "2021" },
			{ title: "Survey Design", date: "2023" },
		]);
		expect(data.sections.publications.items).toMatchObject([
			{ title: "Guide to public data", publisher: "Example Press", date: "2024" },
			{ title: "Field Notes", date: "2020" },
		]);
	});

	it("maps RTL sections and numbered certificates without changing tatweel", () => {
		const data = parseDocxResume(extract("structured-sections-arabic"), { locale: "ar-SA" });
		expect(data.basics.name).toBe("نورة مثال");
		expect(data.sections.experience.items[0]).toMatchObject({
			position: "مديرة برامج",
			company: "شركة المثال",
			location: "الرياض",
			description: "<ul><li>طورت أدوات الـبحث</li></ul>",
		});
		expect(data.sections.education.items).toMatchObject([
			{ degree: "ماجستير إدارة الأعمال (MBA)", school: "جامعة المثال", period: "2019" },
		]);
		expect(data.sections.skills.items).toMatchObject([{ name: "الإدارة", keywords: ["Scrum", "Azure", "SQL"] }]);
		expect(data.sections.languages.items).toMatchObject([
			{ language: "العربية", fluency: "اللغة الأم" },
			{ language: "الإنجليزية", fluency: "متقدم (IELTS 7.5)" },
		]);
		expect(data.sections.projects.items).toMatchObject([{ name: "دليل البيانات" }, { name: "أرشيف رقمي" }]);
		expect(data.sections.volunteer.items).toMatchObject([
			{ organization: "نادي المثال" },
			{ organization: "منتدى المثال" },
		]);
		expect(data.sections.awards.items).toMatchObject([{ title: "جائزة البحث" }, { title: "جائزة الإرشاد" }]);
		expect(data.sections.certifications.items.map((item) => item.title)).toEqual(["Scrum", "Azure", "SQL", "ITIL"]);
		expect(data.customSections).toMatchObject([
			{ title: "العمل التطوعي والجوائز", items: [{ content: "<p>نشاط مشترك</p>" }, { content: "<p>مساهمة أخرى</p>" }] },
		]);
	});

	it.each(["english", "mixed-layout"])("extracts exact role and date pairs from %s", (name) => {
		const { sourceText, parseText, partial } = extract(name);
		expect(partial).toBe(false);
		expect(sourceText).toContain("nora@example.test");
		const data = parseResumeText(parseText, { locale: "en-US", preserveListBlocks: true });
		expect(data.basics).toMatchObject({ name: "Nora Example", email: "nora@example.test", phone: "+966 00 000 0000" });
		expect(
			data.sections.experience.items.map((item) => [item.company, item.position, item.dates?.start, item.dates?.end]),
		).toEqual(expectedJobs);
		expect(data.summary.content).toContain("<ul><li>");
		if (name === "english") {
			expect(sourceText).toContain("Built <services>.");
			expect(data.summary.content).toContain("Built &lt;services&gt;.");
		} else {
			expect(data.summary.content).toContain("<li>Published a guide</li>");
			expect(data.sections.skills.items.map((item) => item.name)).toEqual(["TypeScript", "SQL"]);
		}
	});

	it("retains authored Arabic marks only in the source", () => {
		const { sourceText, parseText } = extract("arabic");
		expect(sourceText).toContain("بًٌٍَُِّْٰنَتْ نِظامًا في عام ٢٠٢٤هـ.");
		expect(parseText).toContain("بنت نظاما في عام 2024هـ.");
		expect(sourceText).not.toContain("•");
		expect(parseResumeText(parseText, { locale: "ar-SA", preserveListBlocks: true }).summary.content).toContain(
			"<ul><li>طورت الأدوات</li></ul>",
		);
	});

	it.each([
		{
			language: "arabic",
			locale: "ar-SA",
			label: "المسمّى الوظيفي",
			name: "نورة مثال",
			headline: "مديرة برامج رقمية — PMP®",
			email: "noura@example.test",
			phone: "+966 50 000 0000",
			location: "جدة، المملكة العربية السعودية",
			url: "https://linkedin.com/in/noura-example",
		},
		{
			language: "english",
			locale: "en-US",
			label: "Title",
			name: "Robin Example, MSc",
			headline: "Senior Research Scientist & Data Engineering Lead",
			email: "robin@example.test",
			phone: "+1 (555) 010-0123",
			location: "Portland, OR, USA",
			url: "https://github.com/robin-example",
		},
	])("reads labeled contact table cells in $language", ({ language, locale, label, url, ...expected }) => {
		const { sourceText, parseText } = extract(`contact-table-${language}`);
		expect(sourceText).toContain(`${label}\t\t${expected.headline}`);
		const onUncertain = vi.fn();
		expect(parseResumeText(parseText, { locale, preserveListBlocks: true, onUncertain }).basics).toMatchObject({
			...expected,
			website: { url },
		});
		expect(onUncertain).not.toHaveBeenCalled();
	});

	it("distinguishes image-only from readable partial coverage", () => {
		expect(() => extract("image-only")).toThrow(expect.objectContaining({ code: "image-only" }));
		expect(extract("text-with-image")).toMatchObject({
			sourceText: expect.stringContaining("Nora Example"),
			partial: true,
		});
	});

	it("keeps text when a paragraph style exceeds the inheritance limit", () => {
		const parts = partsWith("word/document.xml", (xml) =>
			xml.replace(
				"<w:body>",
				'<w:body><w:p><w:pPr><w:pStyle w:val="Chain0"/></w:pPr><w:r><w:t>Keep this text</w:t></w:r></w:p>',
			),
		);
		const styles = Array.from(
			{ length: 70 },
			(_, index) => `<w:style w:styleId="Chain${index}"><w:basedOn w:val="Chain${index + 1}"/></w:style>`,
		).join("");
		const original = parts.get("word/styles.xml");
		if (!original) throw new Error("Expected fixture styles");
		parts.set("word/styles.xml", strToU8(strFromU8(original).replace("</w:styles>", `${styles}</w:styles>`)));
		expect(extractDocxText(parts)).toMatchObject({
			sourceText: expect.stringContaining("Keep this text"),
			partial: true,
		});
	});

	it("preserves hyperlink display text without resolving external relationships", () => {
		const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected request"));
		try {
			const parts = partsWith("word/document.xml", (xml) =>
				xml.replace(
					"<w:body>",
					'<w:body><w:p><w:hyperlink r:id="link"><w:r><w:t>Portfolio</w:t></w:r></w:hyperlink></w:p>',
				),
			);
			const path = "word/_rels/document.xml.rels";
			const rels = strFromU8(parts.get(path) ?? new Uint8Array());
			parts.set(
				path,
				strToU8(
					rels.replace(
						"</Relationships>",
						'<Relationship Id="link" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://portfolio.example.test" TargetMode="External"/></Relationships>',
					),
				),
			);
			const { sourceText } = extractDocxText(parts);
			expect(sourceText).toContain("Portfolio");
			expect(sourceText).not.toContain(".example.test");
			expect(fetch).not.toHaveBeenCalled();
		} finally {
			fetch.mockRestore();
		}
	});

	it("reads stored field results and skips field instructions", () => {
		const parts = partsWith("word/document.xml", (xml) =>
			xml.replace(
				"<w:body>",
				'<w:body><w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
					'<w:r><w:instrText>HYPERLINK "https://portfolio.example.test"</w:instrText></w:r>' +
					'<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
					'<w:r><w:t>Hidden instruction value</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>' +
					'<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>Portfolio</w:t></w:r>' +
					'<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>' +
					'<w:p><w:fldSimple w:instr="PAGE"><w:r><w:t>Page 1</w:t></w:r></w:fldSimple></w:p>',
			),
		);
		const { sourceText, partial } = extractDocxText(parts);
		expect(sourceText).toContain("Portfolio\nPage 1");
		expect(sourceText).not.toContain(".example.test");
		expect(sourceText).not.toContain("Hidden instruction value");
		expect(partial).toBe(false);
	});

	it("marks an unfinished field as partial", () => {
		const parts = partsWith("word/document.xml", (xml) =>
			xml.replace(
				"</w:body>",
				'<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>PAGE</w:instrText></w:r></w:p></w:body>',
			),
		);
		expect(extractDocxText(parts)).toMatchObject({
			sourceText: expect.stringContaining("Nora Example"),
			partial: true,
		});
	});

	it("rejects unsafe, malformed and non-Word packages", () => {
		const cases = [
			readDocxZip(zipSync({ "word/document.xml": strToU8("<document/>") })),
			partsWith("word/document.xml", (xml) => '<!DOCTYPE w:document [<!ENTITY fake "bad">]>' + xml),
			partsWith("word/document.xml", (xml) =>
				xml.replace('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', 'xmlns:w="urn:example"'),
			),
			partsWith("_rels/.rels", (xml) => xml.replace("/word/document.xml", "word/../word/document.xml")),
		];
		for (const parts of cases)
			expect(() => extractDocxText(parts)).toThrow(expect.objectContaining({ code: "invalid" }));
		expect(() =>
			extractDocxText(
				partsWith("[Content_Types].xml", (xml) =>
					xml.replace("wordprocessingml.document.main+xml", "ms-word.document.macroEnabled.main+xml"),
				),
			),
		).toThrow(expect.objectContaining({ code: "active-content" }));
	});

	it("rejects a parser-error document", () => {
		const parserError = new DOMParser().parseFromString("<parsererror/>", "application/xml");
		vi.spyOn(DOMParser.prototype, "parseFromString").mockReturnValue(parserError);
		expect(() => extract("english")).toThrow(expect.objectContaining({ code: "invalid" }));
	});

	it("reads the independent Office fixture", () => {
		const base = resolve(root, "tooling/document-qualification/import-layout");
		const expected = JSON.parse(readFileSync(resolve(base, "expected.json"), "utf-8"))["office-mixed"];
		const { parseText } = extractDocxText(readDocxZip(readFileSync(resolve(base, "office-mixed.docx"))));
		const data = parseResumeText(parseText, { locale: "en-US", preserveListBlocks: true });
		expect(data.basics.name).toBe(expected.name);
		expect(data.sections.experience.items.map((item) => [item.company, item.position])).toEqual(expected.fields);
	});
});
