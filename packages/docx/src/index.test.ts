// @vitest-environment happy-dom

import assert from "node:assert/strict";
import { describe, expect, it } from "vite-plus/test";
import { strFromU8, unzipSync } from "fflate";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { sampleResumeData } from "@reactive-resume/schema/resume/sample";
import { buildDocx } from "./index";

const withoutIsolates = (text: string | null | undefined) => (text ?? "").replace(/[\u2066\u2069]/gu, "");

it.each([
	["قائد مشاريع PMP®", "قائد مشاريع \u2066PMP®\u2069"],
	["الإنجليزية — IELTS 7.5", "الإنجليزية — \u2066IELTS 7.5\u2069"],
	["<b>IELTS</b> 7.5، ثم PMP<em>®</em>.", "\u2066IELTS 7.5\u2069، ثم \u2066PMP®\u2069."],
	["نص عربي فقط.", "نص عربي فقط."],
	["English text only.", "\u2066English text only.\u2069"],
] as const)("keeps %s in logical order in an Arabic Word export", async (content, expected) => {
	const data = structuredClone(defaultResumeData);
	data.metadata.page.locale = "ar-SA";
	data.metadata.layout.pages = [{ fullWidth: true, main: ["summary"], sidebar: [] }];
	data.summary.content = `<p>${content}</p>`;
	const blob = await buildDocx(data, undefined, { profile: "a05" });
	const xml = unzipSync(new Uint8Array(await blob.arrayBuffer()))["word/document.xml"];
	assert(xml);
	const doc = new DOMParser().parseFromString(strFromU8(xml), "application/xml");
	const paragraph = [...doc.getElementsByTagName("w:p")].find(
		(node) => withoutIsolates(node.textContent) === content.replace(/<\/?\w+>/gu, ""),
	);
	assert(paragraph);
	expect(paragraph.textContent).toBe(expected);
	const rtlRuns = [...paragraph.getElementsByTagName("w:r")].filter(
		(run) => run.getElementsByTagName("w:rtl")[0]?.getAttribute("w:val") !== "false",
	);
	expect(rtlRuns.map((run) => run.textContent).join("")).not.toMatch(/PMP|®|IELTS|7\.5/u);
});

describe("buildDocx", () => {
	it.each([
		["ar-SA", "true"],
		["en-US", "false"],
	] as const)("keeps every paragraph aligned for %s, including foreign-script text and dates", async (locale, bidi) => {
		const data = structuredClone(sampleResumeData);
		data.metadata.page.locale = locale;
		data.sections.skills.keywordLayout = "list";
		const [skill] = data.sections.skills.items;
		const [education] = data.sections.education.items;
		assert(skill && education);
		skill.keywords = ["Scrum", "Azure"];
		skill.proficiency = "";
		education.period = "2019";
		delete education.dates;
		data.summary.content = '<p dir="ltr">Latin text</p><p dir="rtl">نص عربي</p>';
		const blob = await buildDocx(data, (id) => id, { profile: "a05" });
		const xml = unzipSync(new Uint8Array(await blob.arrayBuffer()))["word/document.xml"];
		assert(xml);
		const doc = new DOMParser().parseFromString(strFromU8(xml), "application/xml");
		const paragraphs = [...doc.getElementsByTagName("w:p")];
		const contents = paragraphs.map((p) => withoutIsolates(p.textContent));
		expect(contents).toEqual(expect.arrayContaining(["Scrum", "Azure", "2019", "نص عربي"]));
		for (const p of paragraphs) {
			expect(p.getElementsByTagName("w:jc")[0]?.getAttribute("w:val")).toBe("start");
			const direction = p.getElementsByTagName("w:bidi")[0];
			assert(direction);
			expect(direction.getAttribute("w:val") ?? "true").toBe(bidi);
		}
		for (const text of ["Scrum", skill.name]) {
			const p = paragraphs[contents.indexOf(text)];
			expect(p?.getElementsByTagName("w:keepNext")).toHaveLength(1);
		}
		const year = paragraphs[contents.indexOf("2019")];
		expect(year?.previousElementSibling?.getElementsByTagName("w:keepNext")).toHaveLength(1);
	});

	it("retains Arabic text, mixed contacts and role/date order in the actual ZIP XML", async () => {
		const data = structuredClone(defaultResumeData);
		data.metadata.page.locale = "ar-SA";
		data.picture.hidden = true;
		data.basics.name = "لَيْلَى الحربي";
		data.basics.phone = "+966 50 123 4567";
		data.basics.email = "synthetic@example.test";
		data.summary.content = "<p>أطوّر خدمات Node.js آمنة.</p>";
		data.sections.experience.title = "الخبرة العملية";
		data.sections.experience.items = [
			{
				id: "job",
				hidden: false,
				company: "شركة الأفق",
				position: "مهندسة برمجيات",
				period: "",
				dates: { start: "2020", end: "2022", present: false },
				location: "الرياض",
				website: { url: "", label: "", inlineLink: false },
				description: "<p>طورت خدمات آمنة.</p>",
				roles: [],
			},
		];
		data.metadata.layout.pages = [{ fullWidth: true, main: ["summary", "experience"], sidebar: [] }];
		const files = unzipSync(new Uint8Array(await (await buildDocx(data)).arrayBuffer()));
		const entry = (path: string) => {
			const bytes = files[path];
			assert(bytes);
			return strFromU8(bytes);
		};
		const xml = entry("word/document.xml");
		const styles = entry("word/styles.xml");
		for (const value of [
			data.basics.name,
			data.basics.phone,
			data.basics.email,
			"أطوّر خدمات Node.js آمنة.",
			"شركة الأفق",
			"مهندسة برمجيات",
			"2020",
			"2022",
		])
			expect(xml).toContain(value);
		expect(styles + entry("word/settings.xml")).toContain("w:bidi");
		expect(xml.indexOf("شركة الأفق")).toBeLessThan(xml.indexOf("مهندسة برمجيات"));
		expect(xml.indexOf("2020")).toBeLessThan(xml.indexOf("2022"));
	});
	it("returns a Blob for the sample resume", async () => {
		const blob = await buildDocx(sampleResumeData);
		expect(blob).toBeInstanceOf(Blob);
		expect(blob.size).toBeGreaterThan(0);
	});
});

