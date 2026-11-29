import type { RawPage, RawTextItem } from "./types";
import { expect, it } from "vite-plus/test";
import { buildPage } from "./extract";
import { assemblePdfLines, layoutPdfPage } from "./line-layout";

const run = (str: string, x: number, width: number, dir: "ltr" | "rtl" = "rtl", y = 200): RawTextItem => ({
	str,
	dir,
	width,
	height: 10,
	transform: [10, 0, 0, 10, x, y],
	fontRef: "body",
	hasEol: false,
});
const page = (...items: RawTextItem[]): RawPage => ({
	pageNumber: 1,
	width: 500,
	height: 300,
	rotation: 0,
	items,
	operators: null,
});

it("preserves real Arabic spaces across same-run words", () => {
	expect(assemblePdfLines(page(run("نواف السهلي", 20, 60)))).toMatchObject([
		{ text: "نواف السهلي", recovery: "exact" },
	]);
});

it("preserves an LTR number before an acronym inside an RTL line", () => {
	expect(
		assemblePdfLines(page(run("راجعت", 57, 28), run("12", 40, 12, "ltr"), run("KPI", 20, 16, "ltr"))),
	).toMatchObject([{ text: "راجعت 12 KPI", recovery: "ambiguous" }]);
});

it("marks overlapping mixed-direction text as ambiguous even when tagged", () => {
	const tagged = (item: RawTextItem) => ({ ...item, markedContentId: "p" });
	const source = page(tagged(run("KPI", 20, 26, "ltr")), tagged(run("راجعت", 32, 28)));
	source.structure = [{ role: "P", contentIds: ["p"] }];
	expect(assemblePdfLines(source)).toMatchObject([{ recovery: "ambiguous" }]);
});

it("marks indistinguishable Forme number and acronym orders as ambiguous", () => {
	const source = page(
		run("قبل النشر.", 246.43, 41.35),
		run(" ", 287.78, 2.6, "ltr"),
		run("KPI", 290.38, 15.63, "ltr"),
		run(" ", 306.01, 2.6, "ltr"),
		run("راجعت 12", 308.61, 43),
	);
	source.items = source.items.map((item) => ({ ...item, markedContentId: "p" }));
	source.structure = [{ role: "P", contentIds: ["p"] }];
	expect(assemblePdfLines(source)).toMatchObject([{ text: "راجعت 12 KPI قبل النشر.", recovery: "ambiguous" }]);
});

it("separates script transitions with a measurable item gap", () => {
	expect(assemblePdfLines(page(run("BandAI", 20, 30, "ltr"), run("بصفة", 56, 18)))[0]?.text).toBe("BandAI بصفة");
	expect(assemblePdfLines(page(run("22%", 20, 20, "ltr"), run("تحسن", 44, 24)))[0]?.text).toContain("22%");
});

it("puts the percent sign after a standalone number on an RTL page", () => {
	const source = page(run("%22", 20, 20, "ltr"));
	const geometry = buildPage(source, 2, true);
	expect(layoutPdfPage(source, geometry, "rtl").lines[0]?.text).toBe("22%");
	expect(layoutPdfPage(source, geometry, "ltr").lines[0]?.text).toBe("%22");
});

it.each(["01/2024-02/2026", "02/2026-01/2024"])("keeps the source order of RTL month interval %s", (range) => {
	const source = page(run(range, 20, 75, "ltr"), run("BandAI", 105, 30, "ltr"));
	expect(layoutPdfPage(source, buildPage(source, 2, true), "rtl", "Forme").lines[0]?.text).toBe(`BandAI  ${range}`);
});

