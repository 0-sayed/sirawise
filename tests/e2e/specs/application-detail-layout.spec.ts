import { ownerImportPdf } from "../fixtures/owner-import-pdf";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";
import { variantClient } from "../fixtures/variants";

for (const locale of ["ar-SA", "en-US"]) {
	for (const width of [1440, 1530, 1900, 1366, 390]) {
		test(`${locale} ${width}: record header and rail preserve shell geometry`, async ({ authPage: page }) => {
			await page.setViewportSize({
				width,
				height: width === 390 ? 844 : width === 1366 ? 768 : width === 1900 ? 950 : 900,
			});
			await page.goto("/dashboard/applications");
			const role = "Senior engineer مهندس التطبيقات with a long operational title";
			const tags = [
				"عربي English",
				"Operations",
				"Leadership",
				"Hiring",
				"Delivery",
				"Strategy",
				"Research",
				"Planning",
			].slice(0, width === 1530 ? 3 : 8);
			const id = await variantClient(page).applications.create({
				role,
				company: "Record Company",
				salary: "1250000–1875000 SAR / شهر",
				tags,
				contacts: [{ name: "ريم بنت عبدالعزيز الوهيبي Reem Al-Wuhaibi" }],
				notes: "Legacy ملاحظة. ".repeat(160),
				stageEnteredAt: new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10),
			});
			const saved = await variantClient(page).applications.getById({ id });
			await variantClient(page).applications.update({
				id,
				status: "applied",
				expectedUpdatedAt: saved.updatedAt.toISOString(),
			});
			await variantClient(page).applications.addNote({ id, text: "Saved ملاحظة mixed content" });
			await page.request.post("/api/auth/update-user", {
				data: { uiLocale: locale },
				headers: { origin: new URL(page.url()).origin },
			});
			await page.context().addCookies([{ name: "locale", value: locale, url: new URL(page.url()).origin }]);
			await page.goto(`/dashboard/applications/${id}?locale=${locale}`);
			await settleScreen(page);
			await expect(page.getByRole("heading", { level: 1 })).toHaveText(role);
			await page.evaluate(() => document.fonts.ready);
			await expect(page.getByText("Saved ملاحظة mixed content", { exact: true })).toHaveAttribute("dir", "auto");
			const salary = page.getByText("1,250,000–1,875,000", { exact: true });
			await expect(
				page.getByRole("heading", { name: locale === "ar-SA" ? "تفاصيل" : "Details", exact: true }),
			).toBeVisible();
			await expect(salary.locator("..")).toHaveAttribute("dir", "ltr");
			const facts = page.locator('[data-layout="centered"] > [data-slot="property-row"]');
			await expect(facts).toHaveCount(6);
			await expect(facts.getByText("ريم بنت عبدالعزيز الوهيبي Reem Al-Wuhaibi")).toHaveAttribute("dir", "auto");
			await expect(facts.last().locator('[data-slot="badge"]')).toHaveCount(tags.length);
			const factGeometry = await facts.evaluateAll((items) =>
				items.map((row) => {
					const label = row.querySelector('[data-slot="property-label"]');
					const icon = row.querySelector("dt svg");
					const value = row.querySelector('[data-slot="property-value"]');
					const action = row.querySelector('[data-slot="property-action"] button');
					if (!label || !icon || !value) throw new Error("Missing application fact geometry");
					const stacked = row.getAttribute("data-layout") === "stacked";
					const badge = value.querySelector(':scope > [data-slot="badge"]');
					const centers = [label, icon, action, ...(stacked ? [] : [value, badge])].flatMap((element) => {
						if (!element) return [];
						const rect = element.getBoundingClientRect();
						return [rect.top + rect.height / 2];
					});
					const labelBox = label.getBoundingClientRect();
					const valueBox = value.getBoundingClientRect();
					const rowBox = row.getBoundingClientRect();
					return {
						offset: Math.max(...centers) - Math.min(...centers),
						stacked,
						below: valueBox.top >= labelBox.bottom,
						widthDifference: Math.abs(valueBox.width - rowBox.width),
					};
				}),
			);
			for (const fact of factGeometry) {
				expect(fact.offset).toBeLessThanOrEqual(1);
				if (fact.stacked) {
					expect(fact.below).toBe(true);
					expect(fact.widthDifference).toBeLessThanOrEqual(1);
				}
			}
			const tagTops = await facts
				.last()
				.locator('[data-slot="badge"]')
				.evaluateAll((badges) => badges.map((badge) => badge.getBoundingClientRect().top));
			expect(Math.abs(tagTops[0] - tagTops[1])).toBeLessThanOrEqual(1);
			if (width === 390) expect(tagTops.at(-1)).toBeGreaterThan(tagTops[0]);
			expect(
				await salary.evaluate((range) => {
					const group = range.parentElement?.parentElement;
					if (group?.children.length !== 2 || !group.lastElementChild) return false;
					const number = range.getBoundingClientRect();
					const period = group.lastElementChild.getBoundingClientRect();
					const periodText = document.createRange();
					periodText.selectNodeContents(group.lastElementChild);
					return periodText.getClientRects().length === 1 && period.top < number.bottom && number.top < period.bottom;
				}),
			).toBe(true);
			await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
			await expect(page.locator("#application-next-step")).toHaveJSProperty("tagName", "H2");
			if (width === 390) {
				for (const target of ["#application-activity", "#application-sent"]) {
					const bounds = await page.locator(`a[href="${target}"]`).boundingBox();
					expect(bounds?.height).toBeGreaterThanOrEqual(44);
				}
			}
			const activity = page.getByRole("region", { name: locale === "ar-SA" ? "نشاط" : "Activity" });
			await expect(activity.locator('button[aria-haspopup="menu"]').first()).toHaveCSS("opacity", "1");
			const arrow = activity.locator('[data-icon="arrow-right"]');
			await expect(arrow).toHaveCSS("scale", locale === "ar-SA" ? "-1 1" : "none");
			await expect(arrow.locator("..").locator(":scope > span:not([data-icon])")).toHaveText(
				locale === "ar-SA" ? ["محفوظ", "تم التقديم"] : ["Saved", "Applied"],
			);
			await expect(activity.getByRole("time").first()).not.toHaveAttribute("dir", "auto");
			const composer = activity.getByRole("button", {
				name: locale === "ar-SA" ? "أضف ملاحظة" : "Add a note",
				exact: true,
			});
			await expect(activity.getByRole("textbox")).toHaveCount(0);
			await expect(composer).toHaveAttribute("data-variant", "secondary");
			await composer.click();
			await expect(composer).toHaveCount(0);
			const draft = activity.getByRole("textbox", { name: locale === "ar-SA" ? "الملاحظة" : "Note", exact: true });
			await expect(draft).toBeFocused();
			await draft.fill("Draft مسودة");
			await activity.getByRole("button", { name: locale === "ar-SA" ? "إلغاء" : "Cancel", exact: true }).click();
			await expect(composer).toBeFocused();
			await composer.click();
			await expect(draft).toHaveValue("Draft مسودة");
			await activity.getByRole("button", { name: locale === "ar-SA" ? "إلغاء" : "Cancel", exact: true }).click();
			const geometry = await page.evaluate(() => {
				const header = document.querySelector(".record-header");
				const heading = header?.querySelector("h1");
				const menu = header?.querySelector("button[aria-label]");
				const columns = document.querySelector(".record-layout");
				const aside = columns?.querySelector("aside");
				if (!header || !heading || !menu || !columns || !aside) throw new Error("Record layout is missing");
				return {
					overflow: document.documentElement.scrollWidth > innerWidth,
					font: getComputedStyle(heading).fontFamily,
					rail: aside.getBoundingClientRect().width,
					aligned: Math.abs(header.getBoundingClientRect().x - columns.getBoundingClientRect().x) < 1,
					menuTop: Math.abs(menu.getBoundingClientRect().top - heading.getBoundingClientRect().top),
				};
			});
			expect(geometry.overflow).toBe(false);
			expect(geometry.font).toContain("IBM Plex Sans");
			expect(geometry.aligned).toBe(true);
			expect(geometry.menuTop).toBeLessThan(48);
			if (width >= 1024) expect(geometry.rail).toBeCloseTo(320, 0);
			if (width >= 1024) {
				const panel = page.locator('[data-slot="dashboard-body-panel"]');
				const header = page.locator(".record-header");
				const main = page.locator("#main-content");
				await main.evaluate((element) => {
					element.focus({ preventScroll: true });
					element.scrollTo({ top: 0, behavior: "instant" });
				});
				await expect.poll(() => main.evaluate((element) => element.scrollTop)).toBe(0);
				const beforeScroll = await header.evaluate((element) => element.getBoundingClientRect().y);
				await page.keyboard.press("End");
				await expect.poll(() => main.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
				await expect
					.poll(() => header.evaluate((element) => element.getBoundingClientRect().y))
					.toBeLessThan(beforeScroll);
				expect(await panel.evaluate((element) => element.scrollTop)).toBe(0);
			}
			expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(
				await page.evaluate(() => innerHeight),
			);
			const before = await variantClient(page).applications.getById({ id });
			await page
				.context()
				.addCookies([
					{ name: "locale", value: locale === "ar-SA" ? "en-US" : "ar-SA", url: new URL(page.url()).origin },
				]);
			await page.reload();
			await settleScreen(page);
			const after = await variantClient(page).applications.getById({ id });
			expect(after).toEqual(before);
		});
	}
}

