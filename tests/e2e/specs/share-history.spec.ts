import { isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { createSampleResumeFromDashboard, makeResumePublic } from "../fixtures/resume";
import { expect, test } from "../fixtures/test";
import { variantClient } from "../fixtures/variants";

test("renames the public address and keeps the old one redirecting", async ({ browser, authPage: page }, testInfo) => {
	test.skip(
		!isFeatureAvailable("publicSharing"),
		"A13 withholds public sharing; denial coverage lives in deferred-features-unavailable.",
	);
	await createSampleResumeFromDashboard(page, testInfo);
	const oldUrl = await makeResumePublic(page);
	const resumeId = new URL(page.url()).pathname.split("/")[2];
	const invalid = await page.request.put(`/api/openapi/resumes/${resumeId}`, { data: { slug: "not_valid!" } });
	expect(invalid.status()).toBe(400);
	const renamed = await page.request.put(`/api/openapi/resumes/${resumeId}`, { data: { slug: "renamed-address" } });
	await expect(renamed).toBeOK();
	expect((await renamed.json()).slug).toBe("renamed-address");

	const visitor = await browser.newPage();
	try {
		await visitor.goto(oldUrl);
		await visitor.waitForURL(/\/renamed-address$/);
		await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
	} finally {
		await visitor.close();
	}
});

test("keeps private history available while public sharing is gated", async ({ authPage: page }, info) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await createSampleResumeFromDashboard(page, info);
	const id = new URL(page.url()).pathname.split("/").at(-1);
	if (!id) throw new Error("Expected a CV ID");
	await variantClient(page).resume.createVersion({ resumeId: id, name: "Synthetic private revision" });
	await page.reload();
	await page.getByRole("button", { name: "History", exact: true }).click();
	const history = page.getByRole("complementary", { name: "Export and history" });
	await expect(history.getByRole("button", { name: /^Synthetic private revision/u })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(768);
});