it("preserves Forme Arabic word fragments with overlapping glyph bounds after a page break", () => {
	const fragments = [
		["ذ،", 343.36, 7.46],
		["ي", 348.24, 3.6],
		["ف", 347.23, 3.87],
		["ن", 348.16, 2.92],
		["ت", 346.96, 3.6],
		["ة وال", 346.73, 16.35],
		["ي", 360.5, 3.6],
		["محل", 360.6, 12.78],
		["ر ال", 369.55, 10.93],
		["طوي", 377.73, 13],
		["ت", 386.61, 3.6],
		["ة ال", 386.38, 11.67],
		["ئ", 394.79, 2.92],
		["ي", 395.13, 3.6],
		["ة إعداد ب", 393.76, 30.43],
		["مت", 420.07, 6.97],
		["أت", 422.75, 7.05],
		["ل worktree-compose", 426.03, 93.28, "ltr"],
	] as const;
	const source = page(
		...fragments.map(([text, x, width, direction]) => ({ ...run(text, x, width, direction), markedContentId: "p" })),
	);
	source.structure = [{ role: "P", contentIds: ["p"] }];
	expect(layoutPdfPage(source, buildPage(source, 2, true), "rtl", "Forme").lines[0]?.logical).toMatchObject({
		text: "worktree-compose لأتمتة إعداد بيئة التطوير المحلية والتنفيذ،",
		recovery: "ambiguous",
	});
});

it("does not reverse logical runs twice and preserves a soft glyph boundary", () => {
	expect(assemblePdfLines(page(run("مهندس", 52, 35), run("برمج", 28, 20), run("يات", 15, 13)))[0]?.text).toBe(
		"مهندس برمجيات",
	);
});

it("keeps text when the item geometry cannot establish a reading order", () => {
	expect(assemblePdfLines(page({ ...run("Readable", 0, 0, "ltr"), geometryUncertain: true }))).toMatchObject([
		{ text: "Readable", recovery: "ambiguous" },
	]);
});

it("keeps tagged contact fields and their punctuation together in an Arabic row", () => {
	const tagged = (markedContentId: string, item: RawTextItem) => ({ ...item, markedContentId });
	const source = page(
		tagged("city", run("الرياض", 20, 25)),
		tagged("phone", run("+", 52, 5, "ltr")),
		tagged("phone", run("966 50 123 4567", 57, 65, "ltr")),
		tagged("email", run("s", 131, 5, "ltr")),
		tagged("email", run("ynthetic@example", 131, 76, "ltr")),
		tagged("email", run(".", 207, 3, "ltr")),
		tagged("email", run("test", 210, 18, "ltr")),
	);
	expect(assemblePdfLines(source)).toMatchObject([
		{ text: "synthetic@example.test  +966 50 123 4567  الرياض", recovery: "exact" },
	]);
});

it("keeps an already logical Arabic cluster when neighboring shaped glyphs do not establish its order", () => {
	expect(assemblePdfLines(page(run("ﻡ", 20, 5), run("ﺎ", 25, 5), run("ﻋ", 30, 5), run("في", 40, 10)))).toMatchObject([
		{ text: "في عام", recovery: "ambiguous" },
	]);
});

it("decodes a single Arabic presentation ligature in its Unicode logical order", () => {
	expect(assemblePdfLines(page(run("ﲆ", 20, 12), run("ﻴ", 32, 5), run("ﻟ", 37, 4)))).toMatchObject([
		{ text: "ليلى", recovery: "exact" },
	]);
});

it.each(["ltr", "rtl"] as const)("keeps a full-width footer below a two-column %s body", (direction) => {
	const at = (text: string, x: number, y: number, width: number) => ({
		...run(text, x, width, "ltr"),
		transform: [10, 0, 0, 10, x, y] as RawTextItem["transform"],
	});
	const columns = [
		Array.from({ length: 15 }, (_, index) => (index ? `Left row ${index}` : "Skills")),
		Array.from({ length: 15 }, (_, index) => (index ? `Right row ${index}` : "Education")),
	];
	const source = page(
		at("Page header", 30, 280, 440),
		...columns.flatMap((lines, index) => lines.map((text, row) => at(text, index ? 300 : 30, 250 - row * 14, 125))),
		at("Page footer", 30, 30, 440),
	);
	const lines = layoutPdfPage(source, buildPage(source, 2, true), direction).lines;
	expect(lines.map(({ text }) => text)).toEqual([
		"Page header",
		...(direction === "ltr" ? columns : [...columns].reverse()).flat(),
		"Page footer",
	]);
});

