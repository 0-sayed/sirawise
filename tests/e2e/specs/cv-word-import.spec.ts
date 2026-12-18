import type { Locator, Page } from "@playwright/test";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import {
	chooseImportReviewAction,
	confirmPdfSections,
	openNewDocument,
	openPdfReview,
} from "../fixtures/import-review";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";
import { variantClient } from "../fixtures/variants";

const fixtures = "packages/import/src/fixtures/docx";
const evidence = process.env.E2E_PUBLIC_EVIDENCE_DIR;
const docx = (name: string) => join(fixtures, `${name}.docx`);
const isolateLtr = (text: string) => `\u2066${text}\u2069`;

async function openUpload(page: Page, locale: "ar-SA" | "en-US") {
	await page.goto(`/dashboard?locale=${locale}`);
	await openNewDocument(page, locale === "ar-SA");
	return page.locator('[data-slot="dialog-content"], [data-slot="sheet-content"]');
}

async function shot(page: Page, name: string) {
	if (!evidence) return;
	await mkdir(evidence, { recursive: true });
	await settleScreen(page);
	await page.screenshot({ path: join(evidence, `${name}.png`) });
}

async function flagContactFields(page: Page) {
	const flowId = new URL(page.url()).pathname.split("/").at(-1);
	// Reopen a retained draft with both fields marked uncertain, independently of current parser confidence.
	await page.evaluate(
		(id) =>
			new Promise<void>((resolve, reject) => {
				const request = indexedDB.open("master-cv-import-review", 1);
				request.onerror = () => reject(request.error);
				request.onsuccess = () => {
					const db = request.result;
					const transaction = db.transaction("drafts", "readwrite");
					transaction.oncomplete = () => {
						db.close();
						resolve();
					};
					transaction.onabort = () => reject(transaction.error);
					const drafts = transaction.objectStore("drafts").openCursor();
					drafts.onsuccess = () => {
						const draft = drafts.result;
						if (!draft) return reject(new Error("Import draft not found"));
						if (draft.value.flowId !== id) return draft.continue();
						const value = draft.value;
						for (const field of ["headline", "phone"]) {
							value.issues.push({ field, source: value.initial.basics[field], section: "basics" });
						}
						draft.update(value);
					};
				};
			}),
		flowId,
	);
	await page.reload();
}

