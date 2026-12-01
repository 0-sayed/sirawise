import { readFile } from "node:fs/promises";
import { confirmPdfSections, openPdfReview } from "../fixtures/import-review";
import { expect, test } from "../fixtures/test";

for (const { uiLocale, direction, documentLocale, pdf } of [
	{ uiLocale: "en-US", direction: "ltr", documentLocale: "ar-SA", pdf: "ar" },
	{ uiLocale: "ar-SA", direction: "rtl", documentLocale: "en-US", pdf: "en" },
] as const) {
	test(`keeps the ${uiLocale} interface when saving a detected ${documentLocale} PDF`, async ({ authPage: page }) => {
		const ar = uiLocale === "ar-SA";
		await page.goto(`/dashboard?locale=${uiLocale}`);
		await page
			.locator("main")
			.getByRole("button", { name: ar ? "حسّن سيرتي الذاتية الحالية" : "Improve my existing CV", exact: true })
			.click();
		const dialog = page.locator('[data-slot="dialog-content"], [data-slot="sheet-content"]');
		await expect(dialog.getByRole("radiogroup")).toHaveCount(0);
		await dialog.locator('input[type="file"]').setInputFiles(`tooling/document-qualification/native/${pdf}.pdf`);
		const language = dialog.getByRole("status");
		await expect(language).toHaveText(
			ar ? "لغة السيرة الذاتية: الإنجليزية · تم تحديدها تلقائيًا" : "CV language: Arabic · detected automatically",
		);
		const fileName = dialog.getByText(`${pdf}.pdf`, { exact: true });
		await expect(fileName).toHaveAttribute("dir", "auto");
		await expect(dialog.getByText(ar ? "صفحة واحدة" : "1 page")).toBeVisible();
		expect(await fileName.evaluate((element) => element.getBoundingClientRect().bottom)).toBeLessThan(
			await language.evaluate((element) => element.getBoundingClientRect().top),
		);
		await expect(dialog.getByRole("radiogroup")).toHaveCount(0);
		await dialog.getByRole("button", { name: ar ? "تغيير" : "Change", exact: true }).click();
		await expect(dialog.getByRole("radio", { name: ar ? "الإنجليزية" : "Arabic", exact: true })).toBeChecked();
		await dialog.getByRole("button", { name: ar ? "متابعة إلى المراجعة" : "Continue to review", exact: true }).click();
		await expect(
			page.getByRole("button", {
				name: ar ? "استخدام المعلومات المهنية المؤكدة" : "Use confirmed career information",
				exact: true,
			}),
		).toBeVisible();
		const review = page.getByRole("navigation", { name: ar ? "أقسام المراجعة" : "Review sections", exact: true });
		await expect(review).toBeVisible();
		for (const section of await review.getByRole("button").all()) {
			await section.click();
			await page.getByRole("button", { name: ar ? "تأكيد القسم" : "Confirm section", exact: true }).click();
		}
		await page.getByRole("button", { name: ar ? "إنشاء السيرة فقط" : "Create CV only", exact: true }).click();
		await expect(page).toHaveURL(/\/builder\/[^/?]+/);
		const url = new URL(page.url());
		expect(url.searchParams.get("locale")).toBe(uiLocale);
		await expect(page.locator("html")).toHaveAttribute("lang", uiLocale);
		await expect(page.locator("html")).toHaveAttribute("dir", direction);
		const id = url.pathname.split("/").at(-1);
		const response = await page.request.get(`/api/openapi/resumes/${id}`);
		await expect(response).toBeOK();
		expect((await response.json()).data.metadata.page.locale).toBe(documentLocale);
	});
}

