import { writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";

const types = "http://schemas.openxmlformats.org/package/2006/content-types";
const rels = "http://schemas.openxmlformats.org/package/2006/relationships";
const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const run = (text) => `<w:r><w:t xml:space="preserve">${escape(text)}</w:t></w:r>`;
const paragraph = (text, properties = "") => `<w:p>${properties}${run(text)}</w:p>`;
const heading = (text) => paragraph(text, '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>');
const bullet = (text) => paragraph(text, '<w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>');
const inheritedList = (text) => paragraph(text, '<w:pPr><w:pStyle w:val="ListDerived"/></w:pPr>');
const rtl = (text) => paragraph(text, "<w:pPr><w:bidi/></w:pPr>");
const row = (...cells) => `<w:tr>${cells.map((cell) => `<w:tc>${cell}</w:tc>`).join("")}</w:tr>`;
const table = (...rows) => `<w:tbl>${rows.join("")}</w:tbl>`;
const tag = (name, body) => `<w:${name} xmlns:w="${word}" xmlns:r="${office}">${body}</w:${name}>`;
const image =
	'<w:p><w:r><w:drawing><fake:linked xmlns:fake="urn:example" r:link="rIdExternalImage"/></w:drawing></w:r></w:p>';
const pixel = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jNioAAAAASUVORK5CYII=",
	"base64",
);
const jobs = [
	["Example Systems", "Software Engineer", "2021–2024"],
	["Fictional Labs", "Release Engineer", "2018–2021"],
];
const english =
	paragraph("Nora Example") +
	heading("Summary") +
	paragraph("Built <services>.") +
	bullet("Helped teammates") +
	heading("Work Experience") +
	jobs.map(([employer, title, dates]) => paragraph(`${employer} — ${title}  ${dates}`)).join("");
const arabic =
	rtl("نُورَة مِثال") +
	heading("الملخص") +
	rtl("بًٌٍَُِّْٰنَتْ نِظامًا في عام ٢٠٢٤هـ.") +
	bullet("طوّرت الأدوات") +
	heading("الخبرات العملية") +
	rtl("شركة المثال — مهندسة برمجيات  ٢٠٢١–٢٠٢٤");
const mixed =
	paragraph("Nora Example") +
	table(
		row(
			heading("Summary") + paragraph("Built tools لفريق الاختبار.") + inheritedList("Published a guide"),
			heading("Skills") + paragraph("TypeScript, SQL"),
		),
	) +
	heading("Work Experience") +
	table(...jobs.map(([employer, title, dates]) => row(paragraph(employer), paragraph(title), paragraph(dates))));
const contactTable = (name, details, summary) =>
	paragraph(name) +
	table(...details.map(([label, value]) => row(paragraph(label), paragraph(value)))) +
	heading(summary);

for (const [name, body, images, omitHeader] of [
	["english", english, false],
	["arabic", arabic, false],
	["mixed-layout", mixed, false],
	["image-only", image, true, true],
	["text-with-image", english + image, true],
	[
		"contact-table-arabic",
		contactTable(
			"نورة مثال",
			[
				["المسمّى الوظيفي", "مديرة برامج رقمية — PMP®"],
				["البريد", "noura@example.test"],
				["الجوال", "+966 50 000 0000"],
				["المدينة", "جدة، المملكة العربية السعودية"],
				["لينكدإن", "linkedin.com/in/noura-example"],
			],
			"الملخص",
		),
		false,
		true,
	],
	[
		"contact-table-english",
		contactTable(
			"Robin Example, MSc",
			[
				["Title", "Senior Research Scientist & Data Engineering Lead"],
				["Email", "robin@example.test"],
				["Phone", "+1 (555) 010-0123"],
				["Location", "Portland, OR, USA (open to relocation to Dubai)"],
				["GitHub", "github.com/robin-example"],
			],
			"Summary",
		),
		false,
		true,
	],
]) {
	const parts = {
		"[Content_Types].xml": `<Types xmlns="${types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`,
		"_rels/.rels": `<Relationships xmlns="${rels}"><Relationship Id="main" Type="${office}/officeDocument" Target="/word/document.xml"/></Relationships>`,
		"word/document.xml": tag(
			"document",
			`<w:body>${body}<w:sectPr>${omitHeader ? "" : '<w:headerReference r:id="header" />'}</w:sectPr></w:body>`,
		),
		"word/_rels/document.xml.rels": `<Relationships xmlns="${rels}"><Relationship Id="header" Type="${office}/header" Target="header1.xml"/><Relationship Id="list" Type="${office}/numbering" Target="numbering.xml"/><Relationship Id="style" Type="${office}/styles" Target="styles.xml"/><Relationship Id="rIdExternalImage" Type="${office}/image" Target="https://images.example.test/never.png" TargetMode="External"/></Relationships>`,
		"word/header1.xml": tag(
			"hdr",
			table(
				row(paragraph("Email:"), `<w:p>${run("nora@")}${run("example.test")}</w:p>`),
				row(paragraph("Phone:"), paragraph("+966 00 000 0000")),
			),
		),
		"word/styles.xml": tag(
			"styles",
			'<w:style w:type="paragraph" w:styleId="ListBase"><w:pPr><w:numPr><w:numId w:val="2"/></w:numPr></w:pPr></w:style><w:style w:type="paragraph" w:styleId="ListDerived"><w:basedOn w:val="ListBase"/></w:style>',
		),
		"word/numbering.xml": tag(
			"numbering",
			'<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>',
		),
	};
	const bytes = Object.fromEntries(Object.entries(parts).map(([path, xml]) => [path, strToU8(xml)]));
	if (images) bytes["word/media/pixel.png"] = pixel;
	writeFileSync(new URL(`${name}.docx`, import.meta.url), zipSync(bytes, { level: 6, mtime: new Date(2000, 0, 1) }));
}
