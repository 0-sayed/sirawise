import { isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { createSampleResumeFromDashboard, makeResumePublic } from "../fixtures/resume";
import { expect, test } from "../fixtures/test";
test.skip(
	!isFeatureAvailable("publicSharing"),
	"A13 withholds public sharing; denial coverage lives in deferred-features-unavailable.",
);

test("password-protects a public resume and unlocks it as a visitor", async ({ browser, authPage: page }, testInfo) => {
	await createSampleResumeFromDashboard(page, testInfo);
	const publicUrl = await makeResumePublic(page);

	const password = "e2e-secret-42";
	const resumeId = new URL(page.url()).pathname.split("/")[2];
	const protectedResume = await page.request.put(`/api/openapi/resumes/${resumeId}/password`, { data: { password } });
	await expect(protectedResume).toBeOK();

	const anonymous = await browser.newPage();
	try {
		// This scenario asserts English controls; a fresh visitor otherwise defaults to Arabic.
		await anonymous.context().addCookies([{ name: "locale", value: "en-US", url: publicUrl }]);
		// Anonymous visitors hit the password gate first
		await anonymous.goto(publicUrl);
		await anonymous.waitForURL(/\/auth\/resume-password/);
		const sharedEndpoint = `/api/openapi/resumes${new URL(publicUrl).pathname}`;
		expect((await anonymous.request.get(sharedEndpoint)).status()).toBe(401);
		expect(
			(
				await anonymous.request.post(`${sharedEndpoint}/password/verify`, { data: { password: "wrong-password" } })
			).status(),
		).toBe(401);
		expect((await anonymous.request.post(`${sharedEndpoint}/statistics/download`, { data: {} })).status()).toBe(401);

		const input = anonymous.getByLabel("Password", { exact: true });
		await input.fill("tiny");
		await anonymous.getByRole("button", { name: "Unlock" }).click();
		await expect(input).toBeFocused();
		await expect(input).toHaveValue("tiny");
		await expect(input).toHaveAccessibleDescription(/6.*characters/u);
		await input.fill(password);
		await anonymous.getByRole("button", { name: "Unlock" }).click();

		// The correct password reveals the actual resume
		await expect(anonymous.getByRole("button", { name: "Download PDF" }).first()).toBeVisible();
		expect((await anonymous.request.get(sharedEndpoint)).status()).toBe(200);
		const changed = await page.request.put(`/api/openapi/resumes/${resumeId}/password`, {
			data: { password: "changed-synthetic-password" },
		});
		expect(changed.ok()).toBe(true);
		// A cookie granted for the old hash must not unlock the changed password.
		expect((await anonymous.request.get(sharedEndpoint)).status()).toBe(401);
	} finally {
		await anonymous.close();
	}
});
