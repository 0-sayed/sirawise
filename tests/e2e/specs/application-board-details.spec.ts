import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { createAuthenticatedContext } from "../fixtures/auth";
import { createAccount } from "../fixtures/data";
import { deleteE2EUser } from "../fixtures/db";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";
import { variantClient } from "../fixtures/variants";

for (const locale of ["ar-SA", "en-US"] as const)
	for (const width of [1440, 1366, 390]) {
		test(`${locale} at ${width}: application details use a durable page and selection actions float`, async ({
			authPage: page,
		}, info) => {
			test.setTimeout(90_000);
			await page.setViewportSize({ width, height: width === 390 ? 844 : width === 1440 ? 900 : 768 });
			await page.goto("/dashboard/applications");
			const api = variantClient(page);
			const id = await api.applications.create({
				company: "Synthetic Company",
				role: "Engineer",
				source: "Company website · careers page",
				notes: "ملاحظة يدوية / Manual note",
				followUpAt: new Date("2030-12-17T12:00:00Z"),
				followUpNote: "Synthetic follow-up note / متابعة خاصة",
			});
			await api.applications.addNote({ id, text: "Manual activity" });
			await page.request.post("/api/auth/update-user", {
				data: { uiLocale: locale },
				headers: { origin: new URL(page.url()).origin },
			});
			await page.context().addCookies([{ name: "locale", value: locale, url: new URL(page.url()).origin }]);
			const folder = process.env.E2E_PUBLIC_EVIDENCE_DIR ?? info.outputDir;
			await mkdir(folder, { recursive: true });
			await page.goto("/dashboard/applications?view=board");
			await settleScreen(page);
			await expect(page.getByText("Synthetic Company", { exact: true })).toBeVisible();
			const card = page.locator('[data-slot="application-card"]').filter({ hasText: "Synthetic Company" });
			await expect(card).toContainText(locale === "ar-SA" ? /متابعة · 17 ديسمبر/u : /Follow up · Dec 17/u);
			await expect(card).not.toContainText("Synthetic follow-up note");
			const panel = page.locator('[data-slot="dashboard-body-panel"]');
			await expect(panel.getByText("Synthetic Company", { exact: true })).toBeVisible();
			if (width === 390) {
				await expect(panel.locator('[data-stage="saved"]')).toHaveCSS("overflow-y", "visible");
				const action = panel.locator('.application-board button[aria-haspopup="menu"]').first();
				await action.focus();
				await expect(action).toBeFocused();
				await page.keyboard.press("Enter");
				const menu = page.getByRole("menu");
				await expect(menu).toBeInViewport({ ratio: 1 });
				await page.keyboard.press("Escape");
				await expect(action).toBeFocused();
			}
			expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(
				await page.evaluate(() => innerHeight),
			);
			await page.screenshot({ path: join(folder, `board-${locale}-${width}.png`), fullPage: true });
			await page.getByRole("button", { name: /^Engineer.*Synthetic Company/u }).click();
			await expect(page).toHaveURL(new RegExp(`/dashboard/applications/${id}$`, "u"));
			await page.reload();
			await settleScreen(page);
			await expect(page.getByRole("heading", { name: "Engineer", exact: true })).toBeVisible();
			const source = page.getByText("Company website · careers page", { exact: true });
			await expect(source).toHaveCSS("white-space", "nowrap");
			await expect(source).toHaveAttribute("title", "Company website · careers page");
			await expect(page.getByRole("dialog")).toHaveCount(0);
			await expect(page.locator("#application-activity")).toBeVisible();
			await expect(page.getByRole("region", { name: locale === "ar-SA" ? "نشاط" : "Activity" })).not.toContainText(
				/[٠-٩۰-۹]/u,
			);
			const columns = page.locator('[data-slot="application-detail-columns"]');
			await expect(columns.locator(":scope > div")).toContainText("Manual activity");
			const detailNote = page
				.getByRole("region", { name: locale === "ar-SA" ? "الخطوة التالية" : "Next step", exact: true })
				.getByText("Synthetic follow-up note / متابعة خاصة", { exact: true });
			await expect(detailNote).toBeVisible();
			await expect(detailNote).toHaveAttribute("dir", "auto");
			await expect(columns.locator(":scope > aside")).toContainText(
				locale === "ar-SA" ? "إدارة المستندات" : "Manage documents",
			);
			const count = await columns.evaluate(
				(element) => getComputedStyle(element).gridTemplateColumns.split(" ").length,
			);
			expect(count).toBe(width === 390 ? 1 : 2);
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
			await page.screenshot({ path: join(folder, `details-${locale}-${width}.png`), fullPage: true });
			await page
				.locator(".record-header")
				.getByRole("button", { name: locale === "ar-SA" ? "إجراءات إضافية" : "More actions", exact: true })
				.click();
			await page.getByRole("menuitem").first().click();
			await expect(page.getByRole("dialog")).toBeVisible();
			await page.keyboard.press("Escape");
			await page
				.getByRole("link", { name: locale === "ar-SA" ? "العودة إلى الطلبات" : "Back to applications" })
				.click();
			await page.getByRole("checkbox", { name: /Engineer.*Synthetic Company/u }).click();
			const toolbar = page.getByRole("toolbar", {
				name: locale === "ar-SA" ? "الطلبات المحددة" : "Selected applications",
			});
			await expect(toolbar).toHaveCSS("position", "fixed");
			await settleScreen(page);
			const bounds = await toolbar.boundingBox();
			expect(bounds).not.toBeNull();
			expect(bounds?.x).toBeGreaterThanOrEqual(0);
			expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(width);
			expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeLessThan(width === 390 ? 780 : 1024);
			await page.screenshot({ path: join(folder, `selection-${locale}-${width}.png`), fullPage: true });
			const clear = toolbar.getByRole("button", { name: locale === "ar-SA" ? "إلغاء التحديد" : "Clear selection" });
			await clear.focus();
			await expect(clear).toBeFocused();
			await page.keyboard.press("Enter");
			await expect(toolbar).toHaveCount(0);
			await page.getByRole("button", { name: /^Engineer.*Synthetic Company/u }).click();
			await expect(page).toHaveURL(new RegExp(`/dashboard/applications/${id}$`, "u"));
			await page.goto(`/dashboard/applications?applicationId=${id}`);
			await expect(page).toHaveURL(new RegExp(`/dashboard/applications/${id}$`, "u"));
		});
	}

