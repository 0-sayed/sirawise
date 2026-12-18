import type { CareerSource } from "@reactive-resume/schema/career";
import type { MasterFactInput } from "@reactive-resume/schema/career-master";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { importReviewInputSchema } from "@reactive-resume/schema/resume/import-review";
import { copyMessage } from "../fixtures/copy";
import {
	importReviewActions,
	chooseImportReviewAction,
	openNewDocument,
	flagImportReviewPage,
	openPdfReview,
} from "../fixtures/import-review";
import { rpcRequestPaths } from "../fixtures/rpc-failure";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`the new CV dialog groups language and upload requirements (${locale})`, async ({ authPage: page }) => {
		const ar = locale === "ar-SA";
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/dashboard?locale=${locale}`);
		await openNewDocument(page, ar);
		const dialog = page.getByRole("dialog");
		await expect(dialog.getByRole("radiogroup").getByRole("radio")).toHaveCount(2);
		const choices = dialog.locator('[data-slot="action-choice"]');
		await expect(choices).toHaveCount(2);
		await expect(choices.first()).toBeEnabled();
		await expect(choices.last()).toContainText(/25.*30/);
		const heights = await choices.evaluateAll((elements) =>
			elements.map((element) => element.getBoundingClientRect().height),
		);
		expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
		await expect(dialog.getByRole("button", { name: ar ? "إلغاء" : "Cancel", exact: true })).toHaveCount(0);
		await page.keyboard.press("Escape");
		await expect(dialog).toBeHidden();
	});

	test(`phone review exposes the first field and keeps keyboard focus above Create (${locale})`, async ({
		authPage: page,
	}) => {
		const ar = locale === "ar-SA";
		await page.setViewportSize({ width: 390, height: 844 });
		await openPdfReview(
			page,
			locale,
			locale,
			`tooling/document-qualification/import-layout/app-${ar ? "arabic" : "english"}.pdf`,
		);
		const information = page.locator('[role="tabpanel"][id$="-information"]');
		const first = information.locator("input:visible").first();
		const last = information.locator("input:visible").last();
		const footer = page.locator('[data-slot="sticky-actions"]');
		await expect(first).toBeInViewport({ ratio: 1 });
		const clearsFooter = (field: typeof first) =>
			field.evaluate((element) => {
				const bar = document.querySelector('[data-slot="sticky-actions"]');
				return !!bar && element.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top;
			});
		await expect.poll(() => clearsFooter(first)).toBe(true);
		await last.evaluate((element) => element.focus({ preventScroll: true }));
		await expect(last).toBeFocused();
		await expect.poll(() => clearsFooter(last)).toBe(true);
		await expect(footer.getByRole("button").first()).toBeDisabled();
		await expect(footer.getByRole("button").first()).toHaveAttribute("aria-describedby", /.+/);
		await expect(page.getByRole("status", { name: ar ? "تقدم المراجعة" : "Review progress" })).toContainText(
			ar ? /متبق/u : /items? left/u,
		);
		await first.scrollIntoViewIfNeeded();
		const sectionTabs = page.getByRole("tablist", { name: ar ? "أقسام المراجعة" : "Review sections" });
		await sectionTabs.scrollIntoViewIfNeeded();
		const tabsBefore = await sectionTabs.boundingBox();
		expect(tabsBefore).not.toBeNull();
		for (const section of ["summary", "experience"]) {
			await sectionTabs.locator(`[id$="-section-${section}"]`).click();
			await expect.poll(() => sectionTabs.boundingBox()).toEqual(tabsBefore);
		}
		const actions = importReviewActions(page, ar);
		await actions.focus();
		await page.keyboard.press("Enter");
		await expect(page.getByRole("menuitem", { name: ar ? "غادر وتابع لاحقًا" : "Leave and resume later" })).toBeVisible();
		await expect(page.getByRole("menuitem", { name: ar ? "حذف المسودة" : "Discard draft" })).toBeVisible();
		await expect(
			page.getByRole("menuitem", { name: ar ? "فتح المساعدة في النص" : "Open text assistance" }),
		).toBeVisible();
		await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(
			ar
				? ["غادر وتابع لاحقًا", "فتح المساعدة في النص", "حذف المسودة"]
				: ["Leave and resume later", "Open text assistance", "Discard draft"],
		);
		await expect(page.getByRole("menu").getByRole("separator")).toHaveCount(1);
		await page.keyboard.press("Escape");
		await expect(actions).toBeFocused();
		await chooseImportReviewAction(page, ar ? "فتح المساعدة في النص" : "Open text assistance", ar);
		const assistance = page.getByRole("dialog", { name: /Get AI help|احصل على مساعدة/u });
		await expect(assistance).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(actions).toBeFocused();
		const sourceTab = page.getByRole("tab", { name: ar ? "ملف PDF الأصلي" : "Original PDF" });
		await expect(sourceTab).toBeVisible();
		const track = sourceTab.locator('xpath=ancestor::*[@role="tablist"]');
		expect(await track.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);
	});
}

const { buildCareerFactCandidates } = createRequire(resolve(process.cwd(), "apps/web/package.json"))(
	"@reactive-resume/import/career-facts",
) as { buildCareerFactCandidates(data: ResumeData, source: CareerSource): MasterFactInput[] };

for (const locale of ["en-US", "ar-SA"] as const) {
	test(`missing import review opens the file chooser in ${locale}`, async ({ authPage: page, baseURL }) => {
		if (!baseURL) throw new Error("Missing browser base URL");
		await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
		await page.setViewportSize({ width: 1366, height: 768 });
		await page.goto(`/dashboard/import/unavailable?locale=${locale}`);
		const recovery = page.locator('[data-slot="alert"]');
		await recovery.getByRole("link", { name: locale === "ar-SA" ? "اختر ملفًا آخر" : "Choose another file" }).click();
		const dialog = page.getByRole("dialog");
		await expect(dialog).toBeVisible();
		await expect(dialog.locator('input[type="file"]')).toHaveCount(1);
	});
}

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390])
		test(`collapsed PDF description keeps its paragraphs ${locale} ${width}`, async ({
			authPage: page,
			baseURL,
		}, testInfo) => {
			if (!baseURL) throw new Error("Missing browser base URL");
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
			await openPdfReview(page, locale, "en-US", "tooling/document-qualification/import-layout/app-english.pdf");
			await expect(page.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
			const tabs = page.getByRole("tablist", { name: ar ? "أقسام المراجعة" : "Review sections" });
			const experience = tabs.getByRole("tab", { name: ar ? "الخبرة" : "Experience", exact: true });
			if (width === 1440) {
				const instructions = page.getByText(
					ar
						? "راجع كل قسم بجانب ملف PDF الأصلي. تحتاج المعلومات المظللة إلى التحقق."
						: "Review each section beside the original PDF. Highlighted information needs checking.",
					{ exact: true },
				);
				await expect(instructions).toBeVisible();
				await expect(page.locator("canvas")).toBeVisible();
				await settleScreen(page);
				const before = await instructions.boundingBox();
				expect(before).not.toBeNull();
				await tabs.locator('[id$="-section-summary"]').click();
				await expect.poll(() => instructions.boundingBox()).toEqual(before);
				await experience.click();
				await expect.poll(() => instructions.boundingBox()).toEqual(before);
			} else {
				await experience.click();
			}
			const entry = page.getByRole("article", { name: "Software Engineer", exact: true });
			const description = entry.locator('[data-import-field="description"] dd');
			await expect(description.getByRole("paragraph")).toHaveText([
				"Developed release tools for independent audits and documented how each team reviewed production changes before publishing a new release to customers.",
				"Maintained the release notes.",
			]);
			if (width === 1440) await expect(page.locator("canvas")).toBeVisible();
			await page.evaluate(() => document.fonts.ready.then(() => undefined));
			await description.evaluate((element) => element.scrollIntoView({ block: "center" }));
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			await page.screenshot({ path: testInfo.outputPath(`collapsed-description-${locale}-${width}.png`) });
		});

test("collapsed mixed PDF description keeps edited bullets", async ({ authPage: page }) => {
	await openPdfReview(page, "en-US", "ar-SA", "tooling/document-qualification/native/mixed.pdf");
	await page
		.getByRole("tablist", { name: "Review sections" })
		.getByRole("tab", { name: "Experience", exact: true })
		.click();
	const entry = page.getByRole("article", { name: "Software Engineer", exact: true });
	const description = entry.locator('[data-import-field="description"] dd');
	await expect(entry.locator('[data-import-field="company"] dd')).toHaveText("شركة النور");
	await expect(description.getByRole("paragraph")).toHaveText("Built secure services");
	const edit = entry.getByRole("button", { name: "Edit", exact: true });
	await edit.click();
	const editor = entry.getByRole("textbox", { name: "Description", exact: true });
	await editor.focus();
	await entry.getByRole("button", { name: "Bulleted list" }).click();
	await expect(editor).toBeFocused();
	await editor
		.getByRole("listitem")
		.getByRole("paragraph")
		.evaluate((paragraph) => {
			const text = paragraph.firstChild;
			if (!text) throw new Error("Missing list text");
			window.getSelection()?.collapse(text, text.textContent?.length ?? 0);
		});
	await page.keyboard.press("Enter");
	await page.keyboard.insertText("حسنت الأداء بنسبة 22%.");
	await edit.click();
	await expect(description.getByRole("listitem")).toHaveText(["Built secure services", "حسنت الأداء بنسبة 22%."]);
	await expect(description.getByRole("list")).toHaveCSS("list-style-type", "disc");
});

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390])
		test(`flagged Arabic PDF shows source and focused correction controls ${locale} ${width}`, async ({
			authPage: page,
			baseURL,
		}, testInfo) => {
			if (!baseURL) throw new Error("Missing browser base URL");
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
			await openPdfReview(page, locale, "ar-SA", "tooling/document-qualification/native/arabic-description-review.pdf");
			await expect(page.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
			await page.evaluate(() => document.fonts.ready.then(() => undefined));
			const screenshot = async (state: string) => {
				expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
				await page.screenshot({ path: testInfo.outputPath(`arabic-pdf-${locale}-${width}-${state}.png`) });
			};
			const warning = page.locator('[data-slot="alert"]').filter({
				hasText: ar ? "قارن الحقول المميزة بملف PDF الأصلي." : "Compare the highlighted fields with the original PDF.",
			});
			await expect(warning).toBeVisible();
			await warning.evaluate((element) => element.scrollIntoView({ block: "center" }));
			await screenshot("warning");
			const position = warning.getByRole("listitem").filter({ hasText: ar ? "المسمى الوظيفي" : "Position" });
			const dates = warning.getByRole("listitem").filter({ hasText: ar ? "التواريخ" : "Dates" });
			await dates.getByRole("button", { name: ar ? "عرض ملف PDF الأصلي" : "View original PDF" }).click();
			const preview = page.getByRole("region", { name: ar ? "معاينة PDF" : "PDF preview", exact: true });
			await expect(preview).toBeFocused();
			const canvas = page.locator("canvas");
			await expect(canvas).toBeInViewport();
			await screenshot("source");
			await dates.getByRole("button", { name: ar ? "تعديل الحقل" : "Edit field" }).press("Enter");
			await expect(page.locator('[data-entry-field="dates"] :focus')).toHaveCount(1);
			await screenshot("dates");
			const editActions = page.getByRole("group", { name: ar ? "تعديل الحقل" : "Edit field" });
			await editActions.getByRole("button", { name: ar ? "إلغاء" : "Cancel", exact: true }).click();
			await position.getByRole("button", { name: ar ? "تعديل الحقل" : "Edit field" }).press("Enter");
			const field = page.locator('[data-entry-field="position"]');
			await expect(field).toBeFocused();
			await field.fill("محللة نظم");
			await screenshot("position");
			await editActions.getByRole("button", { name: ar ? "حفظ تعديلات الحقول" : "Save field changes" }).click();
			await expect(position).toHaveCount(0);
			await page.reload();
			await expect(position).toHaveCount(0);
			await expect(warning).toBeVisible();
			const description = warning.getByRole("listitem").filter({ hasText: ar ? "الوصف" : "Description" });
			const collapsedDescription = page.locator('[data-import-field="description"] dd').getByRole("paragraph");
			await expect(collapsedDescription).toContainText("حللت نتائج الفريق");
			await collapsedDescription.evaluate((element) => element.scrollIntoView({ block: "center" }));
			await screenshot("collapsed-description");
			await description.getByRole("button", { name: ar ? "تعديل الحقل" : "Edit field" }).press("Enter");
			await expect(page.locator('[data-entry-field="description"] [contenteditable="true"]')).toBeFocused();
			await screenshot("description");
		});

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390])
		test(`Arabic PDF explains a missing position and focuses the matching job ${locale} ${width}`, async ({
			authPage: page,
			baseURL,
		}, testInfo) => {
			if (!baseURL) throw new Error("Missing browser base URL");
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
			await openPdfReview(page, locale, "ar-SA", "tooling/document-qualification/native/arabic-review.pdf");
			await expect(page.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
			const warning = page.getByRole("listitem").filter({
				hasText: ar ? "المسمى الوظيفي: معلومة ناقصة" : "Position: Missing information",
			});
			await expect(warning).toBeVisible();
			await page.evaluate(() => document.fonts.ready.then(() => undefined));
			await warning.evaluate((element) => element.scrollIntoView({ block: "center" }));
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			await page.screenshot({ path: testInfo.outputPath(`arabic-pdf-${locale}-${width}-missing-position.png`) });
			await warning.getByRole("button", { name: ar ? "تعديل الحقل" : "Edit field" }).press("Enter");
			const entry = page.getByRole("article", { name: "مؤسسة المثال للخدمات", exact: true });
			const position = entry.locator('[data-entry-field="position"]');
			await expect(position).toBeFocused();
			await expect(position).toHaveValue("");
			await page.screenshot({
				path: testInfo.outputPath(`arabic-pdf-${locale}-${width}-missing-position-focused.png`),
			});
		});

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390])
		test(`PDF recovery distinguishes a scan from partial text ${locale} ${width}`, async ({
			authPage: page,
			baseURL,
		}, testInfo) => {
			if (!baseURL) throw new Error("Missing browser base URL");
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
			await page.goto("/dashboard");
			await openNewDocument(page, ar);
			const dialog = page.locator('[data-slot="dialog-content"]');
			const input = dialog.locator('input[type="file"]');
			for (const { name, message, state, title } of [
				{
					name: "scan-with-footer",
					message: ar ? "ملف PDF هذا ممسوح ضوئيًا" : "This PDF is a scan",
					state: "scan",
					title: "onboarding.import.pdfScanTitle",
				},
				{
					name: "arabic-with-scan",
					message: ar ? "تعذّرت قراءة بعض النصوص بدقة" : "Some text could not be read reliably",
					state: "warn",
					title: "onboarding.import.pdfUnreadableTitle",
				},
				{
					name: "blank-native",
					message: ar ? "لا يحتوي ملف PDF هذا على نص قابل للقراءة" : "This PDF has no readable text",
					state: "blank",
					title: "onboarding.import.noSelectableTextTitle",
				},
			]) {
				await input.setInputFiles(`tooling/document-qualification/native/${name}.pdf`);
				const notice = dialog.locator('[data-slot="alert"]').filter({ hasText: message });
				await expect(notice).toBeVisible();
				await expect(notice.locator('[data-slot="alert-title"]')).toHaveText(copyMessage(title, locale));
				await expect(
					notice.getByRole("button", { name: ar ? "اختر ملفًا" : "Choose a file", exact: true }),
				).toBeEnabled();
				await expect(
					notice.getByRole("button", { name: ar ? "الكتابة من الصفر" : "Write from scratch", exact: true }),
				).toBeEnabled();
				await expect(page).toHaveURL(/\/dashboard$/u);
				await page.evaluate(() => document.fonts.ready.then(() => undefined));
				await notice.scrollIntoViewIfNeeded();
				expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
				await page.screenshot({ path: testInfo.outputPath(`arabic-pdf-${locale}-${width}-${state}.png`) });
				if (state === "warn") {
					await notice.getByRole("button", { name: ar ? "عرض النص المستخرج" : "View extracted text" }).click();
					await expect(notice.locator("pre")).toContainText("ريم مثال السالم");
					await page.screenshot({ path: testInfo.outputPath(`arabic-pdf-${locale}-${width}-inspection.png`) });
				}
			}
			await input.setInputFiles({
				name: "broken.pdf",
				mimeType: "application/pdf",
				buffer: Buffer.from("%PDF-invalid"),
			});
			const failure = dialog.getByRole("alert");
			await expect(failure.locator('[data-slot="alert-title"]')).toHaveText(
				copyMessage("onboarding.import.pdfUnreadableTitle", locale),
			);
			await expect(
				failure.getByRole("button", { name: ar ? "اختر ملفًا" : "Choose a file", exact: true }),
			).toBeEnabled();
			await expect(
				failure.getByRole("button", { name: ar ? "الكتابة من الصفر" : "Write from scratch", exact: true }),
			).toBeEnabled();
		});

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390])
		test(`main CV limit keeps the review and offers real recovery ${locale} ${width}`, async ({
			authPage: page,
			baseURL,
		}, testInfo) => {
			if (!baseURL) throw new Error("Missing browser base URL");
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
			const created = await page.request.post("/api/openapi/resumes", {
				data: { name: "Existing synthetic CV", tags: [], locale: "en-US", empty: true, withSampleData: false },
			});
			expect(created.ok()).toBe(true);
			const id = await created.json();
			const read = async () => (await page.request.get(`/api/openapi/resumes/${id}`)).json();
			const before = await read();
			await openPdfReview(page, locale);
			const reviewUrl = page.url();
			await page
				.getByRole("button", { name: ar ? "تأكيد بقية المعلومات" : "Confirm all remaining", exact: true })
				.click();
			await page
				.getByRole("button", {
					name: ar ? "إنشاء السيرة وحفظ المعلومات المهنية" : "Create CV and save career information",
					exact: true,
				})
				.click();
			const limit = page.getByRole("alert").filter({ hasText: copyMessage("allowance.base.title", locale) });
			await expect(limit).toBeVisible();
			await expect(limit).toContainText(ar ? "سيرة ذاتية أساسية واحدة" : "1 main CV");
			await expect(
				page.getByRole("button", { name: ar ? "حفظ المعلومات المؤكدة فقط" : "Save confirmed facts only", exact: true }),
			).toBeEnabled();
			expect(await read()).toEqual(before);
			await limit.scrollIntoViewIfNeeded();
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			await page.screenshot({ path: testInfo.outputPath("base-cv-limit.png") });
			await page
				.getByRole("button", { name: ar ? "حفظ المعلومات المؤكدة فقط" : "Save confirmed facts only", exact: true })
				.click();
			await expect(
				page
					.getByRole("status")
					.filter({ hasText: ar ? "حُفظت المعلومات المؤكدة" : "Confirmed facts saved to Career information" }),
			).toBeVisible();
			expect(await read()).toEqual(before);
			const career = await (await page.request.get("/api/openapi/career/master")).json();
			expect(career.facts.length).toBeGreaterThan(0);
			expect(career.facts.every((fact: { confirmation: string }) => fact.confirmation === "confirmed")).toBe(true);
			await page.getByRole("button", { name: ar ? "فتح السيرة الحالية" : "Open existing CV", exact: true }).click();
			await expect(page).toHaveURL(new RegExp(`/builder/${id}`));
			await page.goto(reviewUrl);
			await expect(
				page.getByRole("heading", {
					name: ar ? "راجع المعلومات المستوردة" : "Review imported information",
					exact: true,
				}),
			).toBeVisible();
			await page
				.getByRole("button", {
					name: ar ? "إنشاء السيرة وحفظ المعلومات المهنية" : "Create CV and save career information",
					exact: true,
				})
				.click();
			const replace = limit.getByRole("button", {
				name: copyMessage("review.import.replaceExisting", locale),
				exact: true,
			});
			await replace.click();
			let approval = page.getByRole("alertdialog");
			await expect(approval).toContainText("Existing synthetic CV");
			await approval.getByRole("button", { name: ar ? "إلغاء" : "Cancel", exact: true }).click();
			await expect(approval).toBeHidden();
			expect(await read()).toEqual(before);
			await replace.click();
			approval = page.getByRole("alertdialog");
			await approval
				.getByRole("button", { name: copyMessage("review.import.replaceExisting", locale), exact: true })
				.click();
			await expect(page).toHaveURL(new RegExp(`/builder/${id}`));
			const after = await read();
			expect(after.id).toBe(id);
			expect(after.data.basics.name).not.toBe(before.data.basics.name);
			const cvs = await (await page.request.get("/api/openapi/resumes")).json();
			expect(cvs).toHaveLength(1);
			const history = await (await page.request.get(`/api/openapi/resumes/${id}/versions`)).json();
			expect(history).toEqual(
				expect.arrayContaining([
					expect.objectContaining({ kind: "created" }),
					expect.objectContaining({ kind: "named", name: "Existing synthetic CV" }),
					expect.objectContaining({ kind: "import" }),
				]),
			);
		});

test("manual creates an empty guided CV in the chosen document language", async ({ authPage: page }) => {
	await page.goto("/cv/start?locale=ar-SA");
	const master = await (await page.request.get("/api/openapi/career/master")).json();
	await page.getByRole("button", { name: /^أنشئ سيرة ذاتية جديدة/u }).click();
	await page.locator("#first-cv-title").fill("Synthetic operations analyst");
	await page.locator('footer button[form="guided-cv-form"]').click();
	await expect(page).toHaveURL(/\/guided\/contact/);
	const id = new URL(page.url()).pathname.split("/")[2];
	const cv = await (await page.request.get(`/api/openapi/resumes/${id}`)).json();
	expect(cv.data.metadata.page.locale).toBe("ar-SA");
	expect(cv.data.basics.name).toBe("");
	expect(cv.data.sections.experience.items).toEqual([]);
	expect(await (await page.request.get("/api/openapi/career/master")).json()).toEqual(master);
	await page.getByRole("link", { name: "المحرر الكامل", exact: true }).click();
	await expect(page.locator("#sidebar-basics")).toBeVisible();
});

test("section review survives refresh and leaving; discarding requires confirmation and creates no CV", async ({
	authPage: page,
}) => {
	await page.goto("/dashboard");
	const before = await (await page.request.get("/api/openapi/resumes")).json();
	const master = await (await page.request.get("/api/openapi/career/master")).json();
	await openPdfReview(page);
	const url = page.url();
	await page.getByLabel("Full name", { exact: true }).fill("Local unsaved review");
	await page.getByRole("button", { name: "Confirm section", exact: true }).click();
	await expect
		.poll(() =>
			page.evaluate(async () => {
				const db = await new Promise<IDBDatabase>((resolve, reject) => {
					const req = indexedDB.open("master-cv-import-review", 1);
					req.onsuccess = () => resolve(req.result);
					req.onerror = () => reject(req.error);
				});
				try {
					return await new Promise<boolean>((resolve, reject) => {
						const req = db.transaction("drafts").objectStore("drafts").getAll();
						req.onsuccess = () =>
							resolve(
								req.result.some(
									(row) => row.state.data.basics.name === "Local unsaved review" && row.state.reviewed.basics,
								),
							);
						req.onerror = () => reject(req.error);
					});
				} finally {
					db.close();
				}
			}),
		)
		.toBe(true);
	await page.reload();
	await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Local unsaved review");
	const progress = page.getByRole("status", { name: "Review progress" });
	await expect(progress).toHaveText(/^\d+ items? left$/u);
	const remaining = (await progress.innerText()).trim();
	const resume = page.getByRole("link", { name: copyMessage("review.import.resumeDraft"), exact: true });
	await chooseImportReviewAction(page, copyMessage("review.import.leaveDraft"));
	await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
	await expect(resume).toHaveAccessibleDescription("en.pdf");
	await page.goto("/cv/start");
	await resume.click();
	await expect(page).toHaveURL(url);
	await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Local unsaved review");
	await expect(progress).toHaveText(remaining);
	const confirmation = page.getByRole("alertdialog", { name: copyMessage("review.import.discardTitle") });
	await chooseImportReviewAction(page, copyMessage("review.import.discardDraft"));
	await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
	await expect(confirmation).toBeHidden();
	await expect(importReviewActions(page)).toBeFocused();
	await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Local unsaved review");
	await chooseImportReviewAction(page, copyMessage("review.import.discardDraft"));
	await confirmation.getByRole("button", { name: copyMessage("review.import.discardDraft"), exact: true }).click();
	await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
	await expect(resume).toHaveCount(0);
	expect(await (await page.request.get("/api/openapi/resumes")).json()).toEqual(before);
	expect(await (await page.request.get("/api/openapi/career/master")).json()).toEqual(master);
	await page.goto(url);
	await expect(
		page
			.locator('[data-slot="alert"]')
			.filter({ hasText: "This import review has expired or is unavailable on this device. Choose your file again." }),
	).toBeVisible();
});

test("mobile review switches between one section and its original PDF", async ({ authPage: page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await openPdfReview(page);
	const name = page.getByLabel("Full name", { exact: true });
	const actions = page.getByRole("main").locator('[data-slot="sticky-actions"]');
	await expect(name).toBeInViewport({ ratio: 1 });
	await expect(actions).toBeInViewport({ ratio: 1 });
	await page.getByRole("tab", { name: "Original PDF", exact: true }).click();
	await expect(page.getByRole("region", { name: "Original PDF", exact: true })).toBeVisible();
	await expect(page.locator("canvas")).toBeVisible();
	await expect(name).not.toBeVisible();
	await expect(actions).toBeInViewport({ ratio: 1 });
	await page.getByRole("tab", { name: "Extracted information", exact: true }).click();
	await expect(name).toBeVisible();
	await name.focus();
	await page.keyboard.press("Tab");
	await expect
		.poll(() =>
			actions.evaluate((footer) => {
				const field = document.activeElement;
				return (
					field instanceof HTMLElement &&
					field.closest('[data-slot="sticky-actions-content"]') !== null &&
					field.getBoundingClientRect().bottom <= footer.getBoundingClientRect().top
				);
			}),
		)
		.toBe(true);
	await expect(actions).toBeInViewport({ ratio: 1 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390])
		test(`reviewed PDF saves career information for a new account ${locale} ${width}`, async ({
			authPage: page,
			baseURL,
		}, testInfo) => {
			if (!baseURL) throw new Error("Missing browser base URL");
			test.setTimeout(90_000);
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
			const before = await (await page.request.get("/api/openapi/career/master")).json();
			expect(before.facts).toEqual([]);
			await openPdfReview(page, locale, locale);
			const name = page.getByLabel(ar ? "الاسم الكامل" : "Full name", { exact: true });
			const editedName = ar ? "نورة مثال" : "Taylor Example";
			await name.fill(editedName);
			const flowId = new URL(page.url()).pathname.split("/").at(-1);
			if (!flowId) throw new Error("Missing import review ID");
			await chooseImportReviewAction(page, copyMessage("review.import.leaveDraft", locale), ar);
			await expect(page).toHaveURL(/\/dashboard(?:\?|$)/u);
			await flagImportReviewPage(page, flowId, 1);
			await page.getByRole("link", { name: copyMessage("review.import.resumeDraft", locale), exact: true }).click();
			await expect(name).toHaveValue(editedName);
			const pageBlocker = page.getByText(copyMessage("review.import.pendingPages", locale), { exact: true });
			await expect(pageBlocker).toBeVisible();
			const originalLabel = copyMessage("review.import.copyazH8AS", locale);
			if (width === 390) await page.getByRole("tab", { name: originalLabel, exact: true }).click();
			const original = page.getByRole("region", { name: originalLabel, exact: true });
			await expect(original.locator("canvas")).toBeVisible();
			await original
				.getByRole("button", { name: copyMessage("review.import.confirmPage", locale), exact: true })
				.click();
			await expect(pageBlocker).toHaveCount(0);
			await expect(page.getByText(copyMessage("review.import.pendingSections", locale), { exact: true })).toBeVisible();
			const createOnly = page.getByRole("button", { name: ar ? "إنشاء السيرة فقط" : "Create CV only", exact: true });
			await expect(createOnly).toBeVisible();
			await expect(createOnly).toBeDisabled();
			await expect(createOnly).toHaveAttribute("data-variant", "secondary");
			const navigation = page.getByRole("tablist", { name: ar ? "أقسام المراجعة" : "Review sections" });
			const buttons = await navigation.getByRole("tab").all();
			for (const [index, button] of buttons.entries()) {
				await button.click();
				const entries = page.getByRole("button", { name: ar ? "تأكيد العنصر" : "Confirm entry", exact: true });
				const section = page.getByRole("button", { name: ar ? "تأكيد القسم" : "Confirm section", exact: true });
				const first = entries.first();
				const entryCount = await entries.count();
				await expect(entryCount ? first : section).toHaveAttribute("data-variant", "primary");
				if (entryCount) {
					await expect(section).toHaveAttribute("data-variant", "secondary");
					for (const entry of (await entries.all()).slice(1))
						await expect(entry).toHaveAttribute("data-variant", "secondary");
				}
				if (index % 2 && entryCount) {
					for (let pending = entryCount; pending > 0; pending--) {
						await expect(first).toHaveAttribute("data-variant", "primary");
						await first.click();
						await expect(entries).toHaveCount(pending - 1);
					}
				} else {
					await section.click();
				}
			}
			const create = page.getByRole("button", {
				name: ar ? "إنشاء السيرة وحفظ المعلومات المهنية" : "Create CV and save career information",
				exact: true,
			});
			await expect(create).toBeEnabled();
			await expect(create).toHaveAttribute("data-variant", "primary");
			await expect(
				page.getByRole("button", { name: ar ? "إنشاء السيرة فقط" : "Create CV only", exact: true }),
			).toBeEnabled();
			await create.scrollIntoViewIfNeeded();
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			await page.screenshot({ path: testInfo.outputPath("save-career-information.png") });
			const sending = page.waitForRequest(
				(request) => request.method() === "POST" && rpcRequestPaths(request).includes("/api/rpc/resume/confirmImport"),
			);
			await create.click();
			const request = await sending;
			const raw = request.postDataJSON();
			const item = Array.isArray(raw)
				? raw.find((entry: { url: string }) => new URL(entry.url).pathname === "/api/rpc/resume/confirmImport")
				: { body: raw };
			const body = typeof item.body === "string" ? JSON.parse(item.body) : item.body;
			const input = importReviewInputSchema.parse(body.json);
			expect(input.data.metadata.page.locale).toBe(locale);
			expect(input.data.basics.name).toBe(editedName);
			const expected = buildCareerFactCandidates(input.data, { kind: "manual", id: input.flowId, quote: "" });
			expect(expected.length).toBeGreaterThan(0);
			expect(
				input.acceptedFacts.map(({ fact }) => ({ ...fact, source: { kind: "manual", id: input.flowId, quote: "" } })),
			).toEqual(expected);
			await expect(page).toHaveURL(/\/builder\/[^/?]+/);
			const after = await (await page.request.get("/api/openapi/career/master")).json();
			expect(after.facts).toHaveLength(expected.length);
			for (const fact of expected)
				expect(after.facts).toContainEqual(
					expect.objectContaining({
						confirmation: "confirmed",
						structured: expect.objectContaining({
							section: fact.section,
							entityId: fact.entityId,
							field: fact.field,
							value: fact.value,
						}),
					}),
				);
			expect(after.contact).toEqual({
				name: input.data.basics.name,
				email: input.data.basics.email,
				phone: input.data.basics.phone,
				location: input.data.basics.location,
			});
			expect(after.contact.name).not.toBe("");
			const savedPath = new URL(page.url()).pathname;
			await page.goto(`${savedPath}/guided/review?locale=${locale}`);
			const download = page.waitForEvent("download");
			await page.getByRole("button", { name: ar ? "تنزيل PDF مجانًا" : "Download PDF free", exact: true }).click();
			const pdf = await download;
			expect(pdf.suggestedFilename()).toMatch(/\.pdf$/u);
			const pdfPath = await pdf.path();
			if (!pdfPath) throw new Error("Missing exported PDF");
			const text = execFileSync("pdftotext", ["-enc", "UTF-8", pdfPath, "-"], { encoding: "utf8" })
				.normalize("NFKC")
				.replace(/\p{Cf}/gu, "");
			for (const part of editedName.split(" ")) expect(text).toContain(part);
		});
