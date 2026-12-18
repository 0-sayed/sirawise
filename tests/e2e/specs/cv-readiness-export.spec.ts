import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createSampleResumeFromDashboard, openDownloadDialog } from "../fixtures/resume";
import { openReview } from "../fixtures/reviewable-ai";
import { expect, test } from "../fixtures/test";
test("downloads the exact PDF checked in the editor despite findings", async ({ authPage: page }, testInfo) => {
	await createSampleResumeFromDashboard(page, testInfo);
	const id = new URL(page.url()).pathname.split("/").at(-1);
	const saved = await (await page.request.get(`/api/openapi/resumes/${id}`)).json();
	saved.data.basics.email = "";
	await expect(
		await page.request.put(`/api/openapi/resumes/${id}`, {
			data: { data: saved.data, expectedUpdatedAt: saved.updatedAt },
		}),
	).toBeOK();
	await page.reload();
	await openReview(page, 1440, "ats");
	const checked = page.locator("[data-pdf-bytes-hash]");
	await expect(checked).toHaveAttribute("data-pdf-bytes-hash", /^[a-f0-9]{64}$/, { timeout: 60000 });
	const hash = await checked.getAttribute("data-pdf-bytes-hash");
	const panel = await openDownloadDialog(page);
	await expect(panel.getByText("Add an email address", { exact: true })).toBeVisible();
	const downloadEvent = page.waitForEvent("download");
	await expect(panel.getByRole("status").filter({ hasText: /ATS|Checking PDF readability/u })).toBeVisible();
	await expect(panel.getByRole("button", { name: "More options", exact: true })).toHaveAttribute(
		"aria-expanded",
		"false",
	);
	await panel.getByRole("button", { name: "Download PDF", exact: true }).click();
	const download = await downloadEvent;
	const path = await download.path();
	if (!path) throw new Error("No PDF download");
	expect(
		createHash("sha256")
			.update(await readFile(path))
			.digest("hex"),
	).toBe(hash);
	await testInfo.attach("checked-pdf", { path, contentType: "application/pdf" });
	await panel.getByRole("button", { name: "Close", exact: true }).click();
	await page.getByRole("tab", { name: "Write", exact: true }).click();
	await page.getByLabel("Full name", { exact: true }).fill("Changed synthetic artifact");
	await openReview(page, 1440, "ats");
	await expect(checked).not.toHaveAttribute("data-pdf-bytes-hash", hash ?? "");
	await expect(checked).toHaveAttribute("data-pdf-bytes-hash", /^[a-f0-9]{64}$/);
	const latestHash = await checked.getAttribute("data-pdf-bytes-hash");
	const latestPanel = await openDownloadDialog(page);
	const latestEvent = page.waitForEvent("download");
	await latestPanel.getByRole("button", { name: "Download PDF", exact: true }).click();
	const latest = await latestEvent;
	expect(
		createHash("sha256")
			.update(await readFile(await latest.path()))
			.digest("hex"),
	).toBe(latestHash);
	expect(saved.data.basics.name).not.toBe("Changed synthetic artifact");
});
