import { expect, test } from "../fixtures/test";
import { variantClient } from "../fixtures/variants";

test("the phone board keeps the whole Close menu above navigation", async ({ authPage: page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/dashboard/applications");
	await variantClient(page).applications.create({ role: "Engineer", company: "Synthetic Company" });
	await page.goto("/dashboard/applications?view=board");
	const card = page.locator('[data-slot="application-card"]').filter({ hasText: "Synthetic Company" });
	await card.getByRole("button", { name: "More actions", exact: true }).click();
	await page.getByRole("menuitem", { name: "Close", exact: true }).click();
	const outcome = page.getByRole("menu").last().getByRole("menuitem").last();
	await expect(outcome).toBeVisible();
	await expect
		.poll(() =>
			outcome.evaluate((element) => {
				const nav = document.querySelector('[data-slot="app-bottom-nav"]');
				return !!nav && element.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top;
			}),
		)
		.toBe(true);
});

test("personal applications retain manual notes and owner-maintained stages after reopening", async ({
	authPage: page,
}) => {
	await page.goto("/dashboard/applications");
	const api = variantClient(page);
	const id = await api.applications.create({ company: "شركة تجريبية", role: "مهندس", notes: "ملاحظات عربية مستقلة" });
	await page.goto(`/dashboard/applications?applicationId=${id}`);
	await page.getByRole("button", { name: "Edit application note" }).click();
	const notes = page.getByRole("textbox", { name: "Application note", exact: true });
	await expect(notes).toHaveValue("ملاحظات عربية مستقلة");
	await notes.fill("ملاحظات عربية معدلة يدويا");
	await expect.poll(async () => (await api.applications.getById({ id })).notes).toBe("ملاحظات عربية معدلة يدويا");
	await page.reload();
	await page.getByRole("button", { name: "Edit application note" }).click();
	await expect(notes).toHaveValue("ملاحظات عربية معدلة يدويا");
	await page.getByRole("combobox", { name: "Application stage" }).selectOption("interview");
	await expect.poll(async () => (await api.applications.getById({ id })).status).toBe("interview");
	await page.goto("/dashboard/applications");
	await expect(page.getByText("شركة تجريبية", { exact: true })).toBeVisible();
	await page.goto(`/dashboard/applications?applicationId=${id}`);
	expect((await api.applications.getById({ id })).notes).toBe("ملاحظات عربية معدلة يدويا");
	await page.goto("/dashboard/applications?view=insights");
	await expect(page.getByText("Track at least 5 jobs to explore your application insights.")).toBeVisible();
	expect((await api.applications.getById({ id })).notes).toBe("ملاحظات عربية معدلة يدويا");
});