it("packs a flowing A05 profile with explicit directions, safe links and real lists", async () => {
	const data = structuredClone(defaultResumeData);
	data.metadata.page.locale = "ar-SA";
	data.basics.name = "لَيْلَى الحربي";
	data.basics.email = "synthetic@example.test";
	data.basics.phone = "+٩٦٦ (٥٠) ١٢٣-٤٥٦٧";
	data.metadata.layout.pages = [
		{ fullWidth: false, main: ["summary"], sidebar: ["experience"] },
		{ fullWidth: true, main: ["extra"], sidebar: ["skills"] },
	];
	data.summary.title = "ملخص خاص";
	data.summary.content = [
		'<p dir="rtl">Ready <strong><em>لِلتَّوَاصُلِ</em></strong> ',
		'<a href="https://example.test/١">https://example.test/١</a>، ',
		"<b>+٩٦٦</b> (٥٠) ١٢٣-٤٥٦٧، ٢٠٢٠/٠١ – ٢٠٢١/٠٢.</p>",
		'<ol start="4" dir="rtl"><li><p>المرحلة الأولى</p><ul><li>Nested</li></ul></li><li>المرحلة الثانية</li></ol>',
	].join("");
	data.sections.experience.items = [
		{
			id: "job",
			hidden: false,
			company: "شركة الأفق",
			position: "",
			period: "",
			location: "",
			website: { url: "", label: "", inlineLink: false },
			description: "",
			roles: [
				{ id: "lead", position: "قائدة", period: "٢٠٢٠ / ٢٠٢١", description: "<p>وصف القيادة</p>" },
				{ id: "dev", position: "مهندسة", period: "٢٠٢٢ / ٢٠٢٣", description: "<p>وصف الهندسة</p>" },
			],
		},
	];
	data.customSections = [
		{
			id: "extra",
			type: "summary",
			title: "عنوان مؤلف",
			hidden: false,
			columns: 1,
			icon: "note",
			keepTogether: false,
			startOnNewPage: false,
			items: [
				{ id: "visible", hidden: false, content: '<p><a href="javascript:alert(1)">Visible detail</a></p>' },
				{ id: "hidden", hidden: true, content: "<p>Hidden detail</p>" },
			],
		},
	];
	data.sections.skills.items = [
		{
			id: "omitted",
			hidden: false,
			name: "Sidebar omitted",
			icon: "",
			iconColor: "",
			level: 0,
			proficiency: "",
			keywords: [],
		},
	];

	const original = structuredClone(data);
	const blob = await buildDocx(data, (id) => (id === "experience" ? "الخبرة" : "Default title"), { profile: "a05" });
	expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
	expect(data).toEqual(original);
	const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
	const parse = (name: string) => {
		const bytes = files[name];
		assert(bytes);
		return new DOMParser().parseFromString(strFromU8(bytes), "application/xml");
	};
	const tags = (node: Document | Element, name: string) => [...node.getElementsByTagName(name)];
	const doc = parse("word/document.xml");
	const paragraphs = tags(doc, "w:p");
	const rawText = (node: Element) =>
		tags(node, "w:t")
			.map((run) => run.textContent)
			.join("");
	const text = (node: Element) => withoutIsolates(rawText(node));
	expect(paragraphs.map(text).filter(Boolean)).toEqual([
		"لَيْلَى الحربي",
		"synthetic@example.test",
		"+966 (50) 123-4567",
		"ملخص خاص",
		"Ready لِلتَّوَاصُلِ https://example.test/1، +966 (50) 123-4567، 2020/01 – 2021/02.",
		"المرحلة الأولى",
		"Nested",
		"المرحلة الثانية",
		"الخبرة",
		"شركة الأفق",
		"قائدة",
		"2020 / 2021",
		"وصف القيادة",
		"مهندسة",
		"2022 / 2023",
		"وصف الهندسة",
		"عنوان مؤلف",
		"Visible detail",
	]);
	for (const name of ["w:tbl", "w:tab", "w:pageBreakBefore"]) expect(tags(doc, name)).toHaveLength(0);
	const [, contact, , heading, mixed] = paragraphs;
	assert(contact && heading && mixed);
	expect(tags(contact, "w:bidi")).toHaveLength(1);
	expect(tags(contact, "w:jc")[0]?.getAttribute("w:val")).toBe("start");
	expect(rawText(contact)).toBe("\u2066synthetic@example.test\u2069");
	for (const date of ["2020 / 2021", "2022 / 2023"]) {
		const period = paragraphs.find((paragraph) => text(paragraph) === date);
		assert(period);
		expect(tags(period, "w:bidi")).toHaveLength(1);
		expect(tags(period, "w:jc")[0]?.getAttribute("w:val")).toBe("start");
		expect(rawText(period)).toBe(`\u2066${date}\u2069`);
		expect(tags(period, "w:keepNext")).toHaveLength(1);
	}
	expect(tags(mixed, "w:bidi")).toHaveLength(1);
	expect([...rawText(mixed).matchAll(/\u2066(.*?)\u2069/gu)].map((match) => match[1])).toEqual(
		expect.arrayContaining(["https://example.test/1", "+966 (50) 123-4567", "2020/01 – 2021/02"]),
	);
	const arabic = tags(mixed, "w:r").find((run) => text(run) === "لِلتَّوَاصُلِ");
	assert(arabic);
	for (const name of ["w:rtl", "w:bCs", "w:iCs"]) expect(tags(arabic, name)).toHaveLength(1);
	expect(tags(arabic, "w:rFonts")[0]?.getAttribute("w:cs")).toBe("Arial");
	expect(tags(arabic, "w:sz")[0]?.getAttribute("w:val")).toBe(tags(arabic, "w:szCs")[0]?.getAttribute("w:val"));
	expect(tags(arabic, "w:lang")[0]?.getAttribute("w:bidi")).toBe("ar-SA");
	const english = tags(mixed, "w:r").find((run) => text(run).trim() === "Ready");
	assert(english);
	expect(tags(english, "w:lang")[0]?.getAttribute("w:val")).toBe("en-US");
	expect(tags(english, "w:rFonts")[0]?.getAttribute("w:ascii")).toBe("Arial");
	const styles = parse("word/styles.xml");
	expect(tags(styles, "w:rFonts").some((fonts) => fonts.getAttribute("w:cs") === "Arial")).toBe(true);
	expect(tags(heading, "w:pStyle")[0]?.getAttribute("w:val")).toBe("Heading2");
	expect(tags(heading, "w:keepNext")).toHaveLength(1);

	const numbering = parse("word/numbering.xml");
	const listLevel = (paragraph: Element) => tags(paragraph, "w:ilvl")[0]?.getAttribute("w:val");
	expect(paragraphs.slice(5, 8).map(listLevel)).toEqual(["0", "1", "0"]);
	expect(tags(numbering, "w:start").some((start) => start.getAttribute("w:val") === "4")).toBe(true);
	expect(tags(numbering, "w:lvlJc").some((jc) => jc.getAttribute("w:val") === "right")).toBe(true);
	const links = tags(parse("word/_rels/document.xml.rels"), "Relationship").map((link) => link.getAttribute("Target"));
	expect(links).toContain("https://example.test/%D9%A1");
	expect(links).toContain("mailto:synthetic@example.test");
	expect(links.some((link) => link?.includes("javascript:"))).toBe(false);
});

