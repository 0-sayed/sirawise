import type { Page } from "@playwright/test";
import { join } from "node:path";
import { capturedAuthLink } from "../fixtures/mail";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

const providerList = "**/api/rpc/auth/providers/list**";

async function capture(page: Page, name: string, locale: string, width: number) {
	await settleScreen(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	const folder = process.env.E2E_PUBLIC_EVIDENCE_DIR;
	if (folder) await page.screenshot({ path: join(folder, `${locale}-${width}-${name}.png`), animations: "disabled" });
}

for (const locale of ["en-US", "ar-SA"] as const) {
	for (const width of [1440, 390]) {
		test(`onboarding surfaces in ${locale} at ${width}px`, async ({ page, authPage, account }) => {
			const ar = locale === "ar-SA";
			const create = ar ? "أنشئ سيرة ذاتية جديدة" : "Create a new CV";
			const improve = ar ? "حسّن سيرتي الذاتية الحالية" : "Improve my existing CV";
			const google = ar ? "المتابعة عبر Google" : "Continue with Google";
			const callbackURL = `/cv/start?cvIntent=improve&locale=${locale}`;
			const upload = ar ? "ارفع السيرة" : "Upload CV";
			const direction = ar ? "rtl" : "ltr";
			for (const current of [page, authPage]) {
				await current.emulateMedia({ reducedMotion: "reduce" });
				await current.setViewportSize({ width, height: 900 });
			}

			await page.goto(`/?locale=${locale}`);
			await capture(page, "landing", locale, width);
			const heroActions = page.locator('[data-landing-hero] [data-slot="cv-entry-actions"]');
			// D36 (P9): The landing upload card names the file action. Welcome keeps the improve choice.
			const improveLink = heroActions.getByRole("link", { name: upload, exact: true });
			const createLink = heroActions.getByRole("link", { name: create, exact: true });
			await expect(improveLink).toBeVisible();
			await expect(createLink).toHaveAttribute("href", /cvIntent=create/);
			const a = await heroActions
				.getByRole("heading", { name: ar ? "ابدأ من الصفر" : "Start from scratch" })
				.boundingBox();
			const b = await heroActions
				.getByRole("heading", { name: ar ? "رفع سيرة ذاتية موجودة" : "Upload an existing CV" })
				.boundingBox();
			if (!a || !b) throw new Error("Hero choice geometry unavailable");
			if (width === 390) expect(a.y + a.height).toBeLessThanOrEqual(b.y);
			else {
				expect(a.y).toBe(b.y);
				expect(ar ? a.x > b.x : a.x < b.x).toBe(true);
			}
			await improveLink.click();
			await expect(page).toHaveURL(/cv\/start/);
			await page.getByRole("button", { name: upload, exact: true }).click();
			await expect(page).toHaveURL(/\/auth\/register/);
			await expect(page.locator("form input[name=email]")).toBeVisible();
			await expect(page.getByRole("button", { name: google })).toHaveCount(0);
			await capture(page, "signup-email", locale, width);

			await page.route(providerList, (route) => route.fulfill({ json: { json: { google: "Google" } } }));
			await page.reload();
			const googleButton = page.getByRole("button", { name: google, exact: true });
			await expect(googleButton).toBeVisible();
			expect(
				await googleButton.evaluate((button) => {
					const form = document.querySelector("form");
					return !!form && Boolean(button.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING);
				}),
			).toBe(true);
			await capture(page, "signup-google", locale, width);

			await page.route("**/api/auth/sign-in/social", (route) => {
				const data = route.request().postDataJSON() as { callbackURL: string; errorCallbackURL: string };
				expect(data.callbackURL).toBe(callbackURL);
				const cancellation = new URL(data.errorCallbackURL, page.url());
				cancellation.searchParams.set("error", "access_denied");
				return route.fulfill({ json: { url: cancellation.href, redirect: true } });
			});
			await googleButton.click();
			await expect(page).toHaveURL(/\/auth\/error/);
			await capture(page, "google-cancelled", locale, width);
			const back = page.locator('a[href^="/auth/login"]').last();
			await expect(back).toHaveAttribute("href", /cvIntent%3Dimprove/);
			await back.click();
			await expect(page).toHaveURL(/\/auth\/login/);
			await capture(page, "signin", locale, width);
			await page.unroute(providerList);

			const verify = new URLSearchParams({ locale, email: account.email, callbackURL });
			await page.goto(`/auth/verify-email?${verify}`);
			await expect(page.locator('a[href^="/auth/login"]').last()).toHaveAttribute("href", /cvIntent%3Dimprove/);
			await capture(page, "verify-email", locale, width);
			verify.set("error", "TOKEN_EXPIRED");
			await page.goto(`/auth/verify-email?${verify}`);
			await expect(page.locator("main h1")).toBeVisible();
			await capture(page, "verify-expired", locale, width);

			await authPage.goto(`/dashboard/welcome?locale=${locale}`);
			const welcome = authPage.locator('[data-slot="cv-entry-actions"]');
			await expect(welcome.getByRole("link", { name: create })).toBeVisible();
			await expect(welcome.getByRole("link", { name: improve })).toBeVisible();
			await capture(authPage, "welcome", locale, width);
			await welcome.getByRole("link", { name: improve }).click();
			await authPage.getByRole("button", { name: upload, exact: true }).click();
			await expect(authPage.getByRole("dialog", { name: improve })).toBeVisible();
			await expect(authPage.locator("html")).toHaveAttribute("dir", direction);
			await capture(authPage, "improve-dialog", locale, width);
			await authPage.keyboard.press("Escape");
			await authPage.goto(`/dashboard?locale=${locale}`);

			const createDocument = authPage.locator("header").getByRole("link", { name: create });
			await expect(createDocument).toBeVisible();
			const accountMenu = authPage.locator('header [data-slot="header-account"]');
			await expect(accountMenu).toHaveCount(1);
			await capture(authPage, "documents", locale, width);
			await accountMenu.focus();
			await authPage.keyboard.press("Enter");
			await expect(authPage.getByRole("menu")).toBeVisible();
			const menuBox = await authPage.getByRole("menu").boundingBox();
			const triggerBox = await accountMenu.boundingBox();
			if (!menuBox || !triggerBox) throw new Error("Account menu geometry unavailable");
			expect(menuBox.y).toBeGreaterThanOrEqual(triggerBox.y + triggerBox.height - 1);
			expect(menuBox.x).toBeGreaterThanOrEqual(0);
			expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(width);
			await capture(authPage, "account-menu", locale, width);
			await authPage.keyboard.press("Escape");
			await expect(accountMenu).toBeFocused();

			await createDocument.click();
			await expect(authPage).toHaveURL(/cv\/start/);
			await capture(authPage, "start", locale, width);
			await authPage.getByRole("button", { name: create, exact: true }).click();
			await expect(authPage).toHaveURL(/\/guided\/job-title/);
			await authPage.getByRole("link", { name: ar ? "المحرر الكامل" : "Full editor", exact: true }).click();
			const steps = authPage.locator('[data-slot="write-stepper"]');
			await expect(steps.getByRole("button")).toHaveCount(6);
			const layout = await steps.evaluate((strip) => {
				const buttons = [...strip.querySelectorAll("button")];
				return {
					rows: new Set(buttons.map((button) => button.getBoundingClientRect().top)).size,
					overflow: strip.scrollWidth - strip.clientWidth,
					labelsFit: buttons.every((button) => button.scrollWidth <= button.clientWidth),
				};
			});
			// D36 (P7): The Write controls use one row with a horizontal scroll pane on phones.
			expect(layout.rows).toBe(1);
			expect(layout.labelsFit).toBe(true);
			if (width === 1440) expect(layout.overflow).toBe(0);
			else expect(layout.overflow).toBeGreaterThan(0);
			await capture(authPage, "write", locale, width);
			await steps.getByRole("button", { name: ar ? "الإنهاء" : "Finish", exact: true }).click();
			await expect(authPage).toHaveURL(/mode=check/);
			await capture(authPage, "review", locale, width);

			await authPage.goto(`/dashboard/settings/account?locale=${locale}`);
			await expect(authPage.locator('header [data-slot="header-account"]')).toHaveCount(1);
			await capture(authPage, "account-settings", locale, width);
		});
	}
}

test("resends verification with the CV choice and opens it on sign-in", async ({ page, account }) => {
	const callbackURL = "/dashboard?cvIntent=improve&locale=en-US";
	await page.goto(`/auth/register?${new URLSearchParams({ callbackURL })}`);
	await page.getByLabel(/^Email address$/i).fill(account.email);
	await page.getByLabel("Password", { exact: true }).fill(account.password);
	await page.getByRole("checkbox").check();
	await page.getByRole("button", { name: "Sign up" }).click();
	await expect(page).toHaveURL(/\/auth\/verify-email/);
	await capturedAuthLink(account.email, "verification");
	const requestedAt = Date.now();
	await page.getByRole("button", { name: "Resend link", exact: true }).click();
	await page.goto(await capturedAuthLink(account.email, "verification", requestedAt));
	await expect(page).toHaveURL(/\/auth\/login/);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await page.getByLabel(/^Email address$/i).fill(account.email);
	await page.getByLabel("Password", { exact: true }).fill(account.password);
	await page.getByRole("button", { name: "Sign in", exact: true }).click();
	await expect(page.getByRole("dialog", { name: "Improve my existing CV" })).toBeVisible();
});

test("restores the choice after a simulated Google return with a verified session", async ({
	page,
	authPage,
	account,
	baseURL,
}) => {
	// The auth fixture creates and verifies the account before the simulated provider returns.
	await expect(await authPage.request.get("/api/auth/get-session")).toBeOK();
	const callbackURL = "/dashboard?cvIntent=create&locale=en-US";
	await page.route(providerList, (route) => route.fulfill({ json: { json: { google: "Google" } } }));
	await page.route("**/api/auth/sign-in/social", async (route) => {
		expect(route.request().postDataJSON()).toMatchObject({ provider: "google", callbackURL });
		const signIn = await page.request.post("/api/auth/sign-in/email", {
			headers: { origin: baseURL ?? "http://localhost:3030" },
			data: { email: account.email, password: account.password },
		});
		expect(signIn.ok()).toBe(true);
		return route.fulfill({ json: { url: callbackURL, redirect: true } });
	});
	await page.goto(`/auth/register?${new URLSearchParams({ callbackURL })}`);
	await page.getByRole("button", { name: "Continue with Google", exact: true }).click();
	await expect(page.getByRole("dialog", { name: "Create a new CV" })).toBeVisible();
	await expect(page).toHaveURL(/\/dashboard\?locale=en-US$/);
});