test("close, reopen, composer, properties and exact references survive refresh", async ({ authPage: page }) => {
	await page.goto("/dashboard/applications");
	const api = variantClient(page);
	const id = await api.applications.create({
		company: "Private regression company",
		role: "Engineer",
		notes: "Legacy عربي",
		jobDescription: "Saved English وصف",
		salary: "Negotiable + bonus",
	});
	await page.goto(`/dashboard/applications/${id}`);
	await page.getByRole("button", { name: "Edit application note" }).click();
	await page.getByRole("textbox", { name: "Application note", exact: true }).fill("Revised legacy عربي");
	await expect.poll(async () => (await api.applications.getById({ id })).notes).toBe("Revised legacy عربي");
	await page.getByRole("button", { name: "New note", exact: true }).click();
	await page.getByRole("textbox", { name: "Note", exact: true }).fill("Timeline English ملاحظة");
	await page.getByRole("button", { name: "Add note", exact: true }).click();
	await expect(page.getByText("Timeline English ملاحظة", { exact: true })).toHaveAttribute("dir", "auto");
	await page.getByRole("button", { name: "Edit tags" }).click();
	await page.getByRole("textbox", { name: "Add a tag" }).fill("Remote بعيد");
	await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
	await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
	await expect.poll(async () => (await api.applications.getById({ id })).tags).toEqual(["Remote بعيد"]);
	await page.locator(".record-header").getByRole("button", { name: "More actions", exact: true }).click();
	await page.getByRole("menuitem", { name: "Close application" }).click();
	await page.getByRole("button", { name: "Cancel", exact: true }).click();
	expect((await api.applications.getById({ id })).status).toBe("saved");
	await page.locator(".record-header").getByRole("button", { name: "More actions", exact: true }).click();
	await page.getByRole("menuitem", { name: "Close application" }).click();
	await page.getByRole("radio", { name: "I withdrew" }).click();
	await page.getByRole("button", { name: "Close application", exact: true }).click();
	await expect.poll(async () => (await api.applications.getById({ id })).status).toBe("closed");
	await expect(page.getByRole("combobox", { name: "Application stage" })).toHaveCount(0);
	await page.getByRole("button", { name: "Reopen", exact: true }).click();
	await expect.poll(async () => (await api.applications.getById({ id })).status).toBe("applied");
	await page.reload();
	await expect(page.getByText("Revised legacy عربي", { exact: true })).toBeVisible();
	await expect(page.getByText("Timeline English ملاحظة", { exact: true })).toBeVisible();
	await page.getByRole("combobox", { name: "Activity type" }).selectOption("interview");
	await expect(page.getByText("No activity matches this filter")).toBeVisible();
	await page.getByRole("button", { name: "Clear filter" }).click();
	await expect(page.getByText("Timeline English ملاحظة", { exact: true })).toBeVisible();
});

