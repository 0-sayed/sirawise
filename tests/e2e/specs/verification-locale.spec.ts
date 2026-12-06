import type { Page } from "@playwright/test";
import { join } from "node:path";
import { capturedAuthLink } from "../fixtures/mail";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

async function capture(page: Page, name: string) {
	await settleScreen(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	const folder = process.env.E2E_PUBLIC_EVIDENCE_DIR;
	if (folder) await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

for (const locale of ["en-US", "ar-SA"] as const) {
	const ar = locale === "ar-SA";
	const oppositeLocale = ar ? "en-US" : "ar-SA";
	const direction = ar ? "rtl" : "ltr";
	const verifyHeading = ar ? "تأكيد بريدك الإلكتروني" : "Verify your email address";
	const signInLabel = ar ? "تسجيل الدخول" : "Sign in";
	for (const entry of ["landing", "verification"] as const) {
		test(`saves ${locale} over ${oppositeLocale} when signing in from ${entry}`, async ({ page, account, baseURL }) => {
			const width = entry === "landing" ? 1440 : 390;
			await page.setViewportSize({ width, height: 900 });
			const signup = await page.request.post("/api/auth/sign-up/email", {
				headers: { origin: baseURL ?? "" },
				data: {
					name: account.name,
					email: account.email,
					password: account.password,
					uiLocale: oppositeLocale,
					callbackURL: `/auth/verify-email?done=true&locale=${locale}`,
				},
			});
			await expect(signup).toBeOK();
			expect((await signup.json()).user.uiLocale).toBe(oppositeLocale);
			const link = await capturedAuthLink(account.email, "verification");
			if (entry === "landing") {
				await page.request.get(link);
				await page.goto(`/?locale=${locale}`);
				await page.getByRole("link", { name: signInLabel, exact: true }).first().click();
			} else {
				await page.goto(link);
			}
			await expect(page).toHaveURL(/\/auth\/login/);
			await expect(page.locator("html")).toHaveAttribute("lang", locale);
			await expect(page.locator("html")).toHaveAttribute("dir", direction);
			await capture(page, `${locale}-${width}-${entry}-login`);

			await page.locator('input[name="identifier"]').fill(account.email);
			await page.locator('input[name="password"]').fill(account.password);
			await page.getByRole("button", { name: signInLabel, exact: true }).click();
			await expect(page).toHaveURL(/\/dashboard/);
			await expect(page.locator("html")).toHaveAttribute("lang", locale);
			await expect(page.locator("html")).toHaveAttribute("dir", direction);

			const session = await page.request.get("/api/auth/get-session");
			await expect(session).toBeOK();
			expect((await session.json()).user.uiLocale).toBe(locale);
			await page.getByRole("button", { name: ar ? "التصفّح أولًا" : "Explore first", exact: true }).click();
			await expect(page.getByRole("heading", { name: ar ? "مساحة عملك" : "Your workspace", level: 1 })).toBeVisible();
			await page.reload();
			await expect(page.locator("html")).toHaveAttribute("lang", locale);
			await capture(page, `${locale}-${width}-${entry}-dashboard`);
		});
	}
	for (const [intent, width] of [
		["create", 1440],
		["improve", 390],
	] as const) {
		test(`preserves ${locale} from ${intent} sign-up through the email link and sign-in`, async ({
			page,
			browser,
			account,
			baseURL,
		}) => {
			const shot = `${locale}-${width}`;
			const choice =
				intent === "create" ? (ar ? "أنشئ سيرة ذاتية جديدة" : "Create a new CV") : ar ? "ارفع السيرة" : "Upload CV";
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/?locale=${oppositeLocale}`);
			await settleScreen(page);
			await page
				.getByRole("banner")
				.getByRole("button", { name: ar ? "Switch interface to Arabic" : "تغيير الواجهة إلى الإنجليزية" })
				.click();
			await expect(page.locator("html")).toHaveAttribute("lang", locale);
			await page.locator("[data-landing-hero]").getByRole("link", { name: choice, exact: true }).click();
			await expect(page).toHaveURL(
				(url) => url.pathname === "/cv/start" && url.searchParams.get("cvIntent") === intent,
			);
			const startAction = intent === "create" ? choice : ar ? "ارفع السيرة" : "Upload CV";
			await page.getByRole("button", { name: startAction, exact: true }).click();
			await expect(page).toHaveURL(/\/auth\/register/);
			await expect(page.locator("html")).toHaveAttribute("lang", locale);
			await page.locator('input[name="email"]').fill(account.email);
			await page.locator('input[name="password"]').fill(account.password);
			await page.getByRole("checkbox").check();
			// The auth URLs must preserve the selection even when the browser no longer has its locale cookie.
			await page.context().clearCookies({ name: "locale" });
			await page.getByRole("button", { name: ar ? "إنشاء حساب" : "Sign up", exact: true }).click();
			await expect(page.getByRole("heading", { name: verifyHeading })).toBeVisible();
			await expect(page.locator("html")).toHaveAttribute("dir", direction);
			await expect(page).toHaveURL(new RegExp(`[?&]locale=${locale}(?:&|$)`));
			await page.reload();
			await expect(page.getByRole("heading", { name: verifyHeading })).toBeVisible();
			await capture(page, `${shot}-verification`);

			const verifyLink = await capturedAuthLink(account.email, "verification");
			const requestedAt = Date.now();
			await page.getByRole("button", { name: ar ? "إعادة إرسال الرابط" : "Resend link", exact: true }).click();
			const resendLink = await capturedAuthLink(account.email, "verification", requestedAt);
			for (const link of [verifyLink, resendLink]) {
				const callback = new URL(new URL(link).searchParams.get("callbackURL") ?? "", page.url());
				expect(callback.pathname).toBe("/auth/verify-email");
				expect(callback.searchParams.get("locale")).toBe(locale);
				expect(callback.searchParams.get("callbackURL")).toBe(`/cv/start?cvIntent=${intent}&locale=${locale}`);
			}

			const otherBrowser = await browser.newContext({ viewport: { width, height: 900 } });
			try {
				await otherBrowser.addCookies([{ name: "locale", value: oppositeLocale, url: baseURL ?? page.url() }]);
				const signIn = await otherBrowser.newPage();
				await signIn.goto(resendLink);
				await expect(signIn).toHaveURL(/\/auth\/login/);
				await expect(signIn.locator("html")).toHaveAttribute("lang", locale);
				await expect(signIn.locator("html")).toHaveAttribute("dir", direction);
				const submit = signIn.getByRole("button", { name: ar ? "تسجيل الدخول" : "Sign in", exact: true });
				await expect(submit).toBeVisible();
				await capture(signIn, `${shot}-sign-in`);
				await signIn.locator('input[name="identifier"]').fill(account.email);
				await signIn.locator('input[name="password"]').fill(account.password);
				await submit.click();
				await expect(signIn).toHaveURL(
					(url) => url.pathname === "/cv/start" && url.searchParams.get("cvIntent") === intent,
				);
				await expect(signIn.getByRole("button", { name: startAction, exact: true })).toBeVisible();
				await expect(signIn.locator("html")).toHaveAttribute("lang", locale);
			} finally {
				await otherBrowser.close();
			}
		});
	}
}
