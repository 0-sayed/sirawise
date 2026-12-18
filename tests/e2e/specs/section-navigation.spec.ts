import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../fixtures/test";
import { variantClient } from "../fixtures/variants";

async function clickEachTab(tabs: Locator, count: number) {
	await expect(tabs).toHaveCount(count);
	for (const tab of await tabs.all()) {
		await tab.click();
		await expect(tab).toHaveAttribute("aria-selected", "true");
		await expect(tabs.and(tabs.page().locator('[aria-selected="true"]'))).toHaveCount(1);
	}
}

async function clickEachAnchor(page: Page, links: Locator, count: number, marksCurrent = false) {
	await expect(links).toHaveCount(count);
	for (const link of await links.all()) {
		const href = await link.evaluate((element) => (element as HTMLAnchorElement).hash);
		await link.click();
		await expect(page.locator(href)).toBeInViewport();
		if (marksCurrent) {
			await expect(link).toHaveAttribute("aria-current", "page");
			await expect(links.and(page.locator('[aria-current="page"]'))).toHaveCount(1);
		}
	}
}

for (const locale of ["ar-SA", "en-US"] as const) {
	for (const [width, height] of [
		[1440, 900],
		[1900, 950],
		[390, 844],
	] as const) {
		test(`${locale} ${width}x${height}: every section navigation entry selects or reveals its destination`, async ({
			authPage: page,
			baseURL,
		}) => {
			test.setTimeout(120_000);
			if (!baseURL) throw new Error("This test requires a browser base URL");
			const api = variantClient(page);
			const cv = await api.resume.create({ name: "Synthetic navigation CV", tags: [], withSampleData: true });
			const letter = await api.coverLetters.create({
				name: "Synthetic independent letter",
				documentLocale: locale,
				content: "<p>Engineering project delivery.</p>",
			});
			await page.setViewportSize({ width, height });
			await expect(
				await page.request.post("/api/auth/update-user", { data: { uiLocale: locale }, headers: { origin: baseURL } }),
			).toBeOK();
			await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
			const go = async (path: string) => {
				await page.goto(`${path}?locale=${locale}`);
				await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar-SA" ? "rtl" : "ltr");
			};
			const mode = (name: RegExp) =>
				(width === 390
					? page.locator("nav").getByRole("button", { name })
					: page.locator("[data-mode-switch]:visible").getByRole("tab", { name })
				).last();

			await go("/dashboard/career/information");
			const index = page.locator('[data-slot="career-section-index"]');
			const entries = index.getByRole("link");
			await expect(entries).toHaveCount(5);
			for (const entry of await entries.all()) {
				const href = await entry.evaluate((element) => (element as HTMLAnchorElement).hash);
				const heading = page.locator(href.replace("#career-section-", "#career-heading-"));
				await entry.click();
				await expect(entry).toHaveAttribute("aria-current", "location");
				await expect(index.locator('[aria-current="location"]')).toHaveCount(1);
				await expect(heading).toBeFocused();
				await expect(heading).toBeInViewport();
			}
			await go(`/builder/${cv}`);
			const write = mode(/^(Write|كتابة|الكتابة)$/u);
			if (width !== 390 || (await write.getAttribute("aria-current")) !== "page") await write.click();
			const stepper = page.locator('[data-slot="write-stepper"]:visible');
			const steps = stepper.getByRole("button");
			await expect(steps).toHaveCount(6);
			for (const step of (await steps.all()).slice(0, -1)) {
				await step.click();
				await expect(step).toHaveAttribute("aria-current", "step");
			}
			await steps.last().click();
			await expect(stepper).toBeHidden();

			const designTabs = page.locator('[data-variant="editor-section"]:visible').getByRole("tab");
			await go(`/builder/${cv}`);
			await mode(/^(Design|التصميم|تصميم)$/u).click();
			const designSheet = page.locator('section:has(> [data-slot="tabs"] > fieldset[data-editor-section-scroll])');
			if (width === 390) await designSheet.locator("button[aria-expanded=false]").first().click();
			const cvDesignTabs = width === 390 ? designSheet.getByRole("tab") : designTabs;
			await clickEachTab(cvDesignTabs, 5);

			await go(`/builder/letter/${letter.id}`);
			await mode(/^(Design|التصميم|تصميم)$/u).click();
			await clickEachTab(designTabs, 5);

			await go("/dashboard/settings");
			const settings = page.locator(`${width === 390 ? "main" : "main nav"} a[href^="/dashboard/settings/"]:visible`);
			await expect(settings).toHaveCount(3);
			const settingsPaths = await settings.evaluateAll((links) =>
				links.map((link) => (link as HTMLAnchorElement).pathname),
			);
			for (const path of settingsPaths) {
				if (width === 390) await go("/dashboard/settings");
				const link = settings.and(page.locator(`[href^="${path}"]`));
				await link.click();
				await expect(page).toHaveURL((url) => url.pathname === path);
				await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar-SA" ? "rtl" : "ltr");
				if (width !== 390) await expect(link).toHaveAttribute("aria-current", "page");
			}

			await go("/dashboard/review-guide");
			await clickEachTab(page.locator("main").getByRole("tab"), 3);

			await go("/privacy-and-terms");
			const legalTabs = page.getByRole("tab");
			await expect(legalTabs).toHaveCount(2);
			for (const [position, count] of [5, 2].entries()) {
				const tab = legalTabs.nth(position);
				await tab.click();
				await expect(tab).toHaveAttribute("aria-selected", "true");
				await clickEachAnchor(page, page.getByRole("tabpanel").locator('a[href*="#legal-"]'), count, true);
			}

			await go("/help");
			await clickEachAnchor(page, page.locator('a[href^="#help-"]:visible'), 1);
		});
	}
}
