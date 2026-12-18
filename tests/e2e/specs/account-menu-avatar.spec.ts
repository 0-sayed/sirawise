import { seedAccountPortrait } from "../fixtures/account-portrait";
import { createSampleResumeFromDashboard } from "../fixtures/resume";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

test("resolved identity keeps the header account painted while live session refresh is held", async ({
	authPage: page,
	baseURL,
}) => {
	if (!baseURL) throw new Error("Browser baseURL missing");
	await expect(
		await page.request.post("/api/auth/update-user", {
			headers: { origin: baseURL },
			data: { name: "سارة العتيبي" },
		}),
	).toBeOK();
	await page.addInitScript(() => {
		const states: boolean[] = [];
		(globalThis as typeof globalThis & { firstAccountFrames: boolean[] }).firstAccountFrames = states;
		const sample = () => {
			const header = document.querySelector(".shell-toolbar");
			if (header) states.push(!!header.querySelector('[data-slot="header-account"] [data-slot="avatar"]'));
			requestAnimationFrame(sample);
		};
		requestAnimationFrame(sample);
	});
	for (const width of [1440, 768]) {
		await page.goto("about:blank");
		let reads = 0;
		let release = () => {};
		const refresh = new Promise<void>((resolve) => {
			release = resolve;
		});
		await page.route("**/api/auth/get-session**", async (route) => {
			if (++reads > 1) await refresh;
			await route.continue();
		});
		try {
			await page.setViewportSize({ width, height: 900 });
			await page.goto("/dashboard");
			await expect.poll(() => reads).toBeGreaterThan(1);
			const account = page.locator('header [data-slot="header-account"]');
			await expect(account).toBeVisible();
			await expect(account.locator('[data-slot="avatar-fallback"]')).toHaveText("س ع");
			const frames = await page.evaluate(
				() => (globalThis as typeof globalThis & { firstAccountFrames: boolean[] }).firstAccountFrames,
			);
			expect(frames.length).toBeGreaterThan(0);
			expect(frames.every(Boolean), "Header account present from the first shell frame").toBe(true);
		} finally {
			release();
			await page.unrouteAll({ behavior: "wait" });
		}
	}
});