it("keeps mixed punctuation, combining marks and international contact text in the correct runs", async () => {
	const data = structuredClone(defaultResumeData);
	data.metadata.page.locale = "ar-SA";
	data.metadata.layout.pages = [{ fullWidth: true, main: ["summary"], sidebar: [] }];
	data.summary.content = '<p dir="rtl">توجد Node.<b>js</b> و<strong>ل</strong>َدى https://example.test/سيرة.</p>';

	const files = unzipSync(new Uint8Array(await (await buildDocx(data, undefined, { profile: "a05" })).arrayBuffer()));
	const xml = files["word/document.xml"];
	assert(xml);
	const doc = new DOMParser().parseFromString(strFromU8(xml), "application/xml");
	const runs = [...doc.getElementsByTagName("w:r")].map((run) => {
		const rtl = run.getElementsByTagName("w:rtl")[0];
		return {
			text: withoutIsolates(run.getElementsByTagName("w:t")[0]?.textContent),
			rtl: Boolean(rtl && !["false", "0"].includes(rtl.getAttribute("w:val") ?? "")),
		};
	});

	expect(runs).toEqual(
		expect.arrayContaining([
			{ text: "Node.", rtl: false },
			{ text: "js", rtl: false },
			{ text: "لَ", rtl: true },
			{ text: "https://example.test/", rtl: false },
			{ text: "سيرة", rtl: true },
			{ text: ".", rtl: true },
		]),
	);
	const content = [...doc.getElementsByTagName("w:t")].map((run) => run.textContent).join("");
	expect(content).toContain("\u2066https://example.test/سيرة\u2069");
});
