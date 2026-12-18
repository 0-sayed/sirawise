import { copyMessage } from "../fixtures/copy";
import { capturedAuthLink } from "../fixtures/mail";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

test("public skip navigation reaches the page heading", async ({ page }) => {
	await page.goto("/help?locale=en-US");
	await settleScreen(page);
	await page.keyboard.press("Tab");
	await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page.locator("#main-content")).toBeFocused();
	await expect(page.locator("main")).toHaveCount(1);
});

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`landing menu moves keyboard focus to the chosen section ${locale}`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/?locale=${locale}`);
		await settleScreen(page);
		const menu = page.getByRole("button", { name: copyMessage("landing.navigation.menu", locale) });
		await menu.focus();
		await menu.press("Enter");
		const dialog = page.getByRole("dialog");
		await expect(dialog).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(menu).toBeFocused();
		await menu.press("Enter");
		await dialog.locator('a[href$="#faq"]').press("Enter");
		await expect(dialog).toBeHidden();
		await expect(page.locator("#faq")).toBeFocused();
		await expect(page.locator("#faq-title")).toBeInViewport();
	});

	test(`how it works moves keyboard focus to the steps ${locale}`, async ({ page }) => {
		await page.goto(`/?locale=${locale}`);
		await settleScreen(page);
		const link = page.locator("[data-landing-hero]").getByRole("link", {
			name: copyMessage("landing.navigation.howItWorks", locale),
			exact: true,
		});
		await link.focus();
		await page.keyboard.press("Enter");
		await expect(page.locator("#how-it-works")).toBeFocused();
		await expect(page.locator("#steps-title")).toBeInViewport();
	});

	for (const [width, height] of [
		[1440, 900],
		[1366, 768],
		[390, 844],
	]) {
		test(`pricing link lands on the free entry and paid status in ${locale} at ${width}px`, async ({ page }) => {
			await page.setViewportSize({ width, height });
			await page.goto(`/?locale=${locale}#pricing`);
			const pricing = page.getByRole("region", { name: copyMessage("landing.pricing.title", locale) });
			await expect(pricing).toHaveAttribute("id", "pricing");
			await expect(pricing).toBeInViewport();
			await expect(pricing).toBeFocused();
			for (const key of ["free.name", "free.pdf", "paid.name", "soon"] as const) {
				await expect(pricing).toContainText(copyMessage(`landing.pricing.${key}`, locale));
			}
			const free = pricing.getByRole("link");
			await expect(free).toHaveCount(1);
			await expect(free).toHaveAttribute("href", /^\/cv\/start\?/);
			const paid = pricing.locator("article").filter({ hasText: copyMessage("landing.pricing.paid.name", locale) });
			await expect(paid).toContainText(copyMessage("landing.pricing.soon", locale));
			await expect(paid.getByRole("link").or(paid.getByRole("button"))).toHaveCount(0);
			await expect(page.locator('a[href*="checkout"], a[href*="subscribe"]')).toHaveCount(0);
		});
	}

	for (const width of [1440, 390]) {
		test(`keeps both entry doors in view and sign-in reachable ${locale} ${width}`, async ({ page }) => {
			await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
			await page.goto(`/?locale=${locale}`);
			await settleScreen(page);
			const banner = page.getByRole("banner");
			const signIn = { name: locale === "ar-SA" ? "تسجيل الدخول" : "Sign in", exact: true };
			if (width === 390) {
				await banner.getByRole("button", { name: copyMessage("landing.navigation.menu", locale) }).click();
				await expect(page.getByRole("dialog").getByRole("link", signIn)).toBeInViewport();
				await page.keyboard.press("Escape");
			} else await expect(banner.getByRole("link", signIn)).toBeInViewport();
			const links = page.locator('[data-slot="cv-entry-actions"] a[href^="/cv/start"]');
			await expect(links).toHaveCount(2);
			await expect(links.nth(0)).toBeInViewport();
			await expect(links.nth(1)).toBeInViewport();
			await links.nth(1).click();
			await expect(page).toHaveURL((url) => url.pathname === "/auth/register");
			const registration = new URL(page.url());
			expect(registration.searchParams.get("locale")).toBe(locale);
			expect(registration.searchParams.get("callbackURL")).toBe(`/cv/start?cvIntent=improve&locale=${locale}`);
		});
	}
}
test("changing the interface updates the synthetic sample and preserves saved CV facts", async ({ authPage: page }) => {
	const created = await page.request.post("/api/openapi/resumes", {
		data: { name: "Independent language example", tags: [], withSampleData: true },
	});
	expect(created.ok()).toBe(true);
	const id = await created.json();
	const saved = async () => {
		const response = await page.request.get(`/api/openapi/resumes/${id}`);
		expect(response.ok()).toBe(true);
		const { data, updatedAt } = await response.json();
		expect(data).toBeDefined();
		return { data, updatedAt };
	};
	const before = await saved();
	const mutations: string[] = [];
	page.on("request", (request) => {
		// ORPC sends these read-only bootstrap queries via POST. Every other non-GET request remains a failure.
		const readOnlyQueries = ["/api/rpc/flags/get", "/api/rpc/resume/getRoot"];
		if (request.method() !== "GET" && !readOnlyQueries.includes(new URL(request.url()).pathname))
			mutations.push(request.url());
	});
	await page.goto("/?locale=ar-SA");
	await settleScreen(page);
	const sample = page.locator("[data-landing-sample]");
	await expect(sample).toHaveAttribute("dir", "rtl");
	await expect(sample).toContainText("عبدالإله الجبل");
	await page.getByRole("radio", { name: copyMessage("landing.example.english", "ar-SA") }).click();
	await expect(page.locator('[data-example-language="en"] [lang="en-US"][dir="ltr"]')).toContainText(
		"Abdulelah Aljabal",
	);
	await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
	expect(mutations).toEqual([]);
	await page.getByRole("banner").getByRole("button", { name: "تغيير الواجهة إلى الإنجليزية" }).click();
	await expect(sample).toHaveAttribute("dir", "ltr");
	await expect(sample).toContainText("Abdulelah Aljabal");
	expect(await saved()).toEqual(before);
});
test("landing logo runs once and stays static with reduced motion", async ({ page }) => {
	await page.goto("/?locale=en-US");
	await settleScreen(page);
	const logo = page.getByRole("banner").locator('[data-slot="brand-mark"]:visible');
	const before = await logo.getAttribute("class");
	await page.getByRole("banner").getByRole("link", { name: "Sirawise", exact: true }).hover();
	await page.getByRole("button", { name: "Switch interface to Arabic" }).click();
	await settleScreen(page);
	expect(await logo.getAttribute("class")).toBe(before);
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.reload();
	await settleScreen(page);
	expect(
		await page.evaluate(
			() =>
				document
					.getAnimations()
					.filter(
						(a) =>
							a.playState === "running" && (a.effect as KeyframeEffect)?.target?.closest?.('[data-slot="brand-mark"]'),
					).length,
		),
	).toBe(0);
});

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`free entry completes email verification through the existing account flow ${locale}`, async ({
		page,
		account,
	}) => {
		await page.goto(`/?locale=${locale}`);
		await settleScreen(page);
		await page
			.locator("main")
			.getByRole("link", { name: locale === "ar-SA" ? "أنشئ سيرة ذاتية جديدة" : "Create a new CV", exact: true })
			.first()
			.click();
		await expect(page).toHaveURL(/auth\/register/);
		expect(new URL(page.url()).searchParams.get("callbackURL")).toBe(`/cv/start?cvIntent=create&locale=${locale}`);
		expect(new URL(page.url()).searchParams.get("locale")).toBe(locale);
		for (const field of ["email", "password"] as const) await page.locator(`#register-${field}`).fill(account[field]);
		await page.getByRole("checkbox").check();
		await page.locator('button[type="submit"]').click();
		await expect(page).toHaveURL(/auth\/verify-email/);
		expect(await (await page.request.get("/api/auth/get-session")).json()).toBeNull();
		await page.goto(await capturedAuthLink(account.email, "verification"));
		await expect(page).toHaveURL(/auth\/login/);
		await page.locator('input[name="identifier"]').fill(account.email);
		await page.locator('input[name="password"]').fill(account.password);
		await page.locator('button[type="submit"]').click();
		await expect(page).toHaveURL(/cv\/start.*cvIntent=create/);
		await settleScreen(page);
		await expect(page.locator("html")).toHaveAttribute("lang", locale);
		const session = await (await page.request.get("/api/auth/get-session")).json();
		expect(session.user.emailVerified).toBe(true);
		expect(session.user.uiLocale).toBe(locale);
		await expect(page.locator("main")).toHaveCount(1);
	});
	test(`returning account reaches the workspace without overlapping shells ${locale}`, async ({ authPage: page }) => {
		await page.goto(`/?locale=${locale}`);
		await settleScreen(page);
		await page
			.getByRole("banner")
			.getByRole("link", { name: locale === "ar-SA" ? "افتح مساحة عملي" : "Open my workspace", exact: true })
			.click();
		await expect(page).toHaveURL(/dashboard/);
		await settleScreen(page);
		await expect(page.locator("main")).toHaveCount(1);
	});
}
test("unsafe callback stays on an internal destination", async ({ authPage: page, baseURL }) => {
	await page.goto("/auth/login?callbackURL=https%3A%2F%2Fhostile.example%2Faccount");
	await expect(page).toHaveURL(`${baseURL}/dashboard`);
});
test("expired account session returns through existing recovery", async ({ authPage: page, account, baseURL }) => {
	await page.goto("/dashboard/career/information?locale=en-US");
	await page.getByRole("button", { name: "Add skill", exact: true }).click();
	await page.locator('input[name="name"]').fill("Synthetic recovery skill");
	const response = await page.request.post("/api/auth/sign-out", {
		headers: { origin: baseURL ?? "http://localhost:3000" },
		data: {},
	});
	expect(response.status()).toBe(200);
	await page.getByRole("button", { name: "Review changes", exact: true }).click();
	await expect(page).toHaveURL(/auth\/login.*reason=sessionExpired/);
	await settleScreen(page);
	await expect(page.getByRole("status").getByRole("heading", { name: "Session expired", exact: true })).toBeVisible();
	await page.locator('input[name="identifier"]').fill(account.email);
	await page.locator('input[name="password"]').fill(account.password);
	await page.locator('button[type="submit"]').click();
	await expect(page).toHaveURL(/dashboard\/career\/information/);
	await expect(page.locator('input[name="name"]')).toHaveValue("Synthetic recovery skill");
});
