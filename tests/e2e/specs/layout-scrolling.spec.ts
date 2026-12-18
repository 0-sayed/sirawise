import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { seedExistingResume } from "../fixtures/existing-inventory";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

for (const locale of ["ar-SA", "en-US"] as const)
	for (const width of [1440, 390])
		test(`${locale} ${width} content scrolling, centered welcome and viewport editors`, async ({
			authPage: page,
			baseURL,
		}, info) => {
			await page.setViewportSize({ width, height: 900 });
			await page.context().addCookies([{ name: "locale", value: locale, url: baseURL ?? "http://localhost:3030" }]);
			await page.goto("/dashboard/welcome");
			await settleScreen(page);
			const content = page.locator('[data-slot="dashboard-content"]');
			const column = await content.boundingBox();
			if (!column) throw new Error("Welcome column missing");
			const canvasWidth = await page.evaluate(() => document.documentElement.clientWidth);
			expect(Math.abs(column.x + column.width / 2 - canvasWidth / 2)).toBeLessThanOrEqual(1);
			expect(
				await page.locator("html").evaluate((root) => ({
					overflow: getComputedStyle(root).overflowY,
					gutter: getComputedStyle(root).scrollbarGutter,
				})),
			).toEqual({ overflow: "auto", gutter: "auto" });
			if (width === 1440) {
				for (const viewport of [
					{ width: 1440, height: 900 },
					{ width: 1366, height: 768 },
				]) {
					await page.setViewportSize(viewport);
					const panel = page.locator('[data-slot="dashboard-scroll-panel"]');
					await expect(panel).toHaveAccessibleName(/\S/u);
					await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));
					expect(await page.evaluate(() => [document.documentElement.scrollHeight, scrollY])).toEqual([
						viewport.height,
						0,
					]);
				}
				await page.setViewportSize({ width, height: 900 });
				await page.locator('[data-slot="dashboard-scroll-panel"]').evaluate((element) => element.scrollTo(0, 0));
			}
			await page.screenshot({ path: info.outputPath("welcome.png"), fullPage: true });

			await page.goto("/dashboard/career/information");
			await expect(page.locator('[data-slot="section-card"]')).toHaveCount(6);
			await expect(page.locator('[data-slot="skeleton-region"]')).toHaveCount(0);
			await settleScreen(page);
			await page.screenshot({ path: info.outputPath("career-empty.png"), fullPage: true });

			// Dashboard overflow belongs to main; chrome and the document stay at the viewport origin.
			await page.setViewportSize({ width, height: 480 });
			await page.goto("/dashboard/settings/account");
			await settleScreen(page);
			await page.locator("main").evaluate((main) => main.scrollTo(0, main.scrollHeight));
			await expect.poll(() => page.locator("main").evaluate((main) => main.scrollTop)).toBeGreaterThan(0);
			expect(await page.evaluate(() => scrollY)).toBe(0);
			const header = await page.locator(".shell-toolbar").boundingBox();
			expect(header?.y).toBe(0);
			if (width === 1440) {
				const sidebar = await page.getByRole("complementary").boundingBox();
				expect(sidebar?.y).toBe(0);
				expect(sidebar?.width).toBe(236);
			}
			const savedScroll = await page.locator("main").evaluate((main) => main.scrollTop);
			await page.screenshot({ path: info.outputPath("dashboard-scrolled.png"), fullPage: false });
			await page.locator('a[href="/dashboard/career/information"]').filter({ visible: true }).first().click();
			await settleScreen(page);
			await expect.poll(() => page.locator("main").evaluate((main) => main.scrollTop)).toBe(0);
			await page.goBack();
			await expect
				.poll(() => page.locator("main").evaluate((main, offset) => Math.abs(main.scrollTop - offset), savedScroll))
				.toBeLessThanOrEqual(1);

			await page.setViewportSize({ width, height: 900 });
			const resume = await page.request.post("/api/openapi/resumes", {
				data: { name: "Synthetic layout CV", tags: [], withSampleData: false },
			});
			await expect(resume).toBeOK();
			const letter = await page.request.post("/api/openapi/cover-letters", {
				data: { name: "Synthetic layout letter" },
			});
			await expect(letter).toBeOK();
			for (const [name, path] of [
				["cv-editor", `/builder/${await resume.json()}`],
				["letter-editor", `/builder/letter/${((await letter.json()) as { id: string }).id}`],
			] as const) {
				await page.goto(path);
				await settleScreen(page);
				await expect(page.getByRole("banner")).toBeVisible();
				await expect(page.locator("main")).toBeAttached();
				if (width === 1440) await expect(page.locator("main")).toBeVisible();
				else await expect(page.getByRole("tabpanel")).toBeVisible();
				expect(
					await page.evaluate(() => ({
						height: document.documentElement.scrollHeight,
						viewport: innerHeight,
						scroll: scrollY,
					})),
				).toEqual({ height: 900, viewport: 900, scroll: 0 });
				await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: false });
			}
		});

