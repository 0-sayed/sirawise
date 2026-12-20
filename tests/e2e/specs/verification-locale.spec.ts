import type { Page } from "@playwright/test";
import { join } from "node:path";
import { copyMessage } from "../fixtures/copy";
import { capturedAuthLink, capturedExistingAccountHtml } from "../fixtures/mail";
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

	test(`verified signup keeps the confirmation generic and mails sign-in in ${locale}`, async ({
		page,
		request,
		account,
		baseURL,
	}) => {
		if (!baseURL) throw new Error("Missing synthetic base URL");
		const signup = await request.post("/api/auth/sign-up/email", {
			headers: { origin: baseURL },
			data: { email: account.email, name: account.name, password: account.password, uiLocale: locale },
		});
		expect(signup.ok()).toBe(true);
		await request.get(await capturedAuthLink(account.email, "verification"));

		await page.goto(`/auth/register?locale=${locale}`);
		await page.locator('input[name="email"]').fill(account.email);
		await page.locator('input[name="password"]').fill(account.password);
		await page.getByRole("checkbox").check();
		await page.locator('button[type="submit"]').click();
		await expect(page).toHaveURL(/\/auth\/verify-email/);
		await expect(page.getByRole("heading", { name: copyMessage("auth.verifyEmail.title", locale) })).toBeVisible();
		const reset = page.getByRole("link", { name: copyMessage("auth.verifyEmail.resetPasswordLink", locale) });
		await expect(reset).toHaveAttribute("href", /^\/auth\/forgot-password/);
		for (const [width, height] of [
			[1440, 900],
			[1366, 768],
			[390, 844],
		] as const) {
			await page.setViewportSize({ width, height });
			await expect(reset).toBeInViewport();
			await capture(page, `confirmation-${locale}-${width}x${height}`);
			expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
		}

		const mail = await page.context().newPage();
		await mail.setContent(await capturedExistingAccountHtml(account.email, locale));
		await expect(mail.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
		const links = mail.getByRole("link");
		await expect(links).toHaveCount(2);
		await expect(links.nth(0)).toHaveAttribute("href", `${baseURL}/auth/login`);
		await expect(links.nth(1)).toHaveAttribute("href", `${baseURL}/auth/forgot-password`);
		for (const [width, height] of [
			[1440, 900],
			[390, 844],
		] as const) {
			await mail.setViewportSize({ width, height });
			expect(await mail.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			const folder = process.env.E2E_PUBLIC_EVIDENCE_DIR;
			if (folder) await mail.screenshot({ path: join(folder, `email-${locale}-${width}x${height}.png`) });
		}
		const [signIn] = await Promise.all([mail.waitForEvent("popup"), links.nth(0).click()]);
		await expect(signIn).toHaveURL(/\/auth\/login/);
		await expect(signIn.locator('input[name="password"]')).toBeVisible();
	});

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
			await expect(page.getByRole("heading", { name: ar ? "مستنداتي" : "My documents", level: 1 })).toBeVisible();
			await page.reload();
			await expect(page.locator("html")).toHaveAttribute("lang", locale);
			await capture(page, `${locale}-${width}-${entry}-dashboard`);
		});
	}
	for (const [intent, width] of [
		["create", 1440],
		["create", 390],
		["improve", 1440],
		["improve", 390],
	] as const) {
		test(`preserves ${locale} at ${width}px from ${intent} sign-up through the email link and sign-in`, async ({
			page,
			browser,
			account,
			baseURL,
		}) => {
			test.setTimeout(60_000);
			const shot = `${locale}-${width}-${intent}`;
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
			await expect(page).toHaveURL(/\/auth\/register/);
			await expect(page.locator("html")).toHaveAttribute("lang", locale);
			await page.locator('input[name="email"]').fill(account.email);
			await page.locator('input[name="password"]').fill(account.password);
			await page.getByRole("checkbox").check();
			const legalPage = page.context().waitForEvent("page");
			await page.locator('a[href^="/privacy-and-terms"]').click();
			await (await legalPage).close();
			await expect(page.locator('input[name="email"]')).toHaveValue(account.email);
			await expect(page.locator('input[name="password"]')).toHaveValue(account.password);
			await expect(page.getByRole("checkbox")).toBeChecked();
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
				await expect(
					signIn.getByRole("heading", { name: ar ? "تم تأكيد بريدك الإلكتروني" : "Email address verified" }),
				).toBeVisible();
				await capture(signIn, `${shot}-sign-in`);
				await expect(signIn.locator('input[name="identifier"]')).toHaveValue(account.email);
				await signIn.locator('input[name="password"]').fill(account.password);
				await submit.click();
				if (intent === "create") {
					await expect(signIn).toHaveURL(
						(url) => url.pathname === "/cv/start" && url.searchParams.get("cvIntent") === intent,
					);
					const title = signIn.locator("#first-cv-title");
					const next = signIn.locator('footer button[form="guided-cv-form"]');
					const methods = signIn.getByRole("heading", {
						name: ar ? "كيف تحب أن تبدأ؟" : "How would you like to start?",
					});
					await expect(title).toBeVisible();
					await expect(
						signIn.getByRole("navigation", { name: ar ? "خطوات بناء السيرة" : "CV builder steps" }),
					).toBeVisible();
					await expect(
						signIn.getByText(copyMessage("landing.pricing.free.pdf", locale), { exact: false }),
					).toBeVisible();
					await expect(methods).toHaveCount(0);
					await expect(signIn.getByRole("button", { name: choice, exact: true })).toHaveCount(0);
					const callback = signIn.url();
					await capture(signIn, `${shot}-start`);
					await signIn.reload();
					const firstList = await signIn.request.get("/api/openapi/resumes");
					await expect(firstList).toBeOK();
					expect(await firstList.json()).toEqual([]);
					await title.fill("Synthetic operations analyst");
					await next.click();
					await expect(signIn).toHaveURL(/\/guided\/contact/);
					const createdUrl = signIn.url();
					const resumeId = new URL(createdUrl).pathname.split("/")[2];
					await signIn.reload();
					await expect(signIn).toHaveURL(createdUrl);
					await signIn.goBack();
					await expect(signIn).not.toHaveURL(callback);
					const verificationCallback = new URL(resendLink).searchParams.get("callbackURL");
					expect(verificationCallback).toBeTruthy();
					await signIn.goto(new URL(verificationCallback ?? "", callback).href);
					await expect(title).toHaveCount(0);
					const openExisting = signIn.getByRole("alert").getByRole("button", {
						name: ar ? "فتح السيرة الحالية" : "Open existing CV",
						exact: true,
					});
					await expect(openExisting).toBeEnabled();
					await expect(
						signIn.getByText(ar ? "تم تأكيد بريدك الإلكتروني" : "Email address verified", { exact: true }),
					).toBeVisible();
					await openExisting.click();
					await expect(signIn).toHaveURL(new RegExp(`/builder/${resumeId}(?:[/?#]|$)`, "u"));
					const state = await signIn.request.get("/api/openapi/career/personal-workspace");
					await expect(state).toBeOK();
					expect(await state.json()).toMatchObject({ welcomeCompletedAt: expect.any(String), hasResume: true });
					const resumes = await signIn.request.get("/api/openapi/resumes");
					await expect(resumes).toBeOK();
					expect(await resumes.json()).toEqual([expect.objectContaining({ id: resumeId })]);
					await signIn.goto(`/dashboard/welcome?locale=${locale}`);
					await expect(signIn).toHaveURL((url) => url.pathname === "/dashboard");
					await expect(signIn.getByRole("heading", { level: 1, name: ar ? "مستنداتي" : "My documents" })).toBeVisible();
					await expect(signIn.locator("main")).not.toContainText(ar ? "مرحبًا مستخدم" : "Hello CV");
					await capture(signIn, `${shot}-returning-documents`);
				} else {
					await expect(
						signIn.getByRole("dialog", { name: ar ? "حسّن سيرتي الذاتية الحالية" : "Improve my existing CV" }),
					).toBeVisible();
				}
				await expect(signIn.locator("html")).toHaveAttribute("lang", locale);
			} finally {
				await otherBrowser.close();
			}
		});
	}
}

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`invalid verification resend email stays linked to its field in ${locale}`, async ({ page }) => {
		await page.goto(`/auth/verify-email?locale=${locale}`);
		for (const width of [1440, 390]) {
			await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
			const actions = page.locator('[data-slot="action-group"]').filter({ has: page.locator("button[type=submit]") });
			await expect(actions.getByRole("link")).toHaveClass(/\bbg-surface\b/u);
			const geometry = await actions.evaluate((group) =>
				[...group.querySelectorAll("button, a")].map((action) => {
					const text = document.createTreeWalker(action, NodeFilter.SHOW_TEXT);
					const linePositions: number[] = [];
					for (let node = text.nextNode(); node; node = text.nextNode()) {
						if (!node.textContent?.trim()) continue;
						const range = document.createRange();
						range.selectNodeContents(node);
						linePositions.push(...[...range.getClientRects()].map((rect) => rect.bottom));
					}
					const bounds = action.getBoundingClientRect();
					return { width: bounds.width, height: bounds.height, lines: new Set(linePositions).size };
				}),
			);
			expect(geometry).toHaveLength(2);
			expect(geometry[0].width).toBeCloseTo(geometry[1].width, 0);
			expect(geometry[0].height).toBeCloseTo(geometry[1].height, 0);
			for (const action of geometry) expect(action.lines).toBe(1);
		}
		const input = page.locator("#verify-email-address");
		await input.fill("broken@");
		await page.locator("form button[type=submit]").click();
		await expect(input).toBeFocused();
		await expect(input).toHaveValue("broken@");
		await expect(input).toHaveAttribute("aria-invalid", "true");
		await expect(input).toHaveAccessibleDescription(
			locale === "ar-SA" ? "أدخل عنوان بريد إلكتروني صالحًا." : "Enter a valid email address.",
		);
	});
}
