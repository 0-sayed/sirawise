import type { PdfDocumentLike } from "@reactive-resume/resume/ats-pdf";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, it } from "vite-plus/test";
import * as forme from "@formepdf/core";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { act } from "react";
import { harvestPdfDocument } from "@reactive-resume/resume/ats-pdf";
import { parseResumeData } from "@reactive-resume/schema/resume/data";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { templateSchema } from "@reactive-resume/schema/templates";
import { renderResume } from "./render";

const require = createRequire(import.meta.url);
const standardFontDataUrl = `${join(dirname(require.resolve("pdfjs-dist/package.json")), "standard_fonts")}/`;

const cases = [
	{
		locale: "ar-SA",
		font: "Noto Sans Arabic",
		name: "سليم المثال",
		short: "توثيق النماذج.",
		long: "كتبت دليلا لفريق المتحف يشرح طريقة فهرسة القطع الورقية وحفظ نسخ منها وتدريب المتطوعين على مراجعة السجلات الجديدة قبل نشرها وإضافة الملاحظات التي تساعد الفريق على متابعة عمله.",
	},
	{
		locale: "en-US",
		font: "Helvetica",
		name: "Avery Sample",
		short: "Documented the forms.",
		long: "Wrote a guide for the museum team on how to catalog paper documents, store copies, and train volunteers to review new records before publication. The guide also explains how to record changes and share updates with the rest of the museum team.",
	},
] as const;

const bodySizes = [6, defaultResumeData.metadata.typography.body.fontSize, 12, 24];
const greedyFallbackTemplates = new Map<number, ReadonlySet<string>>([
	[12, new Set(["ditgar", "gengar", "glalie"])],
	[
		24,
		new Set([
			"azurill",
			"bronzor",
			"chikorita",
			"ditgar",
			"ditto",
			"gengar",
			"glalie",
			"kakuna",
			"leafish",
			"meowth",
			"onyx",
			"persian",
			"pikachu",
			"rhyhorn",
			"scizor",
			"smeargle",
		]),
	],
]);
const templateCases = templateSchema.options.flatMap((template) =>
	bodySizes.flatMap((fontSize) => cases.map((fixture) => ({ ...fixture, template, fontSize }))),
);

type ListSpacingCase = (typeof templateCases)[number];
const hitsGreedyFallback = ({ locale, template, fontSize }: ListSpacingCase) =>
	locale === "ar-SA" && greedyFallbackTemplates.get(fontSize)?.has(template) === true;

async function checkListSpacing(fixture: ListSpacingCase) {
	const rtl = fixture.locale === "ar-SA";
	const data = structuredClone(defaultResumeData);
	data.picture.hidden = true;
	data.basics.name = fixture.name;
	data.metadata.template = fixture.template;
	data.metadata.page.locale = fixture.locale;
	data.metadata.typography.body.fontFamily = fixture.font;
	data.metadata.typography.body.fontSize = fixture.fontSize;
	data.metadata.typography.heading.fontFamily = fixture.font;
	data.metadata.layout.pages = [{ fullWidth: true, main: ["summary"], sidebar: [] }];
	const wrapped = fixture.fontSize === 6 ? `${fixture.long} ${fixture.long}` : fixture.long;
	data.summary.content = `<ul><li><p>${fixture.short}</p></li><li><p>${wrapped}</p></li></ul>`;

	const result = await act(() => renderResume(forme, { data: parseResumeData(data) }));
	const output = process.env.LIST_SPACING_SAMPLE_DIRECTORY;
	if (output) {
		await writeFile(join(output, `${fixture.template}-${fixture.locale}-${fixture.fontSize}.pdf`), result.pdf);
	}

	const task = getDocument({ data: new Uint8Array(result.pdf), fontExtraProperties: true, standardFontDataUrl });
	try {
		const document = (await task.promise) as unknown as PdfDocumentLike;
		const raw = await harvestPdfDocument(document, {
			file: { name: "list.pdf", sizeBytes: result.pdf.byteLength, magicBytesOk: true },
		});
		const glyphs = raw.pages[0]?.glyphs?.filter((glyph) => glyph.text.trim());
		assert(glyphs);
		type Glyph = (typeof glyphs)[number];
		const baseline = (glyph: Glyph) => glyph.baseline[0][1];
		const markers = glyphs.filter((glyph) => glyph.text === "•").sort((a, b) => baseline(b) - baseline(a));
		const [shortMarker, wrappedMarker] = markers;
		expect(markers).toHaveLength(2);
		assert(shortMarker && wrappedMarker);

		const lines = Map.groupBy(
			glyphs.filter(
				(glyph) =>
					glyph.text !== "•" && glyph.fontSize === shortMarker.fontSize && baseline(glyph) <= baseline(shortMarker),
			),
			baseline,
		);
		const textStart = (line: Glyph[]) =>
			rtl
				? Math.max(...line.map((glyph) => glyph.box.x + glyph.box.width))
				: Math.min(...line.map((glyph) => glyph.box.x));
		const gap = (marker: Glyph) => {
			const firstLine = lines.get(baseline(marker));
			assert(firstLine?.length);
			const start = textStart(firstLine);
			return rtl ? marker.box.x - start : start - (marker.box.x + marker.box.width);
		};
		expect([...lines.keys()].filter((y) => y > baseline(wrappedMarker))).toEqual([baseline(shortMarker)]);
		const continuations = [...lines].filter(([y]) => y < baseline(wrappedMarker));
		expect(continuations.length).toBeGreaterThan(0);
		const firstWrappedLine = lines.get(baseline(wrappedMarker));
		assert(firstWrappedLine);
		// The original single-line gutter was one third of the configured body size.
		const minimumGap = data.metadata.typography.body.fontSize / 3;
		const coordinateTolerance = 0.01;
		const shortGap = gap(shortMarker);
		const wrappedGap = gap(wrappedMarker);
		expect(shortGap).toBeGreaterThanOrEqual(minimumGap - coordinateTolerance);
		expect(wrappedGap).toBeGreaterThanOrEqual(minimumGap - coordinateTolerance);
		expect(Math.abs(wrappedGap - shortGap)).toBeLessThanOrEqual(coordinateTolerance);
		for (const [, line] of continuations) expect(textStart(line)).toBeCloseTo(textStart(firstWrappedLine), 1);
	} finally {
		await task.destroy();
	}
}

const title = "keeps the marker gap for $locale bullets in $template at $fontSize pt";
it.each(templateCases.filter((fixture) => !hitsGreedyFallback(fixture)))(title, checkListSpacing);
// Forme's greedy fallback shapes the trailing wrap space and shrinks the RTL marker gap.
it.fails.each(templateCases.filter(hitsGreedyFallback))(title, checkListSpacing);