for (const locale of ["ar-SA", "en-US"]) {
	test(`${locale} phone board reveals the focused menu and list filters stay reachable`, async ({ authPage: page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		const api = variantClient(page);
		await api.applications.create({ company: "First employer", role: "Engineer", status: "saved" });
		for (let index = 1; index <= 12; index++) {
			await api.applications.create({
				company: `Synthetic employer ${index}`,
				role: `Senior product operations engineer ${index}`,
				status: "applied",
			});
		}
		await page.goto(`/dashboard/applications?view=board&locale=${locale}`);
		const board = page.locator(".application-board");
		const card = board.locator('[data-stage="applied"] [data-slot="application-card"]').first();
		const title = card.getByText(/^Senior product operations engineer/);
		expect((await title.boundingBox())?.width).toBeGreaterThan(100);
		const menu = card.locator('button[aria-haspopup="menu"]');
		await page.keyboard.press("Tab");
		await menu.focus();
		await expect(menu).toBeFocused();
		await expect
			.poll(() =>
				menu.evaluate((element) => {
					const card = element.closest('[data-slot="application-card"]')?.getBoundingClientRect();
					const board = element.closest(".application-board")?.getBoundingClientRect();
					return !!card && !!board && card.left > board.left && card.right < board.right;
				}),
			)
			.toBe(true);
		await page.goto(`/dashboard/applications?view=list&locale=${locale}`);
		const main = page.locator("#main-content");
		await main.focus();
		await page.keyboard.press("End");
		const filters = page.getByRole("button", { name: locale === "ar-SA" ? "تصفية" : "Filters", exact: true });
		await expect(filters).toBeInViewport({ ratio: 1 });
		await filters.click();
		await expect(page.getByRole("switch").first()).toBeVisible();
	});
}

test("the board keeps its controls fixed and the list scrolls with the reading page", async ({ authPage: page }) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	const api = variantClient(page);
	for (let index = 1; index <= 14; index++) {
		await api.applications.create({
			company: `Synthetic employer ${index}`,
			role: `Engineer ${index}`,
			status: "saved",
		});
	}
	for (const view of ["board", "list"]) {
		await page.goto(`/dashboard/applications?view=${view}`);
		await expect(page.getByRole("tab", { name: view === "board" ? "Board" : "List" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		const panel = page.locator('[data-slot="dashboard-body-panel"]');
		const toolbar = page.locator('[data-slot="page-toolbar"]');
		const firstApplication = panel.getByText("Synthetic employer 1", { exact: true });
		await expect(firstApplication).toBeVisible();
		const before = await toolbar.boundingBox();
		const main = page.locator("#main-content");
		if (view === "board") {
			const column = panel.locator('[data-stage="saved"]');
			await column.getByRole("button", { name: /^Engineer 1\b.*Synthetic employer 1$/u }).focus();
			await expect.poll(() => column.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
			expect(await toolbar.boundingBox()).toEqual(before);
			expect(await main.evaluate((element) => element.scrollTop)).toBe(0);
		} else {
			await expect(toolbar).toHaveCSS("position", "sticky");
			await main.focus();
			await page.keyboard.press("End");
			await expect
				.poll(() =>
					main.evaluate((element) => Math.abs(element.scrollHeight - element.clientHeight - element.scrollTop)),
				)
				.toBeLessThan(2);
			expect(await main.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
			expect(await panel.evaluate((element) => element.scrollTop)).toBe(0);
			await expect
				.poll(async () => {
					const [toolbarBounds, mainBounds] = await Promise.all([toolbar.boundingBox(), main.boundingBox()]);
					return toolbarBounds && mainBounds ? Math.abs(toolbarBounds.y - mainBounds.y) : Number.POSITIVE_INFINITY;
				})
				.toBeLessThan(2);
			const openApplication = panel.getByRole("button", { name: /^Engineer \d+\b.*Synthetic employer \d+$/u }).last();
			await expect(openApplication).toBeInViewport();
			const listScroll = await main.evaluate((element) => element.scrollTop);
			await openApplication.press("Enter");
			await expect(page.getByRole("heading", { name: /^Engineer \d+$/u })).toBeVisible();
			await page.goBack();
			await expect(page.getByRole("tab", { name: "List" })).toHaveAttribute("aria-selected", "true");
			await expect.poll(() => main.evaluate((element) => element.scrollTop)).toBe(listScroll);
			const earlierApplication = panel
				.getByRole("button", { name: /^Engineer \d+\b.*Synthetic employer \d+$/u })
				.nth(4);
			await earlierApplication.evaluate((element) => {
				const scrollPanel = element.closest("#main-content");
				const stickyToolbar = scrollPanel?.querySelector('[data-slot="page-toolbar"]');
				if (!scrollPanel || !stickyToolbar) throw new Error("Missing applications reading layout");
				const toolbarHeight = stickyToolbar.getBoundingClientRect().height;
				const row = element.getBoundingClientRect();
				scrollPanel.scrollTop += row.top + row.height / 2 - scrollPanel.getBoundingClientRect().top - toolbarHeight;
			});
			await earlierApplication.focus();
			await expect
				.poll(async () => {
					const [row, filters] = await Promise.all([earlierApplication.boundingBox(), toolbar.boundingBox()]);
					return row && filters ? row.y - filters.y - filters.height : Number.NEGATIVE_INFINITY;
				})
				.toBeGreaterThanOrEqual(0);
		}
	}
});

test("another account cannot open an application by its bookmarked URL", async ({
	authPage: page,
	browser,
	playwright,
}, info) => {
	test.setTimeout(60_000);
	await page.goto("/dashboard/applications");
	const api = variantClient(page);
	const id = await api.applications.create({ company: "Private owner company", role: "Private owner role" });
	const anonymous = await browser.newContext({ baseURL: new URL(page.url()).origin });
	try {
		const other = await anonymous.newPage();
		await other.goto(`/dashboard/applications/${id}`);
		await expect(other).toHaveURL(/\/auth\/login/u);
		await expect(other.getByText("Private owner company")).toHaveCount(0);
	} finally {
		await anonymous.close();
	}
	const request = await playwright.request.newContext({ baseURL: new URL(page.url()).origin });
	const account = createAccount(info);
	const otherContext = await createAuthenticatedContext(browser, request, account, new URL(page.url()).origin);
	try {
		const other = await otherContext.newPage();
		await other.goto(`/dashboard/applications/${id}`);
		await expect(other.getByRole("alert")).toBeVisible();
		await expect(other.getByText("Private owner company")).toHaveCount(0);
		await expect(variantClient(other).applications.getById({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
	} finally {
		await otherContext.close();
		await request.dispose();
		await deleteE2EUser(account);
	}
	await page.goto("/dashboard/applications/missing-owner-record");
	await expect(page.getByRole("alert")).toBeVisible();
	await expect(page.getByRole("link", { name: "Back to applications" })).toHaveAttribute(
		"href",
		"/dashboard/applications",
	);
});
