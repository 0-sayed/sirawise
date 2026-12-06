import { expect, test } from "../fixtures/test";
test("anonymous PDF checks are denied and the public checker has no upload", async ({ page, baseURL }) => {
	const response = await page.request.post("/api/openapi/pdf-checks", {
		multipart: {
			resumeId: "foreign",
			expectedUpdatedAt: "2026-11-11T00:00:00Z",
			file: { name: "synthetic.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-synthetic") },
		},
	});
	expect(response.status()).toBe(401);
	expect((await page.request.get("/api/openapi/resumes/foreign/exports/docx")).status()).toBe(401);
	await page.goto("/builder/foreign/guided/review");
	await expect(page).toHaveURL(/\/auth\/login/);
	await expect(page.getByRole("button", { name: "Download PDF free" })).toHaveCount(0);
	await page.goto("/ats-checker");
	await expect(page).toHaveURL(
		`${baseURL}/auth/login?locale=en-US&callbackURL=%2Fdashboard%2Freview-guide%3Ftab%3Dats`,
	);
	await expect(page.locator("input[type=file]")).toHaveCount(0);
	await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
});