async function fieldBounds(field: Locator) {
	return field.evaluate((container) => {
		const label = container.querySelector("label")?.getBoundingClientRect();
		const input = container.querySelector("input")?.getBoundingClientRect();
		const note = container.querySelector('[data-slot="form-description"]')?.getBoundingClientRect();
		if (!label || !input) throw new Error("Expected a labeled input");
		return { labelTop: label.top, inputTop: input.top, inputBottom: input.bottom, noteTop: note?.top };
	});
}

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390]) {
		test(`aligns contact fields with confirmation notes in ${locale} at ${width}px`, async ({
			authPage: page,
			baseURL,
		}) => {
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			await page.request.post("/api/auth/update-user", {
				headers: { origin: baseURL ?? "http://localhost:3030" },
				data: { uiLocale: locale },
			});
			await openPdfReview(page, locale, undefined, docx(`contact-table-${ar ? "arabic" : "english"}`));
			const field = (name: string) => page.locator(`[data-import-field="${name}"]`);
			await flagContactFields(page);
			await expect(page.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
			const note = ar ? "يرجى تأكيد هذه المعلومة" : "Please confirm this information";
			const [headline, phone, name, email] = await Promise.all(
				["headline", "phone", "name", "email"].map((key) => fieldBounds(field(key))),
			);
			for (const key of ["headline", "phone"]) await expect(field(key).getByText(note)).toBeVisible();
			for (const flagged of [headline, phone]) {
				expect(flagged.noteTop).toBeGreaterThanOrEqual(flagged.inputBottom);
				expect(flagged.inputBottom).toBeLessThan(name.labelTop);
			}
			if (width === 1440) {
				expect(headline.labelTop).toBeCloseTo(phone.labelTop);
				expect(headline.inputTop).toBeCloseTo(phone.inputTop);
				expect(name.labelTop).toBeCloseTo(email.labelTop);
				expect(name.inputTop).toBeCloseTo(email.inputTop);
			} else {
				expect(headline.inputBottom).toBeLessThan(phone.labelTop);
				expect(name.inputBottom).toBeLessThan(email.labelTop);
			}
			await expect(field("headline").getByRole("textbox")).toHaveValue(
				ar ? "مديرة برامج رقمية — PMP®" : "Senior Research Scientist & Data Engineering Lead",
			);
			await field("headline").evaluate((element) => element.scrollIntoView({ block: "center" }));
			await shot(page, `${locale}-${width}-contact-confirmation`);

			const original = page
				.getByRole("listitem")
				.filter({ hasText: ar ? "مديرة برامج رقمية" : "Senior Research Scientist" })
				.getByRole("button", { name: ar ? `عرض مستند ${isolateLtr("Word")} الأصلي` : "View original Word document" });
			await original.press("Enter");
			const source = page.getByRole("region", { name: ar ? "النص المستخرج" : "Extracted text", exact: true });
			const line = source.getByRole("paragraph").filter({ has: page.locator("mark") });
			await expect(line).toContainText(
				ar ? "مديرة برامج رقمية — PMP®" : "Senior Research Scientist & Data Engineering Lead",
			);
			await expect(line).toBeFocused();
			await expect(line).toBeInViewport({ ratio: 1 });
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			await shot(page, `${locale}-${width}-view-word-source`);
		});
	}

async function expectArabicLegacyFileOrder(message: Locator) {
	const { dot, letters, first, as, period } = await message.evaluate(async (paragraph) => {
		await document.fonts.ready;
		const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
		const nodes: Node[] = [];
		for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node);
		const range = document.createRange();
		function box(token: string, offset = 0, length = token.length) {
			const node = nodes.find((node) => node.textContent?.includes(token));
			if (!node?.textContent) throw new Error(`Missing text: ${token}`);
			const start = node.textContent.indexOf(token) + offset;
			range.setStart(node, start);
			range.setEnd(node, start + length);
			const [rect, extra] = range.getClientRects();
			if (!rect?.width || extra) throw new Error(`Expected one visible text box: ${token}`);
			return { left: rect.left, right: rect.right, top: rect.top };
		}
		return {
			dot: box(".docx", 0, 1),
			letters: box("docx"),
			first: box("أولاً"),
			as: box("باسم"),
			period: box("أولاً.", "أولاً".length, 1),
		};
	});
	expect(dot.top, "the extension dot and letters share a line").toBe(letters.top);
	expect(dot.left, "the extension dot precedes docx visually").toBeLessThan(letters.left);
	expect(letters.top, "the extension and أولاً share a line").toBe(first.top);
	expect(dot.left, "the extension is to the right of أولاً").toBeGreaterThan(first.right);
	expect(as.top, "باسم stays on the same line as the extension").toBe(letters.top);
	expect(letters.right, "the extension is to the left of باسم").toBeLessThan(as.left);
	expect(period.left, "the sentence ends to the left of أولاً").toBeLessThan(first.left);
}

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390]) {
		test(`reviews Word and recovers from invalid files in ${locale} at ${width}px`, async ({
			authPage: page,
			baseURL,
		}) => {
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			await page.request.post("/api/auth/update-user", {
				headers: { origin: baseURL ?? "http://localhost:3030" },
				data: { uiLocale: locale },
			});
			const forbidden: string[] = [];
			page.on("request", (request) => {
				const url = new URL(request.url());
				if (
					url.hostname.endsWith(".example.test") ||
					/\/(?:parseDocx|parsePdf|review\/importSource)(?:\/|$)/u.test(url.pathname)
				) {
					forbidden.push(url.pathname);
				}
			});
			const dialog = await openUpload(page, locale);
			const picker = dialog.locator('input[type="file"]');
			await expect(picker).toHaveAttribute("accept", /(?:^|,)\.docx(?:,|$)/u);
			await expect(dialog.getByRole("listitem").first()).toHaveText(
				ar ? `${isolateLtr("PDF")} أو ${isolateLtr("Word")}` : "PDF or Word",
			);
			await shot(page, `${locale}-${width}-dropzone`);
			const next = dialog.getByRole("button", { name: ar ? "متابعة إلى المراجعة" : "Continue to review", exact: true });
			const cases = [
				[
					"legacy.doc",
					"File type not supported",
					"نوع الملف غير مدعوم",
					"save it as .docx",
					`واحفظه باسم\u00a0${isolateLtr(".docx")}\u00a0أولاً.`,
				],
				[
					"macros.docm",
					"Files with macros are not supported",
					"الملفات التي تحتوي على وحدات ماكرو غير مدعومة",
					"without macros",
					`ملف ${isolateLtr(".docx")} غير محمي`,
				],
				[
					"broken.docx",
					"We couldn't read this file",
					"تعذر قراءة الملف",
					"could not be read",
					`تعذرت قراءة ملف ${isolateLtr("Word")}.`,
				],
				[
					"image-only.docx",
					"No selectable text found",
					"لا يوجد نص قابل للتحديد",
					"with selectable text",
					"بنص قابل للتحديد",
				],
			] as const;
			for (const [name, title, arabicTitle, explanation, arabicExplanation] of cases) {
				if (name === "image-only.docx") {
					await picker.setInputFiles(docx("image-only"));
				} else {
					await picker.setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from("broken") });
				}
				const alert = dialog.getByRole("alert");
				await expect(alert.locator('[data-slot="alert-title"]')).toHaveText(ar ? arabicTitle : title);
				await expect(alert).toContainText(ar ? arabicExplanation : explanation);
				if (name === "legacy.doc") {
					const message = alert.locator('[data-slot="alert-description"] p');
					if (ar) await expectArabicLegacyFileOrder(message);
					else
						await expect(message).toHaveText(
							"Legacy Word files aren't supported. Open the file in Word and save it as .docx first.",
						);
				}
				await expect(alert.getByRole("button", { name: ar ? "اختر ملفًا" : "Choose a file" })).toBeVisible();
				await expect(alert.getByRole("button", { name: ar ? "الكتابة من الصفر" : "Write from scratch" })).toBeVisible();
				await expect(next).toHaveCount(0);
				await shot(page, `${locale}-${width}-${name === "image-only.docx" ? "image-only" : name}`);
			}

			const sample = ar ? "arabic" : "english";
			await picker.setInputFiles(docx(sample));
			await expect(next).toBeEnabled();
			await expect(dialog.getByText(`${sample}.docx`, { exact: true })).toBeVisible();
			await expect(dialog.getByRole("status")).toContainText(ar ? "تم تحديدها تلقائيًا" : "detected automatically");
			await shot(page, `${locale}-${width}-upload`);
			await dialog.getByRole("button", { name: ar ? "تغيير" : "Change", exact: true }).click();
			await expect(dialog.getByRole("radio", { name: ar ? "العربية" : "English", exact: true })).toBeFocused();
			await shot(page, `${locale}-${width}-language`);
			await next.click();
			await expect(page).toHaveURL(/\/dashboard\/import\//u);
			await expect(page.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
			const source = ar ? `مستند ${isolateLtr("Word")} الأصلي` : "Original Word document";
			const sourceTab = page.getByRole("tab", { name: ar ? `نص ${isolateLtr("Word")}` : "Word text", exact: true });
			if (width < 1024) {
				await sourceTab.click();
				const tabs = page.getByRole("tablist").filter({ has: sourceTab });
				const clippedLabels = await tabs.evaluate((list) => {
					const bounds = list.getBoundingClientRect();
					return Array.from(list.querySelectorAll('[role="tab"]'))
						.filter((tab) => {
							const label = document.createRange();
							label.selectNodeContents(tab);
							const rect = label.getBoundingClientRect();
							return rect.left < bounds.left - 1 || rect.right > bounds.right + 1;
						})
						.map((tab) => tab.textContent);
				});
				expect(clippedLabels).toEqual([]);
				const tabBox = await tabs.boundingBox();
				const headingBox = await page.getByRole("heading", { name: source, exact: true }).boundingBox();
				expect(headingBox?.y ?? 0).toBeGreaterThan((tabBox?.y ?? 0) + (tabBox?.height ?? 0));
			}
			await expect(page.getByRole("heading", { name: source, exact: true })).toBeVisible();
			await expect(page.getByText(ar ? "نُورَة مِثال" : "Built <services>.", { exact: true })).toBeVisible();
			await expect(page.getByRole("button", { name: "Next page", exact: true })).toHaveCount(0);
			await shot(page, `${locale}-${width}-review`);
			await page.reload();
			if (width < 1024) await sourceTab.click();
			await expect(page.getByRole("heading", { name: source, exact: true })).toBeVisible();
			expect(forbidden).toEqual([]);
		});
	}