for (const locale of ["ar-SA", "en-US"] as const)
	for (const width of [1440, 1780, 390])
		test(`${locale} ${width} settings preserve dashboard chrome without document scrolling`, async ({
			authPage: page,
			baseURL,
		}, info) => {
			test.setTimeout(90_000);
			await page.setViewportSize({ width, height: 900 });
			await page.context().addCookies([{ name: "locale", value: locale, url: baseURL ?? "http://localhost:3030" }]);
			let baseline: unknown;
			for (const route of [
				"/dashboard/applications",
				"/dashboard/settings",
				"/dashboard/settings/account",
				"/dashboard/settings/preferences",
			]) {
				await page.goto(`${route}?locale=${locale}`);
				await expect(page.locator("main h1").first()).toBeVisible();
				await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar-SA" ? "rtl" : "ltr");
				await settleScreen(page);
				const geometry = await page.evaluate(() => {
					const box = (selector: string) => {
						const element = document.querySelector(selector);
						if (!element) return null;
						const { x, y, width, height } = element.getBoundingClientRect();
						return { x, y, width, height };
					};
					return {
						header: box(".shell-toolbar"),
						actions: [...document.querySelectorAll('[data-slot="dashboard-header-controls"] button')].map((button) => {
							const { x, y, width, height } = button.getBoundingClientRect();
							return { x, y, width, height };
						}),
						search: box('[data-slot="dashboard-header-search"]'),
						sidebar: box("aside"),
						bottom: box('[data-slot="app-bottom-nav"]'),
					};
				});
				baseline ??= geometry;
				expect.soft(geometry, route).toEqual(baseline);
				expect.soft(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), route).toBe(true);
				expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);
				await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
				expect.soft(await page.evaluate(() => scrollY), route).toBe(0);
				await page.screenshot({ path: info.outputPath(`${route.split("/").at(-1)}.png`) });
			}
		});

for (const locale of ["ar-SA", "en-US"] as const)
	for (const width of [1440, 1780])
		test(`${locale} ${width} brand corner meets header in expanded and rail layouts`, async ({
			authPage: page,
		}, info) => {
			await page.setViewportSize({ width, height: 480 });
			await page.goto(`/dashboard/settings/account?locale=${locale}`);
			await expect(page.locator("main h1")).toBeVisible();
			for (const collapsed of [false, true]) {
				const sidebar = await page.locator("aside").boundingBox();
				if (!sidebar) throw new Error("Missing sidebar");
				const rail = sidebar.width < 100;
				if (rail !== collapsed) await page.locator('[data-slot="sidebar-toggle"]').click();
				await settleScreen(page);
				await page.locator("main").evaluate((main) => main.scrollTo(0, main.scrollHeight));
				await expect.poll(() => page.locator("main").evaluate((main) => main.scrollTop)).toBeGreaterThan(0);
				expect(
					await page.evaluate(() => ({
						scroll: scrollY,
						height: document.documentElement.scrollHeight,
						viewport: innerHeight,
					})),
				).toEqual({ scroll: 0, height: 480, viewport: 480 });
				const corner = await page.evaluate(() => {
					const brand = document.querySelector<HTMLElement>(".shell-brand-row");
					const header = document.querySelector<HTMLElement>(".shell-toolbar");
					const aside = document.querySelector<HTMLElement>("aside");
					const shell = document.querySelector(".dashboard-shell");
					if (!brand || !header || !aside || !shell) throw new Error("Missing shell corner");
					const b = brand.getBoundingClientRect();
					const h = header.getBoundingClientRect();
					const a = aside.getBoundingClientRect();
					const rtl = document.documentElement.dir === "rtl";
					return {
						brandBottom: b.bottom,
						inset: Number.parseFloat(getComputedStyle(aside).paddingInlineStart),
						headerBottom: h.bottom,
						headerStart: rtl ? h.right : h.left,
						brandStart: rtl ? b.right : b.left,
						brandEnd: rtl ? b.left : b.right,
						asideStart: rtl ? a.right : a.left,
						asideEnd: rtl ? a.left : a.right,
						lineStart: getComputedStyle(shell, "::before").insetInlineStart,
						lineEnd: getComputedStyle(shell, "::before").insetInlineEnd,
						brandBorder: getComputedStyle(brand).borderBottomColor,
						headerBorder: getComputedStyle(header).borderBottomColor,
						brandLine: getComputedStyle(brand).borderBottomWidth,
						headerLine: getComputedStyle(header).borderBottomWidth,
					};
				});
				expect(corner.headerStart).toBe(corner.asideEnd);
				expect(corner.brandBottom).toBe(corner.headerBottom);
				expect(Math.abs(corner.brandStart - corner.asideStart)).toBe(corner.inset);
				expect(Math.abs(corner.brandEnd - corner.asideEnd)).toBe(corner.inset + 1);
				expect(corner.lineStart).toBe("0px");
				expect(corner.lineEnd).toBe("0px");
				expect(corner.brandBorder).toBe(corner.headerBorder);
				expect(corner.brandLine).toBe(corner.headerLine);
				await page.screenshot({ path: info.outputPath(collapsed ? "corner-rail.png" : "corner-expanded.png") });
				const savedScroll = await page.locator("#main-content").evaluate((main) => main.scrollTop);
				await page.locator('aside a[href="/dashboard/career/information"]').click();
				await expect(page.locator('[data-slot="section-card"]')).toHaveCount(6);
				await expect.poll(() => page.locator("#main-content").evaluate((main) => main.scrollTop)).toBe(0);
				await page.goBack();
				await expect
					.poll(() =>
						page.locator("#main-content").evaluate((main, offset) => Math.abs(main.scrollTop - offset), savedScroll),
					)
					.toBeLessThanOrEqual(1);
			}
			await page.locator('a[href="#main-content"]').focus();
			await page.keyboard.press("Enter");
			await expect(page.locator("#main-content")).toBeFocused();
			expect(await page.evaluate(() => scrollY)).toBe(0);
			await page.setViewportSize({ width: 390, height: 900 });
			await settleScreen(page);
			await expect(page.locator(".shell-brand-row")).toHaveCount(0);
			await expect(page.locator(".shell-toolbar")).toHaveCSS("height", "64px");
			await page.screenshot({ path: info.outputPath("corner-mobile.png") });
		});

