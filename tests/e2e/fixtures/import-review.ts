import type { Page } from "@playwright/test";
import { basename } from "node:path";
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
	await page.goto(`/cv/start?locale=${locale}`);
	await page
		.locator("main")
		.getByText(ar ? "رفع سيرة ذاتية موجودة" : "Upload an existing CV", { exact: true })
		.click();
	const dialog = page.locator('[data-slot="dialog-content"], [data-slot="sheet-content"]');
	await dialog.locator('input[type="file"]').setInputFiles(pdf);
	const continueButton = dialog.getByRole("button", {
		name: ar ? "متابعة إلى المراجعة" : "Continue to review",
		exact: true,
	});
	await expect(continueButton).toBeEnabled();
	const fileName = typeof pdf === "string" ? basename(pdf) : pdf.name;
	await expect(dialog.getByText(fileName, { exact: true })).toHaveAttribute("title", fileName);
	await expect(dialog.getByRole("button", { name: ar ? "استبدال الملف" : "Replace file", exact: true })).toBeEnabled();
	if (documentLocale) {
		const change = dialog.getByRole("button", { name: ar ? "تغيير" : "Change", exact: true });
		if (await change.isVisible()) await change.click();
		const names = ar ? { "ar-SA": "العربية", "en-US": "الإنجليزية" } : { "ar-SA": "Arabic", "en-US": "English" };
		const language = dialog.getByRole("radio", { name: names[documentLocale], exact: true });
		await language.click();
		await expect(language).toBeChecked();
	}
	await continueButton.click();
	await expect(page).toHaveURL(/\/dashboard\/import\/[\w-]+/, { timeout: 30000 });
	await expect(
		page.getByRole("heading", { name: ar ? "راجع المعلومات المستوردة" : "Review imported information", exact: true }),
	).toBeVisible();
}

export async function confirmPdfSections(page: Page) {
	const review = page.getByRole("tablist", { name: "Review sections", exact: true });
	for (const section of await review.getByRole("tab").all()) {
		await section.click();
		await page.getByRole("button", { name: "Confirm section", exact: true }).click();
	}
}

/** Model a page-level extraction warning on an otherwise readable synthetic PDF. */
export async function flagImportReviewPage(page: Page, flowId: string, pageNumber: number) {
	await page.evaluate(
		async ({ flowId, pageNumber }) => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const request = indexedDB.open("master-cv-import-review", 1);
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
			try {
				await new Promise<void>((resolve, reject) => {
					const transaction = db.transaction("drafts", "readwrite");
					transaction.oncomplete = () => resolve();
					transaction.onerror = () => reject(transaction.error);
					const request = transaction.objectStore("drafts").openCursor();
					request.onsuccess = () => {
						const row = request.result;
						if (!row) reject(new Error("The synthetic import draft is missing"));
						else if (row.value.flowId === flowId) row.update({ ...row.value, flaggedPages: [pageNumber] });
						else row.continue();
					};
				});
			} finally {
				db.close();
			}
		},
		{ flowId, pageNumber },
	);
}

export function importReviewActions(page: Page, ar = false) {
	return page.getByRole("button", { name: ar ? "إجراءات إضافية" : "More actions", exact: true });
}

export async function expectNextImportConfirmation(page: Page, ar = false) {
	const primary = page.getByRole("main").locator('button[data-variant="primary"]:visible');
	await expect(primary).toHaveCount(1);
	await expect(primary).toHaveAccessibleName(
		ar ? /^(تأكيد|تأكيد القسم|تأكيد العنصر)$/u : /^Confirm(?: section| entry)?$/u,
	);
	await expect(primary).toBeEnabled();
}

export async function chooseImportReviewAction(page: Page, name: string, ar = false) {
	await importReviewActions(page, ar).click();
	await page.getByRole("menuitem", { name, exact: true }).click();
}

export async function closeImportAssistance(page: Page, ar = false) {
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(importReviewActions(page, ar)).toBeFocused();
}

export async function openNewDocument(page: Page, ar = false) {
	await page
		.getByRole("main")
		.getByRole("button", { name: ar ? "جديد" : "New", exact: true })
		.click();
}