test("saves the mixed Word table only after review and preserves its job and date pairs", async ({
	authPage: page,
}) => {
	const savedIds: string[] = [];
	await page.route("**/api/rpc/resume/confirmImport", async (route) => {
		const saved = await route.fetch();
		await expect(saved).toBeOK();
		const { json } = await saved.json();
		savedIds.push(json.resumeId);
		if (savedIds.length === 1) {
			await route.fulfill({
				status: 503,
				json: { json: { defined: false, code: "SERVICE_UNAVAILABLE", status: 503, message: "Lost save response" } },
			});
			return;
		}
		await route.fulfill({ response: saved });
	});
	await openPdfReview(page, "en-US", undefined, docx("mixed-layout"));
	await expect(page.getByText("Published a guide", { exact: true })).toBeVisible();
	await confirmPdfSections(page);
	expect(savedIds).toEqual([]);
	await page.getByRole("button", { name: "Create CV only", exact: true }).click();
	await page.getByRole("button", { name: "Try again", exact: true }).click();
	await expect(page).toHaveURL(/\/builder\/[^/?]+/u);
	const id = new URL(page.url()).pathname.split("/").at(-1);
	expect(savedIds).toEqual([id, id]);
	const response = await page.request.get(`/api/openapi/resumes/${id}`);
	await expect(response).toBeOK();
	const { data } = await response.json();
	expect(data.sections.experience.items).toEqual([
		expect.objectContaining({
			company: "Example Systems",
			position: "Software Engineer",
			dates: expect.objectContaining({ start: "2021", end: "2024" }),
		}),
		expect.objectContaining({
			company: "Fictional Labs",
			position: "Release Engineer",
			dates: expect.objectContaining({ start: "2018", end: "2021" }),
		}),
	]);
	expect(data.summary.content).toContain("<li>Published a guide</li>");
});

