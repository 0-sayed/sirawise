import type { Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { confirmPdfSections, openPdfReview } from "../fixtures/import-review";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

const fixtures = "packages/import/src/fixtures/docx";
const evidence = process.env.E2E_PUBLIC_EVIDENCE_DIR;
const docx = (name: string) => join(fixtures, `${name}.docx`);

async function openUpload(page: Page, locale: "ar-SA" | "en-US") {
	await page.goto(`/dashboard?locale=${locale}`);
	await page
		.locator("main")
		.getByRole("button", {
			name: locale === "ar-SA" ? "حسّن سيرتي الذاتية الحالية" : "Improve my existing CV",
			exact: true,
		})
		.click();
	return page.locator('[data-slot="dialog-content"], [data-slot="sheet-content"]');
}

async function shot(page: Page, name: string) {
	if (!evidence) return;
	await mkdir(evidence, { recursive: true });
	await settleScreen(page);
	await page.screenshot({ path: join(evidence, `${name}.png`) });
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
			const next = dialog.getByRole("button", { name: ar ? "متابعة إلى المراجعة" : "Continue to review", exact: true });
			const cases = [
				["legacy.doc", "save it as .docx", "احفظه"],
				["macros.docm", "without macros", "وحدات ماكرو"],
				["broken.docx", "could not be read", "تعذرت قراءة ملف Word"],
			];
			for (const [name, en, arabic] of cases) {
				await picker.setInputFiles({
					name: name ?? "",
					mimeType: "application/octet-stream",
					buffer: Buffer.from("broken"),
				});
				await expect(dialog.getByRole("alert")).toContainText(ar ? (arabic ?? "") : (en ?? ""));
				await expect(
					dialog.getByRole("button", { name: ar ? "الكتابة من الصفر" : "Write from scratch" }),
				).toBeVisible();
				await expect(next).toHaveCount(0);
				await shot(page, `${locale}-${width}-${name}`);
			}
			await picker.setInputFiles(docx("image-only"));
			await expect(dialog.getByRole("alert")).toContainText(ar ? "بنص قابل للتحديد" : "with selectable text");
			await shot(page, `${locale}-${width}-image-only`);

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
			const source = ar ? "مستند Word الأصلي" : "Original Word document";
			const sourceTab = page.getByRole("tab", { name: ar ? "نص Word" : "Word text", exact: true });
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
	await expect(page.getByRole("alert").filter({ hasText: "Only part of this file could be read" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Confirm all remaining" })).toBeDisabled();
	await page.getByRole("button", { name: "Cancel", exact: true }).click();
	await expect(page).toHaveURL(/\/dashboard(?:[/?]|$)/u);
	expect(outside).toEqual([]);
});
