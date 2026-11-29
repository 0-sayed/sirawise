import type { Page } from "@playwright/test";
import { expect } from "./test";

export async function openPdfReview(
	page: Page,
	locale: "en-US" | "ar-SA" = "en-US",
	documentLocale?: "en-US" | "ar-SA",
	pdf:
		| string
		| {
				name: string;
				mimeType: string;
				buffer: Buffer;
		  } = `tooling/document-qualification/native/${documentLocale === "ar-SA" ? "ar" : "en"}.pdf`,
) {
	const ar = locale === "ar-SA";
	await page.goto(`/dashboard?locale=${locale}`);
	await page
		.locator("main")
		.getByRole("button", { name: ar ? "حسّن سيرتي الذاتية الحالية" : "Improve my existing CV", exact: true })
		.click();
	const dialog = page.locator('[data-slot="dialog-content"], [data-slot="sheet-content"]');
	if (documentLocale) {
		const names = ar ? { "ar-SA": "العربية", "en-US": "الإنجليزية" } : { "ar-SA": "Arabic", "en-US": "English" };
		const language = dialog.getByRole("radio", { name: names[documentLocale], exact: true });
		await language.click();
		await expect(language).toBeChecked();
	}
	await dialog.locator('input[type="file"]').setInputFiles(pdf);
	await dialog.getByRole("button", { name: ar ? "متابعة إلى المراجعة" : "Continue to review", exact: true }).click();
	await expect(page).toHaveURL(/\/dashboard\/import\/[\w-]+/, { timeout: 30000 });
	await expect(
		page.getByRole("heading", { name: ar ? "راجع المعلومات المستوردة" : "Review imported information", exact: true }),
	).toBeVisible();
}

export async function confirmPdfSections(page: Page) {
	const review = page.getByRole("navigation", { name: "Review sections", exact: true });
	for (const section of await review.getByRole("button").all()) {
		await section.click();
		await page.getByRole("button", { name: "Confirm section", exact: true }).click();
	}
}