test("keeps partial Word text reviewable and does not load an external relationship", async ({ authPage: page }) => {
	const outside: string[] = [];
	await page.route("https://images.example.test/**", (route) => {
		outside.push(route.request().url());
		return route.abort();
	});
	await openPdfReview(page, "en-US", undefined, docx("text-with-image"));
	await expect(page.getByText(/Only part of this file could be read/u)).toBeVisible();
	await expect(page.getByRole("button", { name: "Confirm all remaining" })).toBeDisabled();
	await chooseImportReviewAction(page, "Leave and resume later");
	await expect(page).toHaveURL(/\/dashboard(?:[/?]|$)/u);
	await expect(page.getByRole("link", { name: "Resume import", exact: true })).toHaveAccessibleDescription(
		"text-with-image.docx",
	);
	expect(outside).toEqual([]);
});

test("reveals the flagged Word job when the headline and another job share its title", async ({ authPage: page }) => {
	await openPdfReview(page, "en-US", undefined, docx("repeated-job-title"));
	const issue = page.getByRole("listitem").filter({ hasText: "Position: Senior Data Scientist" }).last();
	await issue.getByRole("button", { name: "View original Word document" }).press("Enter");
	const source = page.getByRole("region", { name: "Extracted text", exact: true });
	const highlighted = source.locator("mark");
	await expect(highlighted).toHaveText("Example Labs | Senior Data Scientist");
	await expect(highlighted.locator("..")).toBeFocused();
	await shot(page, "repeated-job-title-source");
});

function wordFacts(data: ResumeData) {
	const { awards, education, experience, languages, skills, certifications, publications, volunteer } = data.sections;
	return {
		basics: data.basics,
		jobs: experience.items.map(({ company, position, location, period, description }) => ({
			company,
			position,
			location,
			period,
			description,
		})),
		education: education.items.map(({ degree, school, period }) => ({ degree, school, period })),
		skills: skills.items.map(({ name, keywords }) => ({ name, keywords })),
		certificates: certifications.items.map(({ title, issuer, date }) => ({ title, issuer, date })),
		publications: publications.items.map(({ title, publisher, date }) => ({ title, publisher, date })),
		languages: languages.items.map(({ language, fluency }) => ({ language, fluency })),
		awards: awards.items.map(({ title }) => title),
		volunteer: volunteer.items.map(({ organization }) => organization),
		custom: data.customSections.map(({ title, items }) => ({
			title,
			items: items.map((item) => ("content" in item ? item.content : "")),
		})),
	};
}

