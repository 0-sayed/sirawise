import type { RawExtraction, RawPage } from "./types";
import { describe, expect, it } from "vite-plus/test";
import { importLineDefects } from "./analyze/text-quality";
import { assessPdfImport } from "./coverage";
import { buildExtractedDocument } from "./extract";

it.each(["Experiencedwithandmanagement", "والتِيالعمـلوالمهاراتوالمعلومات"])(
	"detects an unbroken text run in %s",
	(word) => {
		expect(importLineDefects(word).runOn).toBe(true);
	},
);

function page(text: string, imageAreaRatio = 0): RawPage {
	return {
		pageNumber: 1,
		width: 595,
		height: 842,
		rotation: 0,
		items: text
			? [{ str: text, transform: [12, 0, 0, 12, 35, 55], width: 200, height: 12, fontRef: "", hasEol: true }]
			: [],
		operators: {
			imageAreaRatio,
			imageCount: Number(imageAreaRatio > 0),
			pathOpCount: 0,
			invisibleTextItems: 0,
			whiteFillTextItems: 0,
		},
	};
}

function assess(...pages: RawPage[]) {
	const raw: RawExtraction = {
		version: 1,
		file: { name: "example.pdf", sizeBytes: 32, magicBytesOk: true },
		pageCount: pages.length,
		truncated: false,
		fonts: [],
		links: [],
		operatorsAvailable: true,
		pages: pages.map((entry, index) => ({ ...entry, pageNumber: index + 1 })),
		metadata: {
			producer: null,
			creator: null,
			title: null,
			author: null,
			language: null,
			pdfVersion: null,
			isEncrypted: false,
			isXfa: false,
			isCollection: false,
			isTagged: false,
			hasAcroForm: false,
		},
	};
	return assessPdfImport(raw, buildExtractedDocument(raw));
}

describe("PDF import text quality", () => {
	it.each(["ريم الغامضي", "Aoife Xanthopoulou"])("accepts a short rare name, %s", (name) => {
		expect(assess(page(name), page(""))).toMatchObject({ tier: "accept", pages: [{ score: 100 }, { score: 100 }] });
	});
	it("flags a localized mapping defect with its line", () => {
		expect(assess(page("راجعت أنظمة رسمية مع فريق المديرية. رقم الموظف 41 �"))).toMatchObject({
			tier: "flag",
			pages: [{ score: 84, reasons: [{ code: "unmapped", lineId: expect.any(String) }] }],
		});
	});
	it("warns when a word contains an unmapped control character", () => {
		expect(assess(page("صممت مشرو\u0007ا لفريق التدريب"))).toMatchObject({
			tier: "warn",
			reasons: [{ code: "unmapped" }],
		});
	});
	it("uses the worst material page and does not hide severe corruption", () => {
		expect(assess(page("ريم السالم"), page("�\uE000�\uE000"), page("Ada Lovelace"))).toMatchObject({
			tier: "warn",
			pages: [{ score: 100 }, { score: 34 }, { score: 100 }],
		});
		expect(assess(page("�\uE000"))).toMatchObject({ tier: "reject" });
	});
	it("uses scan copy for an image with a footer and warns on mixed pages", () => {
		expect(assess(page("Page 1", 0.95))).toMatchObject({
			tier: "reject",
			pages: [{ reasons: [{ code: "scan" }] }],
		});
		expect(assess(page("Page 1", 0.95), page("مهندسة البرمجيات"))).toMatchObject({ tier: "warn" });
		expect(assess(page("Designed and delivered reliable systems for our customers", 0.88))).toMatchObject({
			tier: "accept",
		});
		expect(assess(page(""))).toMatchObject({ tier: "reject", pages: [{ reasons: [] }] });
	});
	it("flags readable fallback text with the timeout reason", () => {
		expect(assess({ ...page("ريم السالم"), glyphFallback: "operator-timeout" })).toMatchObject({
			tier: "flag",
			pages: [{ reasons: [{ code: "operator-timeout" }] }],
		});
	});
});