test("source, contacts and staged attachments use acknowledged saves and neutral cancellation", async ({
	authPage: page,
}) => {
	await page.goto("/dashboard/applications");
	const api = variantClient(page);
	const id = await api.applications.create({ company: "Private property company", role: "Engineer" });
	await page.goto(`/dashboard/applications/${id}`);
	await page.getByRole("button", { name: /^Source/ }).click();
	await page.getByRole("textbox", { name: "Source", exact: true }).fill("مصدر Source");
	await page.getByRole("textbox", { name: "Source", exact: true }).press("Enter");
	await expect.poll(async () => (await api.applications.getById({ id })).source).toBe("مصدر Source");
	await expect(page.getByText("مصدر Source", { exact: true })).toHaveAttribute("title", "مصدر Source");
	await page.getByRole("button", { name: "Contacts", exact: true }).click();
	await page.getByRole("button", { name: "Add contact", exact: true }).click();
	await expect(page.getByRole("combobox", { name: "Label (optional)", exact: true })).toBeVisible();
	await expect(page.getByRole("textbox", { name: /^Name/ })).toHaveAttribute("dir", "auto");
	await page.getByRole("textbox", { name: /^Name/ }).fill("اسم Name");
	await page.getByRole("button", { name: "Add", exact: true }).click();
	await expect.poll(async () => (await api.applications.getById({ id })).contacts[0]?.name).toBe("اسم Name");
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "Manage documents" }).click();
	const upload = { ...ownerImportPdf(), name: "Synthetic.pdf" };
	await page.getByRole("dialog").locator('input[type="file"]').first().setInputFiles(upload);
	expect((await api.applications.getById({ id })).resumeFileUrl).toBeNull();
	await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
	expect((await api.applications.getById({ id })).resumeFileUrl).toBeNull();
	await page.getByRole("button", { name: "Manage documents" }).click();
	await page.getByRole("dialog").locator('input[type="file"]').first().setInputFiles(upload);
	await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
	await expect.poll(async () => (await api.applications.getById({ id })).resumeFileName).toBe("Synthetic.pdf");
});