it("keeps a wrapped tagged heading together beside a different tagged paragraph", () => {
	const first = { ...run("عنوان القسم", 310, 130), markedContentId: "heading-1" };
	const second = {
		...run("متابعة العنوان", 310, 130),
		markedContentId: "heading-2",
		transform: [10, 0, 0, 10, 310, 185] as const,
	};
	const body = { ...run("مؤسسة النور", 140, 120), markedContentId: "company" };
	const source = page(body, first, second);
	source.structure = [
		{ role: "P", contentIds: ["company"] },
		{ role: "P", contentIds: ["heading-1", "heading-2"] },
	];
	expect(layoutPdfPage(source, buildPage(source, 2, true), "rtl", "Forme").lines.map(({ text }) => text)).toEqual([
		"عنوان القسم",
		"متابعة العنوان",
		"مؤسسة النور",
	]);
});

function positioned(entries: readonly (readonly [string, number, number, string?])[]): NonNullable<RawPage["glyphs"]> {
	return entries.map(([text, x, width, markedContentId], index) => ({
		text,
		baseline: [
			[x, 200],
			[x + width, 200],
		],
		box: { x, y: 200, width, height: 10 },
		fontRef: "body",
		fontSize: 10,
		spaceWidth: 3,
		source: {
			page: 1,
			operatorStart: 4,
			operatorEnd: 4,
			glyphStart: index,
			glyphEnd: index,
			...(markedContentId ? { markedContentId } : {}),
		},
	}));
}

it("separates adjacent tagged paragraphs when one paragraph spans several content IDs", () => {
	const source = page(run("المهارات", 20, 40), run("شركة المثال", 110, 64));
	source.structure = [
		{ role: "P", contentIds: ["skills"] },
		{ role: "P", contentIds: ["company-name", "company-label"] },
	];
	source.glyphs = positioned([
		["المهارات", 20, 40],
		["المثال", 110, 36],
		[" ", 146, 3],
		["شركة", 149, 25],
	]).map((glyph, index) => ({
		...glyph,
		source: {
			...glyph.source,
			markedContentId: index === 0 ? "skills" : index === 3 ? "company-label" : "company-name",
		},
	}));

	expect(layoutPdfPage(source, buildPage(source, 2, true), "rtl").lines.map(({ text }) => text)).toEqual([
		"شركة المثال",
		"المهارات",
	]);
});

it("reads brackets once when ActualText already supplies their logical characters", () => {
	const source = page(run("عمل (الرياض)", 20, 70));
	source.glyphs = positioned([
		[")", 20, 4],
		["الرياض", 24, 27],
		["(", 51, 4],
		[" ", 55, 3],
		["عمل", 58, 15],
	]).map((glyph) => {
		if (glyph.text === ")" || glyph.text === "(")
			return { ...glyph, actualText: true, mirroredText: glyph.text === ")" ? "(" : ")" };
		return glyph;
	});

	expect(assemblePdfLines(source)).toMatchObject([{ text: "عمل (الرياض)" }]);
});

it.each(["logical", "visual"])(
	"keeps tagged logical parentheses around an RTL percentage in %s paint order",
	(order) => {
		const source = page(run("raw", 20, 120));
		const glyphs = [
			["النسبة", 95, 25, "label"],
			[" ", 92, 3, "label"],
			["(", 88, 4, "opening"],
			["%", 84, 4, "score"],
			["91", 76, 8, "score"],
			[")", 72, 4, "closing"],
		] as const;
		source.glyphs = positioned(order === "logical" ? glyphs : glyphs.toReversed());
		expect(assemblePdfLines(source)[0]?.text).toBe("النسبة (91%)");
	},
);

it.each(["%20", "20%"])("keeps the RTL percentage %s associated with its digits", (quantity) => {
	const source = page(run("تحسن", 45, 18));
	source.glyphs = positioned([
		[".", 20, 3],
		...[...quantity].map((text, index) => [text, 23 + index * 4, 4] as const),
		[" ", 35, 3],
		["تحسن", 38, 20],
	]);
	expect(assemblePdfLines(source)).toMatchObject([{ text: "تحسن 20%.", recovery: "exact" }]);
});

it("recovers a replacement that echoes Arabic glyphs in visual order and retains its field gap", () => {
	const source = page(run("جامعة المثال بكالوريوس", 20, 90));
	source.glyphs = positioned([
		["سويرولاكب  ", 20, 43],
		["لاثملا ةعماج", 63, 48],
	]).map((glyph) => ({
		...glyph,
		actualText: true,
		visualReplacement: true,
	}));
	expect(assemblePdfLines(source)).toMatchObject([{ text: "جامعة المثال  بكالوريوس", recovery: "exact" }]);
});

