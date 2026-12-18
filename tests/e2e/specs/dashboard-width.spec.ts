import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

for (const locale of ["ar-SA", "en-US"]) {
	test(`${locale} application boards retain card widths and pending insights are bounded`, async ({
		authPage: page,
	}) => {
		test.setTimeout(60_000);
		await expect(
			await page.request.post("/api/openapi/applications", {
				data: { company: "Width fixture", role: "Engineer", status: "saved" },
			}),
		).toBeOK();
		for (const width of [1280, 1440, 1920]) {
			await page.setViewportSize({ width, height: 1024 });
			await page.goto(`/dashboard/applications?view=board&locale=${locale}`);
			await expect(page.locator("main section[aria-label]").first()).toBeVisible();
			for (let state = 0; state < 2; state++) {
				await settleScreen(page);
				const widths = await page
					.locator("main section[aria-label]")
					.evaluateAll((columns) => columns.map((column) => column.getBoundingClientRect().width));
				expect(widths.length).toBeGreaterThan(1);
				for (const column of widths) expect(column).toBe(272);
				await page.locator('[data-slot="sidebar-toggle"]').click();
			}
			await page.goto(`/dashboard/applications?view=insights&locale=${locale}`);
			await expect(page.locator('[data-slot="empty-state"]')).toHaveCSS("border-style", "dashed");
		}
	});
}

for (const locale of ["ar-SA", "en-US"]) {
	test(`${locale} collections expand without stretching cards or forms`, async ({ authPage: page }) => {
		test.setTimeout(120_000);
		await expect(
			await page.request.post("/api/openapi/resumes", {
				data: { name: "Width guard", tags: [], withSampleData: true },
			}),
		).toBeOK();
		for (const width of [1920, 1440, 1366, 1280]) {
			await page.setViewportSize({ width, height: 1024 });
			for (const collapsed of [false, true]) {
				for (const route of [
					"/dashboard",
					"/dashboard/applications",
					"/dashboard/career/information",
					"/dashboard/trash",
					"/dashboard/settings/account",
				]) {
					await page.goto(`${route}?locale=${locale}`);
					await expect(page.locator("main h1")).toBeVisible();
					if (route === "/dashboard") {
						await expect(page.locator("main article").filter({ hasText: "Width guard" })).toBeVisible();
					} else if (route.endsWith("applications") || route.endsWith("trash")) {
						await expect(page.locator('[data-slot="empty-state"]')).toBeVisible();
					} else if (route.endsWith("information")) {
						await expect(page.locator('[data-slot="career-section-index"]')).toBeVisible();
						await expect(page.locator('[data-slot="section-card"]')).toHaveCount(6);
					}
					const aside = page.locator("aside");
					const asideBox = await aside.boundingBox();
					if (!asideBox) throw new Error("Sidebar missing");
					if (asideBox.width < 100 !== collapsed) await page.locator('[data-slot="sidebar-toggle"]').click();
					await settleScreen(page);
					const geometry = await page.evaluate(() => {
						const rect = (selector: string) => {
							const element = document.querySelector(selector);
							if (!element) throw new Error(`Missing layout element: ${selector}`);
							return element.getBoundingClientRect();
						};
						const header = rect('[data-slot="dashboard-header-content"]');
						const body = rect('[data-slot="dashboard-content"]');
						const main = document.querySelector("main");
						if (!main) throw new Error("Dashboard main missing");
						return {
							header: { left: header.left, right: header.right, width: header.width },
							body: { left: body.left, right: body.right, width: body.width },
							available: main.clientWidth - 80,
							cards: [...document.querySelectorAll("main article")].map((card) => card.getBoundingClientRect().width),
							forms: [...document.querySelectorAll(".form-content")].map((form) => form.getBoundingClientRect().width),
							careerIndex: document.querySelector('[data-slot="career-section-index"]')?.getBoundingClientRect().width,
							careerSections: [...document.querySelectorAll('[data-slot="section-card"]')].map((card) => ({
								width: card.getBoundingClientRect().width,
								left: card.getBoundingClientRect().left,
							})),
							headerHeight: rect(".shell-toolbar").height,
							sidebarWidth: rect('[data-slot="app-sidebar"]').width,
							overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
						};
					});
					const canvasWidth = Math.min(geometry.available, width >= 1600 ? 1360 : 1040);
					expect(geometry.header.width, route).toBe(canvasWidth);
					expect(geometry.body.width, route).toBe(canvasWidth);
					const rtl = locale === "ar-SA";
					expect(
						Math.abs(
							(rtl ? geometry.header.right : geometry.header.left) - (rtl ? geometry.body.right : geometry.body.left),
						),
						route,
					).toBeLessThanOrEqual(1);
					expect(Math.abs(geometry.header.right - geometry.body.right), route).toBeLessThanOrEqual(1);
					expect(geometry.overflow, route).toBe(false);
					expect(geometry.headerHeight, route).toBe(64);
					expect(geometry.sidebarWidth, route).toBe(collapsed ? 64 : 236);
					for (const form of geometry.forms) expect(form, route).toBeLessThanOrEqual(640);
					if (route === "/dashboard") {
						expect(geometry.cards).toHaveLength(1);
						expect(geometry.cards[0]).toBeGreaterThan(0);
						expect(geometry.cards[0]).toBeLessThan(canvasWidth);
						await expect(page.locator('[data-slot="document-card"][data-layout="compact"]')).toHaveCount(1);
					}
					if (route.endsWith("applications") || route.endsWith("trash")) {
						await expect(page.locator('[data-slot="empty-state"]')).toHaveCSS("border-style", "dashed");
					}
					if (route.endsWith("information")) {
						expect(geometry.careerIndex).toBe(176);
						expect(geometry.careerSections).toHaveLength(6);
						for (const section of geometry.careerSections) {
							expect(section.width).toBe(canvasWidth - 176 - 24);
							expect(section.left).toBe(geometry.careerSections[0].left);
						}
					}
				}
			}
		}
	});
}
