import { readFile } from "node:fs/promises";
import { isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { createSampleResumeFromDashboard, makeResumePublic } from "../fixtures/resume";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

test("counts a visitor's PDF download without counting the preview", async ({ browser, authPage: page }, testInfo) => {
	test.skip(!isFeatureAvailable("publicSharing"), "A13 withholds public sharing");
	test.setTimeout(60_000);
	await createSampleResumeFromDashboard(page, testInfo);
	const resumeId = new URL(page.url()).pathname.split("/")[2];
	const statisticsUrl = `/api/openapi/resumes/${resumeId}/statistics`;
	const readStatistics = async () => {
		const response = await page.request.get(statisticsUrl);
		expect(response.ok()).toBe(true);
		return response.json();
	};
	const publicUrl = await makeResumePublic(page);

	const anonymous = await browser.newPage();
	try {
		// This scenario asserts English controls; a fresh visitor otherwise defaults to Arabic.
		await anonymous.context().addCookies([{ name: "locale", value: "en-US", url: publicUrl }]);
		await anonymous.goto(publicUrl);
		await expect(anonymous.getByRole("button", { name: "Download PDF" }).first()).toBeVisible();
		await expect.poll(readStatistics).toMatchObject({ views: 1, downloads: 0, lastDownloadedAt: null });

		const downloaded = anonymous.waitForEvent("download", { timeout: 60_000 });
		await anonymous.getByRole("button", { name: "Download PDF" }).first().click();
		const download = await downloaded;
		expect(await download.failure()).toBeNull();
		const downloadPath = await download.path();
		if (!downloadPath) throw new Error("The browser did not save the PDF");
		expect((await readFile(downloadPath)).subarray(0, 5).toString()).toBe("%PDF-");
		await expect.poll(readStatistics).toMatchObject({ views: 1, downloads: 1, lastDownloadedAt: expect.any(String) });
		// Two UTC days, summed: a visit that straddles midnight still adds up.
		const daily = await page.request.get(`${statisticsUrl}/daily?days=2`);
		expect(daily.ok()).toBe(true);
		const days = (await daily.json()) as { views: number; downloads: number }[];
		expect(days.reduce((sum, day) => sum + day.views, 0)).toBe(1);
		expect(days.reduce((sum, day) => sum + day.downloads, 0)).toBe(1);

		const sharedEndpoint = `/api/openapi/resumes${new URL(publicUrl).pathname}`;
		expect((await anonymous.request.get(`/api/openapi/resumes/${resumeId}`)).status()).toBe(401);
		expect((await anonymous.request.get(statisticsUrl)).status()).toBe(401);
		await expect(await page.request.put(`/api/openapi/resumes/${resumeId}`, { data: { isPublic: false } })).toBeOK();
		expect((await anonymous.request.get(sharedEndpoint)).status()).toBe(404);
		expect((await anonymous.request.post(`${sharedEndpoint}/statistics/download`, { data: {} })).status()).toBe(404);
	} finally {
		await anonymous.close();
	}
});

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`unavailable public CV stays inside the viewport and keeps downloads private ${locale}`, async ({ page }) => {
		await page.setViewportSize({ width: 1366, height: 768 });
		await page.goto(`/synthetic-visitor/missing-cv?locale=${locale}`);
		await settleScreen(page);
		await expect(
			page.getByRole("heading", {
				name:
					locale === "ar-SA"
						? "لم تتم مشاركة هذه السيرة الذاتية في الوقت الحالي."
						: /This resume isn[’']t shared right now/,
			}),
		).toBeVisible();
		await expect(page.locator("canvas, a[download]")).toHaveCount(0);
		expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(768);
		expect((await page.request.get("/api/resumes/synthetic-visitor/missing-cv/pdf")).status()).toBe(
			isFeatureAvailable("publicSharing") ? 404 : 403,
		);
	});
}