test("replaces a PDF using the picker or a drop before continuing to review", async ({ authPage: page }) => {
	await page.goto("/dashboard?locale=en-US");
	await page.locator("main").getByRole("button", { name: "Improve my existing CV", exact: true }).click();
	const dialog = page.locator('[data-slot="dialog-content"], [data-slot="sheet-content"]');
	await dialog.locator('input[type="file"]').setInputFiles("tooling/document-qualification/native/en.pdf");
	const replace = dialog.getByRole("button", { name: "Replace file", exact: true });
	await expect(replace).toBeEnabled();
	const choosing = page.waitForEvent("filechooser");
	await replace.click();
	await (await choosing).setFiles("tooling/document-qualification/native/ar.pdf");
	await expect(dialog.getByRole("status")).toHaveText("CV language: Arabic · detected automatically");

	const mixedPdf = await readFile("tooling/document-qualification/native/mixed.pdf");
	const dataTransfer = await page.evaluateHandle(
		(bytes) => {
			const data = new DataTransfer();
			data.items.add(new File([new Uint8Array(bytes)], "mixed.pdf", { type: "application/pdf" }));
			return data;
		},
		[...mixedPdf],
	);
	await dialog.getByText("ar.pdf", { exact: true }).dispatchEvent("drop", { dataTransfer });
	await dataTransfer.dispose();

	const fileName = dialog.getByText("mixed.pdf", { exact: true });
	const languages = dialog.getByRole("radiogroup");
	const continueButton = dialog.getByRole("button", { name: "Continue to review", exact: true });
	await expect(fileName).toBeVisible();
	await expect(dialog.getByText("ar.pdf", { exact: true })).toHaveCount(0);
	await expect(languages.getByRole("radio", { name: "English", exact: true })).toBeChecked();
	expect(await fileName.evaluate((element) => element.getBoundingClientRect().bottom)).toBeLessThan(
		await languages.evaluate((element) => element.getBoundingClientRect().top),
	);
	expect(await languages.evaluate((element) => element.getBoundingClientRect().bottom)).toBeLessThan(
		await continueButton.evaluate((element) => element.getBoundingClientRect().top),
	);
	await continueButton.click();
	await expect(page).toHaveURL(/\/dashboard\/import\//);
});

test("native PDF opens editable review before any CV or master is written", async ({ authPage: page }) => {
	await page.goto("/dashboard");
	const before = await (await page.request.get("/api/openapi/resumes")).json();
	const master = await (await page.request.get("/api/openapi/career/master")).json();
	await openPdfReview(page);
	await expect(page.locator('[data-slot="dialog-content"]')).not.toBeVisible();
	await expect(page.getByRole("region", { name: "Original PDF", exact: true })).toBeVisible();
	expect(await (await page.request.get("/api/openapi/resumes")).json()).toEqual(before);
	await page.getByLabel("Full name", { exact: true }).fill("Corrected native author");
	await expect(page.getByRole("button", { name: "Create CV only", exact: true })).toBeDisabled();
	await confirmPdfSections(page);
	await page.getByRole("button", { name: "Create CV only", exact: true }).click();
	await expect(page).toHaveURL(/\/builder\//);
	const id = new URL(page.url()).pathname.split("/").at(-1);
	expect((await (await page.request.get(`/api/openapi/resumes/${id}`)).json()).data.basics.name).toBe(
		"Corrected native author",
	);
	expect(await (await page.request.get("/api/openapi/career/master")).json()).toEqual(master);
});

test("keeps RTL job bullets through native PDF review and save", async ({ authPage: page }) => {
	const expected = [
		"أرتب ملفات الورش وأراجع خطة التدريب كل أسبوع.",
		"أوزع مواد الورش.",
		"أعد نماذج متابعة - للفريق.",
		"أقارن سجلات الفترة 2006-2007",
	];
	const description = `<ul>${expected.map((item) => `<li>${item}</li>`).join("")}</ul>`;
	await page.setContent(`
		<main lang="ar" dir="rtl" style="font: 16px/1.4 'DejaVu Sans', sans-serif">
			<h1>مريم المثال</h1>
			<p>cedar@example.test</p>
			<h2>الخبرة العملية</h2>
			<p>شركة السرو | مهندسة</p>
			<p dir="ltr" style="text-align: right">2006-2007</p>
			<div>• أرتب ملفات الورش وأراجع<br>خطة التدريب كل أسبوع.</div>
			<div>• ${expected[1]}</div>
			<div>-${expected[2]}</div>
			<div>• أقارن سجلات الفترة <bdi dir="ltr">2006-2007</bdi></div>
		</main>
	`);
	const buffer = await page.pdf({ tagged: true });

	await openPdfReview(page, "en-US", "ar-SA", { name: "job-bullets.pdf", mimeType: "application/pdf", buffer });
	await page.getByRole("navigation", { name: "Review sections" }).getByRole("button", { name: "Experience" }).click();
	await expect(page.locator('[data-import-field="description"] dd li')).toHaveText(expected);
	await confirmPdfSections(page);
	await page.getByRole("button", { name: "Create CV only", exact: true }).click();
	await expect(page).toHaveURL(/\/builder\//);
	const id = new URL(page.url()).pathname.split("/").at(-1);
	const saved = await (await page.request.get(`/api/openapi/resumes/${id}`)).json();
	expect(saved.data.sections.experience.items[0]).toMatchObject({
		description,
		dates: { start: "2006", end: "2007" },
	});
});