for (const locale of ["ar-SA", "en-US"] as const) {
	for (const theme of ["light", "dark"] as const) {
		test(`${locale} ${theme} account menu has identity and six account actions; preferences stay reachable in every layout`, async ({
			authPage: page,
			baseURL,
		}) => {
			if (!baseURL) throw new Error("Browser baseURL missing");
			await expect(
				await page.request.post("/api/auth/update-user", {
					headers: { origin: baseURL },
					data: { uiLocale: locale },
				}),
			).toBeOK();
			await page.context().addCookies([
				{ name: "locale", value: locale, url: baseURL },
				{ name: "theme", value: theme, url: baseURL },
			]);
			for (const width of [1440, 768, 390]) {
				await page.setViewportSize({ width, height: 1024 });
				for (const path of [
					"/dashboard",
					"/dashboard/career/information",
					"/dashboard/applications",
					"/dashboard/settings",
				]) {
					await page.goto(path);
					await settleScreen(page);
					await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar-SA" ? "rtl" : "ltr");
					const account = page.locator('header [data-slot="header-account"]');
					await expect(account).toBeVisible();
					await expect(account).toHaveCount(1);
					await expect(page.locator('header button[data-size="language"]')).toHaveCount(1);
					const controls = page.locator('[data-slot="dashboard-header-controls"]');
					await expect(
						controls.getByRole("button", { name: locale === "ar-SA" ? "مختبر المظهر" : "Style lab", exact: true }),
					).toHaveCount(0);
					const hasTheme = width !== 390 || (path !== "/dashboard" && path !== "/dashboard/career/information");
					await expect(controls.getByRole("button")).toHaveCount(hasTheme ? 3 : 2);
					{
						await account.click();
						await expect(page.getByRole("menuitem")).toHaveCount(6);
						await expect(page.getByRole("menuitem")).toHaveText(
							locale === "ar-SA"
								? ["الإعدادات", "مختبر المظهر", "المساعدة", "دليل المراجعة", "اللغة", "تسجيل الخروج"]
								: ["Settings", "Style lab", "Help", "Review guide", "Language", "Sign out"],
						);
						if (path === "/dashboard") {
							const menu = page.getByRole("menu");
							const identity = menu.locator('[data-slot="dropdown-menu-label"] bdi');
							const appearance = menu.getByRole("radiogroup");
							await expect(identity).toHaveCount(2);
							await expect(appearance.getByRole("radio")).toHaveCount(3);
							await expect
								.poll(() =>
									menu.evaluate((popup) => {
										const isRtl = getComputedStyle(popup).direction === "rtl";
										const start = (rect: DOMRect) => (isRtl ? rect.right : rect.left);
										const textStart = (element: Element) => {
											const range = document.createRange();
											range.selectNodeContents(element);
											const textEdge = start(range.getBoundingClientRect());
											const boxEdge = start(element.getBoundingClientRect());
											return isRtl ? Math.min(textEdge, boxEdge) : Math.max(textEdge, boxEdge);
										};
										const [name, email] = popup.querySelectorAll('[data-slot="dropdown-menu-label"] bdi');
										const [, appearanceLabel] = popup.querySelectorAll('[data-slot="dropdown-menu-label"]');
										const items = Array.from(popup.querySelectorAll('[role="menuitem"]'), (item) => {
											const icon = item.querySelector('[data-slot="icon"]');
											const label = Array.from(item.childNodes).find(
												(node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
											);
											if (!icon || !label) throw new Error("Account menu item icon or label is missing");
											const range = document.createRange();
											range.selectNodeContents(label);
											return { icon: icon.getBoundingClientRect(), label: start(range.getBoundingClientRect()) };
										});
										const [firstItem] = items;
										const control = popup.querySelector('[role="radiogroup"]');
										if (!name || !email || !appearanceLabel || !firstItem || !control) {
											throw new Error("Account menu alignment anchors are missing");
										}
										const itemStart = start(firstItem.icon);
										return {
											name: Math.round(textStart(name) - itemStart),
											email: Math.round(textStart(email) - itemStart),
											appearanceLabel: Math.round(textStart(appearanceLabel) - itemStart),
											appearanceControl: Math.round(start(control.getBoundingClientRect()) - itemStart),
											itemIconStarts: items.map(({ icon }) => Math.round(start(icon) - itemStart)),
											itemIconWidths: items.map(({ icon }) => Math.round(icon.width - firstItem.icon.width)),
											itemLabelStarts: items.map(({ label }) => Math.round(label - firstItem.label)),
										};
									}),
								)
								.toEqual({
									name: 0,
									email: 0,
									appearanceLabel: 0,
									appearanceControl: 0,
									itemIconStarts: [0, 0, 0, 0, 0, 0],
									itemIconWidths: [0, 0, 0, 0, 0, 0],
									itemLabelStarts: [0, 0, 0, 0, 0, 0],
								});
							await expect(identity.nth(0)).toHaveAttribute("dir", "auto");
							await expect(identity.nth(1)).toHaveAttribute("dir", "auto");
							await expect(appearance).not.toHaveAttribute("data-icon-only", "true");
						}
						await page.keyboard.press("Escape");
						await expect(account).toBeFocused();
					}
				}
				await page.keyboard.press("ControlOrMeta+k");
				const palette = page.getByRole("dialog");
				await expect(
					palette.getByRole("option", {
						name: locale === "ar-SA" ? "غيّر المظهر إلى" : "Change theme to",
						exact: true,
					}),
				).toBeVisible();
				await expect(
					palette.getByRole("option", {
						name: locale === "ar-SA" ? "غيّر اللغة إلى" : "Change language to",
						exact: true,
					}),
				).toBeVisible();
				await expect(palette.locator('[data-value="navigation.settings"]')).toBeVisible();
				await page.keyboard.press("Escape");
				if (width === 390) {
					await page.locator('header [data-slot="header-account"]').click();
					await page.getByRole("menuitem", { name: locale === "ar-SA" ? "الإعدادات" : "Settings", exact: true }).click();
					const preferences = page.locator('a[href="/dashboard/settings/preferences"]').filter({ visible: true });
					await expect(preferences).toHaveCount(1);
					await preferences.click();
					await expect(page.getByRole("menu")).toBeHidden();
					await expect(
						page
							.getByRole("radiogroup", { name: locale === "ar-SA" ? "المظهر" : "Theme", exact: true })
							.getByRole("radio", { name: locale === "ar-SA" ? "فاتح" : "Light", exact: true }),
					).toBeVisible();
					await expect(
						page.getByRole("combobox", {
							name: locale === "ar-SA" ? "لغة الواجهة" : "Interface language",
							exact: true,
						}),
					).toBeVisible();
				}
			}
		});

		test(`${locale} ${theme} avatars never display pending or failed image text`, async ({
			authPage: page,
			baseURL,
		}) => {
			if (!baseURL) throw new Error("Browser baseURL missing");
			await expect(
				await page.request.post("/api/auth/update-user", {
					headers: { origin: baseURL },
					data: { uiLocale: locale },
				}),
			).toBeOK();
			await page.context().addCookies([
				{ name: "locale", value: locale, url: baseURL },
				{ name: "theme", value: theme, url: baseURL },
			]);
			const src = `${baseURL}/e2e-pending-account-portrait.svg`;
			let release: () => void = () => {};
			const pending = new Promise<void>((resolve) => {
				release = resolve;
			});
			await page.route(src, async (route) => {
				await pending;
				await route.fulfill({ status: 404, body: "Not an image" });
			});
			await expect(
				await page.request.post("/api/auth/update-user", {
					headers: { origin: baseURL },
					data: { name: "سارة العتيبي" },
				}),
			).toBeOK();
			await seedAccountPortrait(page, src);
			try {
				for (const width of [1440, 768, 390]) {
					await page.setViewportSize({ width, height: 1024 });
					for (const path of ["/dashboard/settings", "/dashboard/settings/account"]) {
						await page.goto(path, { waitUntil: "domcontentloaded" });
						const avatars = page.locator('[data-slot="avatar"]').filter({ visible: true });
						await expect(avatars).not.toHaveCount(0);
						for (const avatar of await avatars.all()) {
							await expect(avatar).toHaveText("س ع");
							await expect(avatar.locator('[data-slot="avatar-fallback"]')).toBeVisible();
							await expect(avatar.locator("img")).toBeHidden();
						}
					}
				}
			} finally {
				release();
			}
			for (const avatar of await page.locator('[data-slot="avatar"]').filter({ visible: true }).all()) {
				await expect(avatar).toHaveText("س ع");
				await expect(avatar.locator("img")).toHaveCount(0);
			}
			await expect(await page.request.patch("/api/openapi/auth/profile", { data: { image: null } })).toBeOK();
			await page.reload();
			for (const avatar of await page.locator('[data-slot="avatar"]').filter({ visible: true }).all()) {
				await expect(avatar).toHaveText("س ع");
				await expect(avatar.locator('[data-slot="avatar-fallback"]')).toBeVisible();
				await expect(avatar.locator("img")).toHaveCount(0);
			}
		});
	}
}

test("editor portrait previews use the same safe image fallback", async ({ authPage: page }, info) => {
	await page.route(/\/photos\/sample-woman\.(?:jpg|webp)$/u, (route) =>
		route.fulfill({ status: 404, body: "Missing" }),
	);
	await page.setViewportSize({ width: 1440, height: 1024 });
	await createSampleResumeFromDashboard(page, info);
	const photo = page.locator("#sidebar-picture");
	await expect(photo).toBeVisible();
	await expect(photo.locator("img")).toBeHidden();
	await expect(photo.locator('[data-slot="avatar-fallback"]')).toBeVisible();
	await photo.getByRole("button", { name: "Edit", exact: true }).click();
	const preview = page.getByRole("button", { name: "Delete picture", exact: true });
	await expect(preview).toBeVisible();
	await expect(preview.locator("img")).toBeHidden();
	await expect(preview.locator('[data-slot="avatar-fallback"]')).toBeVisible();
});