for (const locale of ["en-US", "ar-SA"] as const) {
	test(`keeps structured ${locale} Word jobs and facts after export and reimport`, async ({ authPage: page }, info) => {
		test.skip(process.env.FLAG_ENABLE_DOCX_EXPORT !== "true", "Requires the server DOCX export flag");
		const ar = locale === "ar-SA";
		const language = ar ? "arabic" : "english";
		const jobs = ar
			? [["مديرة برامج", "شركة المثال", "الرياض"]]
			: [
					["Research Lead", "Example Labs", "Austin, TX"],
					["Research Intern", "Fictional Studio", "Boston, MA"],
				];
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.request.post("/api/auth/update-user", {
			headers: { origin: new URL(page.url()).origin },
			data: { uiLocale: locale },
		});
		const assertJobs = async () => {
			const nav = page.getByRole("tablist", { name: ar ? "أقسام المراجعة" : "Review sections" });
			await nav.getByRole("tab", { name: ar ? /^الخبرة/ : /^Experience/u }).click();
			const entries = page.locator("[data-import-entry]");
			await expect(entries).toHaveCount(jobs.length);
			for (const [index, fields] of jobs.entries()) {
				for (const [fieldIndex, field] of ["position", "company", "location"].entries()) {
					await expect(entries.nth(index).locator(`[data-import-field="${field}"] dd`)).toHaveText(
						fields[fieldIndex] ?? "",
					);
				}
			}
		};
		const save = async () => {
			const nav = page.getByRole("tablist", { name: ar ? "أقسام المراجعة" : "Review sections" });
			for (const section of await nav.getByRole("tab").all()) {
				await section.click();
				await page.getByRole("button", { name: ar ? "تأكيد القسم" : "Confirm section", exact: true }).click();
			}
			await page.getByRole("button", { name: ar ? "إنشاء السيرة فقط" : "Create CV only", exact: true }).click();
			await expect(page).toHaveURL(/\/builder\/[^/?]+/u);
			const id = new URL(page.url()).pathname.split("/").at(-1);
			if (!id) throw new Error("Expected a saved CV");
			return { id, facts: wordFacts((await variantClient(page).resume.getById({ id })).data) };
		};
		await openPdfReview(page, locale, undefined, docx(`structured-sections-${language}`));
		await assertJobs();
		await shot(page, `${language}-structured-review-desktop`);
		await page.setViewportSize({ width: 390, height: 900 });
		await assertJobs();
		await shot(page, `${language}-structured-review-mobile`);
		await page.setViewportSize({ width: 1440, height: 900 });
		const original = await save();
		expect(original.facts.languages).toEqual(
			ar
				? [
						{ language: "العربية", fluency: "اللغة الأم" },
						{ language: "الإنجليزية", fluency: "متقدم (IELTS 7.5)" },
					]
				: [
						{ language: "English", fluency: "native" },
						{ language: "French", fluency: "advanced (DELF B2)" },
					],
		);
		if (ar) {
			expect(original.facts.awards).toEqual(["جائزة البحث", "جائزة الإرشاد"]);
			expect(original.facts.volunteer).toEqual(["نادي المثال", "منتدى المثال"]);
			expect(original.facts.custom).toEqual([
				{
					title: "العمل التطوعي والجوائز",
					items: ["<p>نشاط مشترك</p>", "<p>مساهمة أخرى</p>"],
				},
			]);
		}
		await page.reload();
		await page
			.getByRole("button", { name: ar ? "المزيد من صيغ التحميل" : "More download formats", exact: true })
			.click();
		const download = page.waitForEvent("download");
		await page.getByRole("button", { name: ar ? "تنزيل ملف Word" : "Download Word", exact: true }).click();
		const exported = info.outputPath(`${language}-structured-export.docx`);
		const file = await download;
		await file.saveAs(exported);
		if (evidence) await file.saveAs(join(evidence, `${language}-structured-export.docx`));
		const api = variantClient(page);
		await api.resume.delete({ id: original.id });
		await api.documents.purge({ type: "resume", id: original.id });
		await openPdfReview(page, locale, undefined, exported);
		await assertJobs();
		await shot(page, `${language}-structured-review-roundtrip`);
		expect((await save()).facts).toEqual(original.facts);
	});
}