it("inserts a word space inside an Arabic item using the glyph gap", () => {
	const source = page(run("أنظمةرسمية", 20, 60));
	source.glyphs = positioned([
		["رسمية", 20, 22],
		["أنظمة", 45, 22],
	]);
	expect(assemblePdfLines(source)[0]?.text).toBe("أنظمة رسمية");
});

it("keeps multi-letter mappings intact as it reconstructs words inside one PDF item", () => {
	const source = page(run("العالقات املديرية", 20, 60));
	source.glyphs = positioned([
		["ة", 20, 4],
		["ي", 24, 4],
		["ر", 28, 4],
		["ي", 32, 4],
		["د", 36, 4],
		["لم", 40, 5],
		["ا", 45, 2],
		["ت", 51, 4],
		["ا", 55, 2],
		["ق", 57, 4],
		["لا", 61, 4],
		["ع", 65, 4],
		["ل", 69, 3],
		["ا", 72, 2],
	]);
	expect(assemblePdfLines(source)).toMatchObject([
		{
			text: "العلاقات المديرية",
			sources: expect.arrayContaining([{ page: 1, operatorStart: 4, operatorEnd: 4, glyphStart: 10, glyphEnd: 10 }]),
		},
	]);
});

it("recovers word spacing across digit boundaries with positioned space evidence", () => {
	const source = page(run("عمل41موظف", 20, 60));
	source.glyphs = positioned([
		["موظف", 20, 16],
		["4", 38, 5],
		["1", 43, 5],
		["عمل", 50, 13],
	]);
	expect(assemblePdfLines(source)[0]?.text).toBe("عمل 41 موظف");
});

it("keeps tightly positioned tagged contacts in distinct RTL cells", () => {
	const source = page(run("الرياض+966 50 123 4567 synthetic@example.test", 20, 200));
	source.glyphs = positioned([
		["الرياض", 20, 25],
		["+", 48, 5],
		["966 50 123 4567", 53, 65],
		["synthetic@example.test", 126, 90],
	]).map((glyph, index) => ({
		...glyph,
		source: { ...glyph.source, markedContentId: index === 0 ? "city" : index === 3 ? "email" : "phone" },
	}));
	expect(assemblePdfLines(source)).toMatchObject([
		{ text: "synthetic@example.test  +966 50 123 4567  الرياض", recovery: "exact" },
	]);
});

it("ignores a Word positioning space that lies inside the adjacent Arabic glyph", () => {
	const source = page(run("raw", 20, 80));
	source.glyphs = positioned([
		["ة", 20, 4],
		[" ", 20.12, 1.36],
		["العملي", 24, 23],
		[" ", 47, 1.36],
		["الخبرات", 48.36, 28],
	]);
	expect(assemblePdfLines(source)[0]?.text).toBe("الخبرات العملية");
});

it("joins touching phone and email fragments across PDF content tags", () => {
	const source = page(run("raw", 20, 140));
	source.glyphs = positioned([
		["جدة", 20, 20, "city"],
		["sample", 48, 25, "local"],
		["@", 73, 6, "at"],
		["example.test", 79, 43, "domain"],
		["+", 130, 5, "code"],
		["966", 135, 12, "code"],
		["500000000", 147, 36, "number"],
	]);
	expect(layoutPdfPage(source, buildPage(source, 2, true), "rtl").lines[0]?.text).toBe(
		"+966500000000  sample@example.test  جدة",
	);
});

it("keeps a tagged contact separator out of a touching email address", () => {
	const source = page(run("raw", 20, 180));
	source.glyphs = positioned([
		["جدة", 20, 20, "city"],
		[" ", 40, 3, "city"],
		["-", 43, 3, "city"],
		["sample-name@example.test", 46, 105, "email"],
		[" ", 151, 3, "label"],
		[":", 154, 3, "label"],
		["البريد", 157, 27, "label"],
	]);
	expect(layoutPdfPage(source, buildPage(source, 2, true), "rtl").lines[0]?.text).toBe(
		"البريد: sample-name@example.test - جدة",
	);
});