test("a failed legacy save recovers as a conflict without losing its draft", async ({ authPage: page }) => {
	await page.goto("/dashboard/applications");
	const api = variantClient(page);
	const id = await api.applications.create({
		company: "Private draft company",
		role: "Engineer",
		notes: "Server original",
	});
	await page.goto(`/dashboard/applications/${id}`);
	await page.route("**/api/rpc/applications/update", (route) => route.abort("failed"));
	await page.getByRole("button", { name: "Edit application note" }).click();
	await page.getByRole("textbox", { name: "Application note", exact: true }).fill("Local محفوظ draft");
	await expect(page.getByRole("alert")).toContainText("Your draft remains available");
	const current = await api.applications.getById({ id });
	await api.applications.update({
		id,
		notes: "New server revision",
		expectedUpdatedAt: new Date(current.updatedAt).toISOString(),
		expectedNotesRevision: new Date(current.updatedAt).toISOString(),
	});
	await page.unroute("**/api/rpc/applications/update");
	await page.reload();
	await expect(page.getByRole("textbox", { name: "Application note", exact: true })).toHaveValue("Local محفوظ draft");
	await expect(page.getByRole("alert")).toBeVisible();
	await page.getByRole("button", { name: "Keep my changes", exact: true }).click();
	await expect.poll(async () => (await api.applications.getById({ id })).notes).toBe("Local محفوظ draft");
});
