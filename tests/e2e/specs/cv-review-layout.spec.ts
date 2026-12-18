import { detectReviewPage } from "../fixtures/review-detector";
import { seedReview, openReview } from "../fixtures/reviewable-ai";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390])
		test(`review layout ${locale} ${width}`, async ({ authPage: page }, testInfo) => {
			await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
			await seedReview(page, testInfo, locale);
			const fullEditor = page.url();
			const guided = new URL(fullEditor);
			guided.pathname += "/guided/review";
			await page.goto(guided.toString());
			if (width === 390) {
				const preview = page.getByRole("button", { name: locale === "ar-SA" ? "المعاينة" : "Preview", exact: true });
				await preview.click();
				await expect(page.getByRole("dialog").locator('[data-slot="guided-preview-pages"]')).toBeVisible();
				await page.keyboard.press("Escape");
				await expect(preview).toBeFocused();
			} else {
				await expect(page.locator('[data-slot="guided-preview-pages"]')).toBeVisible();
			}
			await expect(page.locator("footer")).toBeInViewport({ ratio: 1 });
			await page.goto(fullEditor);
			for (const tab of ["ats", "writing", "ai"] as const) {
				await openReview(page, width, tab);
				await settleScreen(page);
				const panel = page.getByRole("region", { name: locale === "ar-SA" ? "ملاحظات المراجعة" : "Review findings" });
				await expect(panel).toBeVisible();
				expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
				const tabs = panel.getByRole("tablist").first();
				await expect(tabs.getByRole("tab").nth(0)).toHaveAccessibleName(
					locale === "ar-SA" ? /^قابلية القراءة الآلية \(ATS\)/u : /^Machine readability \(ATS\)/u,
				);
				await expect(tabs.getByRole("tab").nth(1)).toHaveAccessibleName(
					locale === "ar-SA" ? /^اكتمال المعلومات/u : /^Information completeness/u,
				);
				const bounds = await tabs.boundingBox();
				if (!bounds) throw new Error("Review tabs have no bounds");
				const rows = new Set<number>();
				const heights = new Set<number>();
				let occupiedWidth = 0;
				for (const trigger of await tabs.getByRole("tab").all()) {
					const box = await trigger.boundingBox();
					if (!box) throw new Error("Review tab has no bounds");
					rows.add(box.y);
					heights.add(box.height);
					occupiedWidth += box.width;
					expect(box.y).toBeGreaterThanOrEqual(bounds.y);
					expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height);
					expect(box.x).toBeGreaterThanOrEqual(bounds.x - 1);
					expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
				}
				expect(rows.size).toBe(1);
				expect(heights.size).toBe(1);
				expect(occupiedWidth).toBeLessThanOrEqual(bounds.width + 1);
				expect(await tabs.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
				for (const trigger of await tabs.getByRole("tab").all()) {
					expect(await trigger.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
				}
				await page.screenshot({ path: testInfo.outputPath(`review-${locale}-${width}-${tab}.png`) });
			}
			await page.emulateMedia({ colorScheme: "dark" });
			await openReview(page, width, "ats");
			await settleScreen(page);
			await page.screenshot({ path: testInfo.outputPath(`review-dark-${locale}-${width}.png`) });
		});

// This separate target requires an explicit deep browser run. The unattended speed tier does not run it.
test("authenticated review overlay evidence", async ({ authPage: page }, testInfo) => {
	await seedReview(page, testInfo);
	await openReview(page, 1440, "ats");
	await detectReviewPage(page, testInfo);
});
