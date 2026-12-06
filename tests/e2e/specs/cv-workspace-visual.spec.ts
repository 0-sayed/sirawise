import { openReview } from "../fixtures/reviewable-ai";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";
for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390, 320]) {
		test(`CV workspace ${locale} at ${width}px`, async ({ authPage: page, baseURL }, testInfo) => {
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			await page.request.post("/api/auth/update-user", {
				headers: { origin: baseURL ?? "http://localhost:3030" },
				data: { uiLocale: locale },
			});
			await page.goto(`/dashboard?locale=${locale}`);
			await expect(page.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
			await page
				.locator("#main-content")
				.getByRole("button", { name: ar ? "حسّن سيرتي الذاتية الحالية" : "Improve my existing CV", exact: true })
				.click();
			await expect(
				page.getByRole("heading", { name: ar ? "حسّن سيرتي الذاتية الحالية" : "Improve my existing CV", exact: true }),
			).toBeVisible();
			await settleScreen(page);
			await page.screenshot({ path: testInfo.outputPath("start.png") });
			const importDialog = page
				.getByRole("dialog")
				.and(page.locator('[data-slot="dialog-content"], [data-slot="sheet-content"]'));
			await importDialog.locator('input[type="file"]').setInputFiles("tooling/document-qualification/native/en.pdf");
			await expect(
				importDialog.getByRole("status").filter({
					hasText: ar
						? "لغة السيرة الذاتية: الإنجليزية · تم تحديدها تلقائيًا"
						: "CV language: English · detected automatically",
				}),
			).toBeVisible({ timeout: 30000 });
			await expect(importDialog.getByText("en.pdf", { exact: true })).toBeVisible();
			await expect(
				importDialog.getByRole("button", { name: ar ? "استبدال الملف" : "Replace file", exact: true }),
			).toBeInViewport();
			await expect(importDialog.getByRole("radiogroup")).toHaveCount(0);
			await page.screenshot({ path: testInfo.outputPath("language-detected.png") });
			await page.getByRole("button", { name: ar ? "متابعة إلى المراجعة" : "Continue to review", exact: true }).click();
			await expect(page).toHaveURL(/\/dashboard\/import\//, { timeout: 30000 });
			await expect(
				page.getByRole("heading", {
					name: ar ? "راجع المعلومات المستوردة" : "Review imported information",
					exact: true,
				}),
			).toBeVisible();
			await settleScreen(page);
			await page.screenshot({ path: testInfo.outputPath("import-review.png") });
			if (width < 1024) {
				await page.getByRole("tab", { name: ar ? "ملف PDF الأصلي" : "Original PDF", exact: true }).click();
				await settleScreen(page);
				await page.screenshot({ path: testInfo.outputPath("import-source.png") });
			}
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			await page.getByRole("button", { name: ar ? "إلغاء" : "Cancel", exact: true }).click();
			await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
			const create = ar ? "أنشئ سيرة ذاتية جديدة" : "Create a new CV";
			await page.locator("#main-content").getByRole("link", { name: create, exact: true }).click();
			await page.getByRole("button", { name: create, exact: true }).click();
			await expect(page).toHaveURL(/\/guided\/job-title/u);
			await page.getByRole("link", { name: ar ? "المحرر الكامل" : "Full editor", exact: true }).click();
			await expect(page).toHaveURL(/\/builder\/[^/?]+\?/u);
			await expect(
				page.getByRole("dialog").and(page.locator('[data-slot="dialog-content"], [data-slot="sheet-content"]')),
			).not.toBeVisible();
			await page
				.getByLabel(ar ? "الاسم الكامل" : "Full name", { exact: true })
				.fill(ar ? "سارة الاختبار" : "Synthetic visual author");
			await expect(page.getByLabel(ar ? "الاسم الكامل" : "Full name", { exact: true })).toBeVisible();
			if (width === 1440)
				await expect
					.poll(() =>
						page
							.locator("canvas")
							.first()
							.evaluate((canvas) => (canvas as HTMLCanvasElement).width),
					)
					.toBeGreaterThan(0);
			await settleScreen(page);
			await page.screenshot({ path: testInfo.outputPath("write.png") });
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			const steps = page.locator('[data-slot="write-stepper"]');
			const experience = steps.getByRole("button", { name: ar ? "الخبرة المهنية" : "Experience", exact: true });
			await experience.focus();
			await page.keyboard.press("Enter");
			await expect(experience).toHaveAttribute("aria-current", "step");
			await expect(page.locator("#sidebar-experience")).toHaveCount(0);
			const add = page.locator('[data-slot="add-write-step"]');
			await expect(add).toBeFocused();
			await add.click();
			await expect(page.locator("#sidebar-experience")).toBeVisible();
			if (width < 1024) {
				await page
					.getByRole("dialog")
					.getByRole("button", { name: ar ? "الخبرة" : "Experience", exact: true })
					.click();
			}
			await steps.getByRole("button", { name: ar ? "الإنهاء" : "Finish", exact: true }).click();
			const pdfLabel = ar ? "قابلية قراءة PDF" : "PDF readability";
			const pdfReadiness = page.getByRole("region", { name: pdfLabel, exact: true });
			await expect(
				page.getByRole("tab", { name: ar ? "قابلية القراءة الآلية (ATS)" : "Machine readability (ATS)", exact: true }),
			).toHaveAttribute("aria-selected", "true");
			await expect(pdfReadiness).toHaveAttribute("data-pdf-bytes-hash", /^[a-f0-9]{64}$/, { timeout: 60_000 });
			await expect(
				pdfReadiness.getByRole("heading", { name: ar ? "أضف بريدًا إلكترونيًا" : "Add an email address" }),
			).toBeVisible();
			await settleScreen(page);
			await page.screenshot({ path: testInfo.outputPath("check.png") });
			await openReview(page, width, "writing");
			const ignoredNote = page.locator('[data-issue-card="MISSING_EMAIL:/basics/email"]');
			await ignoredNote.getByRole("button", { name: ar ? "إبقاء كما هو" : "Keep as is", exact: true }).click();
			await expect(ignoredNote).not.toBeVisible();
			const showAgain = page.getByRole("button", { name: ar ? "اعرض مرة أخرى (1)" : "Show again (1)", exact: true });
			await expect(showAgain).toBeVisible();
			await showAgain.scrollIntoViewIfNeeded();
			await settleScreen(page);
			await page.screenshot({ path: testInfo.outputPath("ignored-notes.png") });
			await showAgain.click();
			await expect(ignoredNote).toBeVisible();

			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			if (width === 1440) {
				await page
					.getByRole("button", { name: ar ? "المزيد من صيغ التحميل" : "More download formats", exact: true })
					.click();
			} else await page.getByRole("button", { name: ar ? "تنزيل PDF" : "Download PDF", exact: true }).click();
			await expect(page.getByRole("tab", { name: ar ? "سجل النسخ" : "History", exact: true })).toBeVisible();
			await settleScreen(page);
			await page.screenshot({ path: testInfo.outputPath("export.png") });
		});
	}
