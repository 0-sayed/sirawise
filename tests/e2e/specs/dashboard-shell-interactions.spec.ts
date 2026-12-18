import { seedAccountPortrait } from "../fixtures/account-portrait";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`${locale} removing a loaded screenshot portrait restores initials everywhere`, async ({
		authPage: page,
		baseURL,
	}) => {
		if (!baseURL) throw new Error("Browser baseURL missing");
		const src = `${baseURL}/e2e-settings-capture.svg`;
		await page.route(src, (route) =>
			route.fulfill({
				contentType: "image/svg+xml",
				body: '<svg xmlns="http://www.w3.org/2000/svg" width="339" height="91"><rect width="339" height="91" fill="white"/><text x="20" y="45">الحساب — التفضيلات</text></svg>',
			}),
		);
		await expect(
			await page.request.post("/api/auth/update-user", {
				headers: { origin: baseURL },
				data: { uiLocale: locale, name: "سارة العتيبي" },
			}),
		).toBeOK();
		await seedAccountPortrait(page, src);
		await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
		await page.setViewportSize({ width: 1920, height: 1024 });
		await page.goto("/dashboard/settings/account");
		await settleScreen(page);
		await expect
			.poll(() =>
				page
					.locator('header [data-slot="header-account"] [data-slot="avatar-image"]')
					.evaluate((img: HTMLImageElement) => img.naturalWidth),
			)
			.toBe(339);
		await expect(page.locator('header [data-slot="header-account"] [data-slot="avatar-fallback"]')).toBeHidden();
		await page.getByRole("button", { name: locale === "ar-SA" ? "إزالة" : "Remove", exact: true }).click();
		for (const avatar of await page.locator('[data-slot="avatar"]').filter({ visible: true }).all()) {
			await expect(avatar).toHaveText("س ع");
			await expect(avatar.locator("img")).toHaveCount(0);
		}
		await page.reload();
		await page.locator('[data-slot="sidebar-toggle"]').click();
		await expect(page.locator('header [data-slot="header-account"] [data-slot="avatar-fallback"]')).toHaveText("س ع");
	});

	test(`${locale} sidebar rows stay stationary and header controls form one group`, async ({
		authPage: page,
		baseURL,
	}) => {
		test.setTimeout(60_000);
		if (!baseURL) throw new Error("Browser baseURL missing");
		await expect(
			await page.request.post("/api/auth/update-user", {
				headers: { origin: baseURL },
				data: { uiLocale: locale, name: "سارة العتيبي" },
			}),
		).toBeOK();
		await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
		await expect(
			await page.request.post("/api/openapi/resumes", {
				data: { name: "Count guard", tags: [], withSampleData: false },
			}),
		).toBeOK();
		await page.goto("/dashboard");
		const documentsLink = page.locator('aside a[href="/dashboard"]');
		await expect(documentsLink.locator('[data-slot="sidebar-count-badge"]')).toHaveText("1");
		expect(
			await documentsLink
				.locator('[data-slot="sidebar-count-badge"]')
				.evaluate((el) => getComputedStyle(el).backgroundColor),
		).not.toBe(await documentsLink.evaluate((el) => getComputedStyle(el).backgroundColor));
		await expect(page.locator('[data-slot="tabs-count"]').first()).toHaveCSS("font-variant-numeric", "tabular-nums");
		expect(
			await page
				.locator('[data-slot="tabs-count"]')
				.first()
				.evaluate((el) => getComputedStyle(el).backgroundColor),
		).not.toBe("rgba(0, 0, 0, 0)");
		for (const width of [1440, 1920]) {
			await page.setViewportSize({ width, height: 1024 });
			await settleScreen(page);
			const measure = () =>
				page.locator("aside").evaluate((aside) =>
					[...aside.querySelectorAll("nav a")].map((el) => ({
						key: el.getAttribute("href") ?? "account",
						y: el.getBoundingClientRect().y,
						height: el.getBoundingClientRect().height,
					})),
				);
			const expanded = await measure();
			const toggle = page.locator('[data-slot="sidebar-toggle"]');
			const header = page.locator('[data-slot="dashboard-header-content"]');
			for (let state = 0; state < 2; state++) {
				const sidebar = await page.locator("aside").boundingBox();
				const box = await toggle.boundingBox();
				if (!sidebar || !box) throw new Error("Sidebar missing");
				expect(Math.abs(box.y + box.height / 2 - sidebar.y - 32)).toBeLessThanOrEqual(1);
				await expect(page.locator('header [data-slot="header-account"] [data-slot="avatar-fallback"]')).toHaveText(
					"س ع",
				);
				const search = await header.locator('[data-slot="shell-search"]').boundingBox();
				expect(search?.width).toBe(640);
				const controls = header.locator('[data-slot="dashboard-header-controls"] button');
				await expect(controls).toHaveCount(3);
				const readTreatments = () =>
					controls.evaluateAll((buttons) =>
						buttons.map((button) => {
							const s = getComputedStyle(button);
							const bounds = button.getBoundingClientRect();
							return {
								height: bounds.height,
								y: bounds.y,
								background: s.backgroundColor,
								border: s.borderColor,
								radius: s.borderRadius,
							};
						}),
					);
				const treatments = await readTreatments();
				expect(treatments[0]).toEqual(treatments[1]);
				expect(treatments[2]).toMatchObject({
					height: treatments[0].height,
					y: treatments[0].y,
					radius: treatments[0].radius,
				});
				await header.locator('[data-slot="header-account"]').click();
				await expect(page.getByRole("menuitem", { name: /Style lab|مختبر/u })).toBeVisible();
				await page.keyboard.press("Escape");
				if (state === 0) {
					const theme = header.locator('[data-slot="theme-toggle"]');
					await theme.click();
					await page.mouse.move(0, 0);
					await settleScreen(page);
					const alternate = await readTreatments();
					expect(alternate[0]).toEqual(alternate[1]);
					expect(alternate[2]).toMatchObject({
						height: alternate[0].height,
						y: alternate[0].y,
						radius: alternate[0].radius,
					});
					await theme.click();
					await page.mouse.move(0, 0);
					await settleScreen(page);
				}
				await page.evaluate(() => {
					const frames: { key: string; y: number; height: number }[][] = [];
					let running = true;
					const sample = () => {
						const aside = document.querySelector("aside");
						if (aside)
							frames.push(
								[...aside.querySelectorAll("nav a")].map((el) => ({
									key: el.getAttribute("href") ?? "account",
									y: el.getBoundingClientRect().y,
									height: el.getBoundingClientRect().height,
								})),
							);
						if (running) requestAnimationFrame(sample);
					};
					requestAnimationFrame(sample);
					(globalThis as typeof globalThis & { stopSidebarFrames: () => typeof frames }).stopSidebarFrames = () => {
						running = false;
						return frames;
					};
				});
				await toggle.click();
				await settleScreen(page);
				await page.waitForTimeout(100);
				const frames = await page.evaluate(() =>
					(
						globalThis as typeof globalThis & {
							stopSidebarFrames: () => { key: string; y: number; height: number }[][];
						}
					).stopSidebarFrames(),
				);
				expect(frames.length).toBeGreaterThan(1);
				for (const frame of frames) expect(frame).toEqual(expanded);
				if (state === 0) expect(await measure()).toEqual(expanded);
			}
			await page.locator('header [data-slot="header-account"]').click();
			await expect(page.getByRole("menu")).toContainText("سارة العتيبي");
			await expect(page.getByRole("menu")).toContainText(/@/);
			await expect(page.getByRole("menuitem")).toHaveCount(6);
			await expect(
				page.getByRole("menuitem", { name: locale === "ar-SA" ? "الإعدادات" : "Settings", exact: true }),
			).toHaveAttribute("href", "/dashboard/settings");
			await page.keyboard.press("Escape");
		}
		await page.goto("/dashboard/settings/account");
		const signOut = page
			.locator('[data-slot="settings-row-action"]')
			.getByRole("button", { name: locale === "ar-SA" ? "تسجيل الخروج" : "Sign out", exact: true });
		await expect(signOut).toBeVisible();
		const actions = await page.locator('[data-slot="settings-row-action"]').evaluateAll((els) =>
			els.map((el) => {
				const r = el.getBoundingClientRect();
				return document.dir === "rtl" ? r.left : r.right;
			}),
		);
		expect(Math.max(...actions) - Math.min(...actions)).toBeLessThanOrEqual(1);
	});

	test(`${locale} document choices describe PDF review and manual creation`, async ({ authPage: page, baseURL }) => {
		if (!baseURL) throw new Error("Browser baseURL missing");
		await expect(
			await page.request.post("/api/auth/update-user", { headers: { origin: baseURL }, data: { uiLocale: locale } }),
		).toBeOK();
		await page.context().addCookies([{ name: "locale", value: locale, url: baseURL }]);
		await page.setViewportSize({ width: 1440, height: 1024 });
		await page.goto("/dashboard");
		await settleScreen(page);
		// D36 (P4): The sidebar opens Start. The N shortcut still opens the document dialog.
		await page.keyboard.press("n");
		const dialog = page.getByRole("dialog");
		await expect(dialog).toBeVisible();
		const upload = dialog.getByRole("button", {
			name: locale === "ar-SA" ? /^رفع سيرة ذاتية موجودة/ : /^Upload an existing CV/,
		});
		const blank = dialog.getByRole("button", {
			name: locale === "ar-SA" ? /^الكتابة من الصفر/ : /^Write from scratch/,
		});
		for (const choice of [upload, blank]) {
			await expect(choice).toBeVisible();
			const title = choice.locator('[data-slot="action-choice-title"]');
			expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
		}
		await expect(dialog.getByRole("radio")).toHaveCount(2);
		await expect(
			dialog.getByRole("button", { name: locale === "ar-SA" ? "إغلاق" : "Close", exact: true }),
		).toBeVisible();
	});
}