it("recovers a tagged RTL year range when the source emits its right-hand year first", () => {
	const source = page(run("raw", 20, 110));
	source.glyphs = positioned([
		["2020", 100, 16, "start"],
		["-", 95, 3, "separator"],
		["2022", 77, 16, "end"],
		[" ", 74, 3, "company"],
		["شركة المثال", 20, 54, "company"],
	]);
	expect(assemblePdfLines(source)[0]?.text).toBe("2020 - 2022 شركة المثال");
});

it("preserves authored mixed identifiers and Arabic compatibility text", () => {
	const source = page(run("raw", 20, 60));
	source.glyphs = positioned([
		["APIv2", 20, 18],
		["برنامج", 41, 20],
		["ـ", 61, 4],
		["ﷺ", 68, 8],
		["ﻻ", 79, 6],
	]);
	expect(assemblePdfLines(source)[0]?.text).toBe("لا ﷺ ـبرنامج APIv2");
});

it("attaches a detached vowel to the only overlapping base", () => {
	const source = page(run("باء", 20, 60));
	source.glyphs = positioned([
		["ء", 20, 4],
		["ا", 24, 4],
		["ب", 28, 6],
		["ُ", 30, 0],
	]);
	expect(assemblePdfLines(source)[0]?.text).toBe("بُاء");
});

it.each(["لا", "لأ", "لإ", "لآ", "ﻹ"])("keeps the logical order of a rotated %s glyph", (ligature) => {
	const source = page(run("اإلرشـاد", 20, 40));
	source.glyphs = positioned([
		["د", 20, 4],
		["ا", 24, 4],
		["ـ", 28, 2],
		["ـ", 30, 2],
		["ش", 32, 4],
		["ر", 36, 4],
		[ligature, 40, 8],
		["ا", 48, 4],
	]).map((glyph) => ({
		...glyph,
		baseline: [
			[150, 250 - glyph.box.x],
			[150, 250 - glyph.box.x - glyph.box.width],
		],
		box: { x: 150, y: 250 - glyph.box.x - glyph.box.width, width: 10, height: glyph.box.width },
	}));
	expect(assemblePdfLines(source).map(({ text }) => text)).toEqual([`ا${ligature.normalize("NFKC")}رشاد`]);
});

it("attaches an off-baseline Arabic vowel with nonzero advance", () => {
	const source = page(run("نهر", 20, 35));
	source.glyphs = positioned([
		["ر", 20, 5],
		["ِ", 26, 3],
		["ه", 25, 7],
		["ن", 32, 5],
	]).map((glyph) =>
		glyph.text === "ِ"
			? {
					...glyph,
					baseline: [
						[26, 194],
						[29, 194],
					],
				}
			: glyph,
	);
	expect(assemblePdfLines(source)).toMatchObject([{ text: "نهِر", recovery: "exact" }]);
});

it("attaches a mark just inside the preceding glyph to the following base", () => {
	const source = page(run("خلة", 20, 35));
	source.glyphs = positioned([
		["ة", 20, 6],
		["َّ", 25.6, 0],
		["ل", 26.1, 4],
		["خ", 30.1, 5],
	]);
	expect(assemblePdfLines(source)).toMatchObject([{ text: "خلَّة", recovery: "exact" }]);
});

it("attaches a mark drawn before the word separator to its RTL word", () => {
	const source = page(run("عاما طيبا", 20, 60));
	source.glyphs = positioned([
		["طيبا", 20, 20],
		["ً", 40, 0],
		[" ", 40, 4],
		["ا", 44, 5],
		["عام", 49, 15],
	]);
	expect(assemblePdfLines(source)).toMatchObject([{ text: "عاماً طيبا", recovery: "exact" }]);
});

it("reads an advancing control whitespace glyph as an ordinary word separator", () => {
	const source = page(run("سجل التدريب", 20, 40));
	source.glyphs = positioned([
		["التدريب", 20, 21],
		["\n", 41, 3],
		["سجل", 44, 12],
	]);
	expect(assemblePdfLines(source)[0]?.text).toBe("سجل التدريب");
});

it("keeps a separated section label and paragraph on the same baseline as separate lines", () => {
	const source = page(run("نص تجريبي", 30, 100), run("الملخص", 210, 30));
	source.glyphs = positioned([
		["نص تجريبي", 30, 100],
		["الملخص", 210, 30],
	]);
	expect(assemblePdfLines(source)).toMatchObject([{ text: "الملخص", role: "heading" }, { text: "نص تجريبي" }]);
});