for (const locale of ["ar-SA", "en-US"] as const)
	for (const [width, height] of [
		[1440, 900],
		[1366, 768],
	] as const)
		test(`${locale} ${width}×${height} Documents keeps one outer scroll panel and fixed chrome`, async ({
			authPage: page,
		}) => {
			test.setTimeout(90_000);
			await page.setViewportSize({ width, height });
			const panel = page.locator('[data-slot="dashboard-scroll-panel"]');
			const docs = panel.locator('[data-slot="document-card"]');
			const create = panel.getByRole("button", { name: locale === "ar-SA" ? "جديد" : "New", exact: true });
			const documentGeometry = () =>
				page.evaluate(() => ({
					height: document.documentElement.scrollHeight,
					client: document.documentElement.clientHeight,
					width: document.documentElement.scrollWidth,
					scroll: scrollY,
				}));
			let contentWidth = 0;
			for (const count of [0, 1, 17]) {
				if (count === 1) await seedExistingResume(page, "Synthetic workspace CV", defaultResumeData);
				if (count === 17)
					for (let index = 1; index < count; index++)
						await seedExistingResume(page, `Synthetic workspace CV ${index}`, defaultResumeData);
				await page.goto(`/dashboard?locale=${locale}&view=grid`);
				await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar-SA" ? "rtl" : "ltr");
				await expect(docs).toHaveCount(count);
				await expect(create).toHaveCount(1);
				await expect(panel).toHaveAccessibleName(locale === "ar-SA" ? "محتوى مساحة العمل" : "Workspace content");
				await expect(panel).toHaveAttribute("data-scroll-mode", "reading");
				await settleScreen(page);
				const widthBeforeScroll = await panel
					.locator('[data-slot="dashboard-content"]')
					.evaluate((element) => element.clientWidth);
				if (count === 0) contentWidth = widthBeforeScroll;
				else expect(widthBeforeScroll).toBe(contentWidth);
				const header = await page.locator(".shell-toolbar").boundingBox();
				const sidebar = await page.locator('[data-slot="app-sidebar"]').boundingBox();
				expect(sidebar?.width).toBe(236);
				expect(await documentGeometry()).toEqual({ height, client: height, width, scroll: 0 });

				if (count <= 1) {
					await expect(create).toBeInViewport();
					expect(await panel.evaluate((element) => element.scrollHeight)).toBe(
						await panel.evaluate((element) => element.clientHeight),
					);
				} else {
					await panel.hover();
					await page.mouse.wheel(0, 560);
					await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
				}

				await panel.focus();
				await page.keyboard.press("End");
				if (count > 0) await expect(docs.last()).toBeInViewport();
				else await expect(create).toBeInViewport();
				expect(await documentGeometry()).toEqual({ height, client: height, width, scroll: 0 });
				expect(await page.locator(".shell-toolbar").boundingBox()).toEqual(header);
				expect(await page.locator('[data-slot="app-sidebar"]').boundingBox()).toEqual(sidebar);
				await page.keyboard.press("Home");
				await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBe(0);
				if (count > 0) await expect(panel.getByRole("searchbox")).toBeInViewport();
			}
		});
