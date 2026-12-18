import { expect, test } from "../fixtures/test";
import { variantClient } from "../fixtures/variants";

test("letter cards preserve content languages, sent snapshots and keyboard actions", async ({ authPage: page }) => {
	await page.goto("/dashboard");
	const api = variantClient(page);
	const prefix = `E2E letter cards ${crypto.randomUUID()}`;
	const applicationId = await api.applications.create({ role: "Engineer", company: "Synthetic Company" });
	try {
		const arabic = await api.coverLetters.create({
			name: `${prefix} العربية`,
			documentLocale: "ar-SA",
			content: "<p>السلام عليكم، بنيت خدمات برمجية.</p>",
			applicationId,
		});
		const english = await api.coverLetters.create({
			name: `${prefix} English`,
			documentLocale: "en-US",
			content: "<p>Dear hiring team, I built TypeScript services.</p>",
		});
		await api.coverLetters.create({ name: `${prefix} blank`, documentLocale: "ar-SA", content: "" });
		await api.coverLetters.update({ id: arabic.id, expectedRevision: arabic.revision, template: "onyx" });
		const job = await api.applications.getById({ id: applicationId });
		await api.applications.update({
			id: applicationId,
			expectedUpdatedAt: job.updatedAt.toISOString(),
			status: "applied",
		});
		const sent = await api.applications.getById({ id: applicationId });
		if (!sent.sentCoverLetterVersionId) throw new Error("Sent snapshot missing");
		const frozen = await api.coverLetters.getVersion({ id: arabic.id, versionId: sent.sentCoverLetterVersionId });
		// A later draft change must not change the saved sent identity in the library.
		const draft = await api.coverLetters.getById({ id: arabic.id });
		await api.coverLetters.update({
			id: arabic.id,
			expectedRevision: draft.revision,
			content: "<p>Changed draft body</p>",
			template: "azurill",
			metadata: { page: { ...draft.style.metadata.page, locale: "en-US" } },
		});
		for (const locale of ["ar-SA", "en-US"])
			for (const width of [1440, 390])
				for (const theme of ["light", "dark"]) {
					await page.context().addCookies([
						{ name: "locale", value: locale, url: new URL(page.url()).origin },
						{ name: "theme", value: theme, url: new URL(page.url()).origin },
					]);
					await page.setViewportSize({ width, height: 1000 });
					await page.goto(`/dashboard?type=letter&locale=${locale}`);
					const cards = page.locator('main [data-slot="document-card"]');
					const sentCard = cards.filter({ has: page.getByRole("heading", { name: arabic.name, exact: true }) });
					const draftCard = cards.filter({ has: page.getByRole("heading", { name: english.name, exact: true }) });
					await expect(sentCard.getByText("العربية", { exact: true })).toBeVisible();
					await expect(sentCard.locator('[data-slot="document-badges"]')).toContainText(
						locale === "ar-SA" ? "مُرسَل" : "Sent",
					);
					await expect(sentCard.locator('[data-slot="document-application"]')).toContainText(
						"Engineer · Synthetic Company",
					);
					await expect(sentCard.locator('[data-slot="document-application"] bdi')).toHaveAttribute("dir", "auto");
					await expect(sentCard.locator("img, canvas")).toHaveCount(0);
					await expect(sentCard.locator('[data-slot="document-template"]')).toHaveCount(0);
					await expect(sentCard.locator('time[data-slot="document-meta"]')).toHaveAttribute(
						"datetime",
						/^\d{4}-\d{2}-\d{2}T/u,
					);
					expect(frozen.data.style.metadata.template).toBe("onyx");
					await expect(draftCard.getByText("English", { exact: true })).toBeVisible();
					await expect(draftCard.locator('[data-slot="document-application"]')).toHaveCount(0);
					const blank = cards.filter({ has: page.getByRole("heading", { name: `${prefix} blank`, exact: true }) });
					await blank.scrollIntoViewIfNeeded();
					await expect(blank.locator("img, canvas")).toHaveCount(0);
					await expect(blank.locator('[data-slot="document-badges"]')).toContainText(
						locale === "ar-SA" ? "مسودة" : "Draft",
					);
					const menu = draftCard.getByRole("button", {
						name: locale === "ar-SA" ? "إجراءات إضافية" : "More actions",
						exact: true,
					});
					await menu.focus();
					await page.keyboard.press("Enter");
					await expect(page.getByRole("menu")).toBeVisible();
					await page.keyboard.press("Escape");
					await expect(menu).toBeFocused();
					expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
				}
		expect(await api.coverLetters.getVersion({ id: arabic.id, versionId: sent.sentCoverLetterVersionId })).toEqual(
			frozen,
		);
	} finally {
		await api.applications.delete({ id: applicationId });
		const { items } = await api.coverLetters.list({ search: prefix });
		for (const letter of items) {
			await api.coverLetters.delete({ id: letter.id, expectedRevision: letter.revision });
			await api.documents.purge({ type: "letter", id: letter.id });
		}
	}
});

test("opening Recipient keeps Sender and the letter body in place", async ({ authPage: page }) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await page.goto("/dashboard");
	const letter = await variantClient(page).coverLetters.create({
		name: "Letter disclosure layout",
		documentLocale: "en-US",
		content: "<p>Dear hiring team, I built TypeScript services.</p>",
	});
	await page.goto(`/builder/letter/${letter.id}`);
	const recipient = page.locator("#letter-to");
	const disclosure = recipient.locator("..");
	const sender = page.getByText("Sender", { exact: true });
	const body = page.locator("#letter-body");
	await recipient.scrollIntoViewIfNeeded();
	if ((await disclosure.getAttribute("open")) !== null) await recipient.click();
	await expect(disclosure).not.toHaveAttribute("open");
	const before = [await sender.boundingBox(), await body.boundingBox()];
	expect(before.every(Boolean)).toBe(true);
	await recipient.click();
	await expect(disclosure).toHaveAttribute("open");
	await expect.poll(async () => [await sender.boundingBox(), await body.boundingBox()]).toEqual(before);
});