for (const width of [1440, 900, 390]) {
	test(`only the active dashboard destination is current at ${width}`, async ({ authPage: page }) => {
		await page.setViewportSize({ width, height: 900 });
		for (const [path, destination] of [
			["/dashboard?type=resume", "/dashboard"],
			["/dashboard/applications", "/dashboard/applications"],
			["/dashboard/career/information", "/dashboard/career/information"],
			["/dashboard/trash", "/dashboard/trash"],
			["/dashboard/settings/preferences", null],
		] as const) {
			await page.goto(path);
			const current = page
				.locator(
					'aside nav a[aria-current="page"], [data-slot="app-bottom-nav"] a[aria-current="page"], [data-slot="header-account"][aria-current="page"]',
				)
				.filter({ visible: true });
			await expect(current).toHaveCount(1);
			if (destination) await expect(current).toHaveAttribute("href", new RegExp(`^${destination}(?:[/?#]|$)`));
			else await expect(current).toHaveAttribute("data-slot", "header-account");
		}
	});
}

for (const path of [
	"/dashboard/this-page-does-not-exist",
	"/a/b/c",
	"/synthetic-missing-user/missing-cv",
	"/templates/not-a-real-template.pdf",
]) {
	test(`signed-in missing page recovery at ${path}`, async ({ authPage: page }) => {
		const response = await page.goto(path);
		if (path === "/a/b/c") {
			expect(response?.status()).toBe(404);
			expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
			await page.goto("/dashboard");
			await page.evaluate((to) => {
				window.history.pushState(null, "", to);
				window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
			}, path);
			await expect(page).toHaveURL(/\/a\/b\/c$/u);
		}
		await expect(page.getByRole("heading", { name: /Page not found|لم نجد الصفحة/ })).toBeVisible();
		await expect(page.locator('[data-slot="header-account"]')).toBeVisible();
		await expect(page.getByRole("link", { name: /Back to my documents|العودة إلى مستنداتي/ })).toBeVisible();
	});
}

test("shows unavailable career tools inside the workspace", async ({ authPage: page }) => {
	await page.goto("/dashboard/career");
	await expect(page.getByRole("heading", { name: /Not available|غير متاح/ })).toBeVisible();
	await expect(page.locator('[data-slot="header-account"]')).toBeVisible();
});
