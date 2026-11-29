import type { Locator } from "@playwright/test";
import phosphor from "../fixtures/phosphor-regular.json";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

async function expectMarkBeforeWordmark(container: Locator, locale: string) {
	const mark = container.locator('img[src^="/master-cv/"]:visible');
	const wordmark = container.getByText(locale === "ar-SA" ? "سيراوايز" : "Sirawise", { exact: true });
	await expect(mark).toBeVisible();
	await expect(wordmark).toBeVisible();
	const markBox = await mark.boundingBox();
	const wordBox = await wordmark.boundingBox();
	if (!markBox || !wordBox) throw new Error("Brand lockup has no rendered boxes");
	expect(markBox.x + markBox.width).toBeLessThanOrEqual(wordBox.x);
}

async function expectGlyph(svg: Locator, name: keyof typeof phosphor.paths) {
	await expect(svg).toBeVisible();
	expect(await svg.locator("path").evaluateAll((paths) => paths.map((path) => path.getAttribute("d")))).toEqual(
		phosphor.paths[name],
	);
}

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`career section and shell glyphs match the regular master in ${locale}`, async ({ authPage: page, baseURL }) => {
		await page.context().addCookies([{ name: "locale", value: locale, url: baseURL ?? "http://localhost:3000" }]);
		await page.setViewportSize({ width: 1440, height: 1024 });
		await page.goto("/dashboard/career/information");
		const names =
			locale === "ar-SA"
				? ["الخبرة المهنية", "التعليم", "المهارات", "اللغات", "الشهادات"]
				: ["Experience", "Education", "Skills", "Languages", "Certificates"];
		const glyphs = ["briefcase", "graduation-cap", "star", "translate", "certificate"] as const;
		for (const [index, name] of names.entries()) {
			const svg = page.getByRole("heading", { name, exact: true }).locator("..").locator("svg");
			const glyph = glyphs[index];
			if (!glyph) throw new Error(`Missing glyph expectation for ${name}`);
			await expectGlyph(svg, glyph);
		}
	});

	test(`sidebar and mobile navigation use regular master glyphs in ${locale}`, async ({ authPage: page, baseURL }) => {
		await page.context().addCookies([{ name: "locale", value: locale, url: baseURL ?? "http://localhost:3000" }]);
		await page.setViewportSize({ width: 1440, height: 1024 });
		for (const path of ["/dashboard", "/dashboard/career/information"]) {
			await page.goto(path);
			const sidebar = page.getByRole("complementary");
			for (const [href, name] of [
				["/dashboard", "files"],
				["/dashboard/career/information", "user"],
				["/dashboard/applications", "briefcase"],
				["/dashboard/trash", "trash"],
			] as const) {
				if (href === "/dashboard/career/information") {
					const ring = sidebar.locator(`a[href="${href}"]`).getByRole("progressbar");
					await expect(ring).toHaveAttribute("aria-valuenow", "0");
					await expect(ring.locator("svg circle")).toHaveCount(2);
				} else await expectGlyph(sidebar.locator(`a[href="${href}"] svg`), name);
			}
			await page.locator('header [data-slot="header-account"]').click();
			await expectGlyph(
				page.getByRole("menuitem", { name: locale === "ar-SA" ? "الإعدادات" : "Settings", exact: true }).locator("svg"),
				"gear-six",
			);
			await page.keyboard.press("Escape");
		}
		await page.setViewportSize({ width: 390, height: 844 });
		await page.reload();
		for (const [href, name] of [
			["/dashboard", "files"],
			["/dashboard/career/information", "user"],
			["/dashboard/applications", "briefcase"],
			["/dashboard/trash", "trash"],
		] as const) {
			const item = page.getByRole("navigation").locator(`a[href="${href}"]`);
			if (href === "/dashboard/career/information") {
				await expect(item.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
				await expect(item.locator("svg circle")).toHaveCount(2);
			} else await expectGlyph(item.locator("svg"), name);
		}
		await page
			.getByRole("banner")
			.getByRole("button", { name: locale === "ar-SA" ? "الحساب" : "Account", exact: true })
			.click();
		await expectGlyph(
			page.getByRole("menuitem", { name: locale === "ar-SA" ? "الإعدادات" : "Settings", exact: true }).locator("svg"),
			"gear-six",
		);
	});
}

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`brand lockups keep the mark physically left in ${locale}`, async ({ page, authPage, baseURL }) => {
		const cookie = { name: "locale", value: locale, url: baseURL ?? "http://localhost:3000" };
		await page.context().addCookies([cookie]);
		await authPage.context().addCookies([cookie]);
		for (const width of [1440, 390]) {
			await page.setViewportSize({ width, height: 1024 });
			await page.goto("/auth/login");
			await settleScreen(page);
			await expectMarkBeforeWordmark(page.locator("header"), locale);
		}
		await authPage.setViewportSize({ width: 1440, height: 1024 });
		await authPage.goto("/dashboard");
		await settleScreen(authPage);
		await expectMarkBeforeWordmark(authPage.getByRole("complementary").getByRole("link").first(), locale);
	});

	test(`document titles truncate in their own direction in ${locale}`, async ({ authPage: page, baseURL }) => {
		const ar = locale === "ar-SA";
		const title = (
			ar
				? "Software engineer — Example 3 — long synthetic document title for independent content direction"
				: "مهندسة برمجيات — مثال تجريبي طويل لاختبار اتجاه عنوان المستند بصورة مستقلة عن لغة الواجهة"
		).padEnd(100, ar ? "x" : "م");
		const created = await page.request.post("/api/openapi/resumes", {
			data: { name: title, tags: [], withSampleData: false },
		});
		expect(created.ok()).toBe(true);
		await page.context().addCookies([{ name: "locale", value: locale, url: baseURL ?? "http://localhost:3000" }]);
		for (const width of [1440, 390]) {
			await page.setViewportSize({ width, height: 1024 });
			await page.goto("/dashboard");
			const titleHeading = page.getByRole("heading", { name: title, exact: true });
			await expect(titleHeading).toBeVisible();
			const heading = titleHeading.getByRole("link", { name: title, exact: true });
			await expect(heading).toHaveCSS("direction", ar ? "ltr" : "rtl");
			await expect(heading).toHaveCSS("-webkit-line-clamp", "2");
			const geometry = await heading.evaluate((element) => {
				const text = element.firstChild;
				if (!text) throw new Error("Document title has no text");
				const range = document.createRange();
				range.setStart(text, 0);
				range.setEnd(text, 1);
				const first = range.getBoundingClientRect();
				const box = element.getBoundingClientRect();
				return {
					overflow: element.scrollHeight > element.clientHeight,
					firstLeft: first.left,
					firstRight: first.right,
					left: box.left,
					right: box.right,
				};
			});
			expect(geometry.overflow).toBe(true);
			expect(geometry.firstLeft).toBeGreaterThanOrEqual(geometry.left - 1);
			expect(geometry.firstRight).toBeLessThanOrEqual(geometry.right + 1);
		}
	});

	test(`welcome shows the current three-step journey in ${locale}`, async ({ authPage: page, baseURL }) => {
		await page.context().addCookies([{ name: "locale", value: locale, url: baseURL ?? "http://localhost:3000" }]);
		await page.goto("/dashboard/welcome");
		const titles =
			locale === "ar-SA"
				? ["اجمع خبرتك", "راجع كل معلومة", "نزّل سيرتك"]
				: ["Gather your experience", "Review every detail", "Download your CV"];
		const card = page.locator('[data-slot="section-card"]');
		await expect(card).toBeVisible();
		const primary = card.getByRole("link", { name: locale === "ar-SA" ? "أنشئ سيرة ذاتية جديدة" : "Create a new CV" });
		await expect(
			card.getByRole("link", { name: locale === "ar-SA" ? "حسّن سيرتي الذاتية الحالية" : "Improve my existing CV" }),
		).toHaveAttribute("href", /cvIntent=improve/);
		await expect(primary).toBeVisible();
		await expect(card.locator("ol > li")).toHaveCount(3);
		const order = await card.evaluate((section) => {
			const children = [...section.children];
			return {
				primary: children.findIndex((element) => element.matches('[data-slot="cv-entry-actions"]')),
				steps: children.findIndex((element) => element.matches("ol")),
			};
		});
		expect(order.primary).toBeGreaterThanOrEqual(0);
		expect(order.steps).toBeGreaterThan(order.primary);
		for (const title of titles) await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
		await expect(card.locator('[data-slot="alert"]')).toBeVisible();
	});
}

test("Arabic login actions use the indexed S14 copy", async ({ page, baseURL }) => {
	await page.context().addCookies([{ name: "locale", value: "ar-SA", url: baseURL ?? "http://localhost:3000" }]);
	await page.goto("/auth/login");
	await expect.soft(page.locator('button[type="submit"]')).toHaveText("تسجيل الدخول");
	await expect(page.locator('a[href="/auth/forgot-password"]')).toHaveText("نسيت كلمة المرور؟");
});

test("Arabic desktop career heading and document tab use their indexed copy", async ({ authPage: page, baseURL }) => {
	await page.context().addCookies([{ name: "locale", value: "ar-SA", url: baseURL ?? "http://localhost:3000" }]);
	await page.setViewportSize({ width: 1440, height: 1024 });
	await page.goto("/dashboard/career/information");
	await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("المعلومات المهنية");
	const created = await page.request.post("/api/openapi/resumes", {
		data: { name: "Synthetic copy binding check", tags: [], withSampleData: false },
	});
	expect(created.ok()).toBe(true);
	await page.goto("/dashboard");
	await expect(page.getByRole("tab", { name: /خطابات التقديم/ })).toBeVisible();
});
