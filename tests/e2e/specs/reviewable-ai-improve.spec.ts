import { seedReview } from "../fixtures/reviewable-ai";
import { expect, test } from "../fixtures/test";

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 390])
		test(`${locale} ${width} Improve uses platform review without a personal provider`, async ({
			authPage: page,
		}, info) => {
			await page.setViewportSize({ width, height: 900 });
			await seedReview(page, info, locale);
			const ar = locale === "ar-SA";
			if (width >= 768) await page.getByRole("tab", { name: ar ? "كتابة" : "Write", exact: true }).click();
			else
				await page
					.getByRole("navigation", { name: /Editor views|طرق عرض المحرر/u })
					.getByRole("button", { name: ar ? "كتابة" : "Write", exact: true })
					.click();
			await page
				.locator('[data-section-id="summary"]')
				.getByRole("button", { name: ar ? "الملخّص" : "Summary", exact: true })
				.click();
			const summary = page.getByRole("textbox", { name: ar ? "الملخّص" : "Summary", exact: true });
			await summary.click();
			await page.getByRole("button", { name: ar ? "تحسين" : "Improve", exact: true }).click();
			await page.getByRole("button", { name: ar ? "اطلب شيئاً آخر" : "Ask for something else", exact: true }).click();
			const request = page.getByRole("textbox", { name: ar ? "ما الذي يجب أن يتغير؟" : "What should change?" });
			const launch = page.getByRole("button", { name: /^(Review wording|مراجعة الصياغة)$/u });
			await expect(launch).toBeDisabled();
			await launch.evaluate((element) => element.setAttribute("data-kept-during-typing", "true"));
			await request.pressSequentially(ar ? "راجع الصياغة" : "Polish this sentence");
			await expect(launch).toBeEnabled();
			await expect(launch).toHaveAttribute("data-kept-during-typing", "true");
			const balanceLabel = ar ? /عمليات المساعد المتبقية: ([0-9]+)/u : /Remaining assistant operations: ([0-9]+)/u;
			const balance = launch.locator('xpath=ancestor::*[@data-slot="action-group"][1]').getByRole("status");
			await expect(balance).toHaveText(balanceLabel);
			const before = Number((await balance.innerText()).match(balanceLabel)?.[1]);
			expect(before).toBeGreaterThan(0);
			await page.getByRole("button", { name: ar ? "فعل أقوى" : "Stronger verb", exact: true }).click();
			await launch.click();
			const consent = page.getByRole("dialog");
			await expect(consent.getByRole("status")).toHaveText(balanceLabel);
			await consent.getByRole("button", { name: /^(Start review|بدء المراجعة)$/u }).click();
			await expect(balance).toHaveText(
				ar ? `عمليات المساعد المتبقية: ${before - 1}` : `Remaining assistant operations: ${before - 1}`,
			);
			await expect(page.getByTestId("durable-review")).toBeVisible({ timeout: 25_000 });
			await expect(page.getByRole("button", { name: /^(Accept|قبول)$/u })).toBeVisible();
			await page.screenshot({ path: info.outputPath("platform-improve.png") });
		});