it("reads two short Arabic columns from the right despite English metadata", () => {
	const columns = [
		["عنوان تجريبي", "السطر الأول", "السطر الثاني"],
		["قسم تجريبي", "الصف الأول", "الصف الثاني"],
	] as const;
	const source = page(
		...columns.flatMap((lines, column) =>
			lines.map((value, row) => run(value, column ? 310 : 45, 125, "rtl", 200 - row * 18)),
		),
	);
	expect(layoutPdfPage(source, buildPage(source, 2, true), "ltr").lines.map(({ text }) => text)).toEqual([
		...columns[1],
		...columns[0],
	]);
});

it("keeps a name above parallel section headings before either column", () => {
	const source = page(
		run("ريم الحربي", 110, 70, "rtl", 236),
		run("الملخص", 45, 125, "rtl", 200),
		run("سطر أول", 45, 125, "rtl", 182),
		run("سطر ثان", 45, 125, "rtl", 164),
		run("المهارات", 310, 125, "rtl", 200),
		run("صف أول", 310, 125, "rtl", 182),
		run("صف ثان", 310, 125, "rtl", 164),
	);
	expect(assemblePdfLines(source).map(({ text }) => text)).toEqual([
		"ريم الحربي",
		"المهارات",
		"صف أول",
		"صف ثان",
		"الملخص",
		"سطر أول",
		"سطر ثان",
	]);
});

it("reads a tagged Arabic sidebar after the main column with a local table", () => {
	const at = (str: string, x: number, y: number, width: number, markedContentId?: string) => {
		return { ...run(str, x, width, "rtl", y), ...(markedContentId ? { markedContentId } : {}) };
	};
	const source = page(
		at("رأس الصفحة", 140, 290, 290),
		at("معلومات عامة", 145, 273, 285),
		at("مقدمة", 138, 256, 285),
		at("المهارات", 40, 220, 90),
		at("الخبرة", 195, 220, 235),
		at("أداة التحليل", 42, 200, 90),
		at("المشروع الأول", 195, 199, 230),
		at("الاتصال", 41, 180, 90),
		at("المؤهل", 290, 180, 92, "a"),
		at("٢٠٢٠", 195, 180, 80, "b"),
		at("العمل الجماعي", 44, 160, 122),
		at("المشروع الثاني", 195, 154, 230),
	);
	source.structure = [
		{ role: "TD", contentIds: ["a"] },
		{ role: "TD", contentIds: ["b"] },
	];
	source.glyphs = positioned(source.items.map((item) => [item.str, item.transform[4], item.width])).map(
		(glyph, index) => {
			const item = source.items[index];
			if (!item) throw new Error("Missing fixture item");
			return {
				...glyph,
				baseline: [
					[glyph.box.x, item.transform[5]],
					[glyph.box.x + glyph.box.width, item.transform[5]],
				],
				source: { ...glyph.source, ...(item.markedContentId ? { markedContentId: item.markedContentId } : {}) },
			};
		},
	);
	const lines = assemblePdfLines(source);
	expect(lines.map(({ text, column }) => [text, column])).toEqual([
		["رأس الصفحة", undefined],
		["معلومات عامة", undefined],
		["مقدمة", undefined],
		["الخبرة", 1],
		["المشروع الأول", 1],
		["المؤهل  ٢٠٢٠", 1],
		["المشروع الثاني", 1],
		["المهارات", 0],
		["أداة التحليل", 0],
		["الاتصال", 0],
		["العمل الجماعي", 0],
	]);
});

it("validates the positioned order of an RTL line with bracketed fields and two date formats", () => {
	const source = page(run("مرحلة تجريبية", 20, 150));
	const visual = "17-08-2025 ىلإ ٠٣/٠٩/٢٠٢٤ نم (Q3 / 2025) [اتيب] رابتخالا";
	source.glyphs = positioned([...visual].map((text, index) => [text, 20 + index * 4, 4]));
	expect(assemblePdfLines(source)).toMatchObject([
		{ text: "الاختبار [بيتا] (Q3 / 2025) من ٠٣/٠٩/٢٠٢٤ إلى 17-08-2025", recovery: "exact" },
	]);
});
