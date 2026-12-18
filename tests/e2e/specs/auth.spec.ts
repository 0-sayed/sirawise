import { loginViaUi, logoutViaUi, registerViaApi, registerViaUi } from "../fixtures/auth";
import { capturedAuthLink } from "../fixtures/mail";
import { rpcRequestPaths } from "../fixtures/rpc-failure";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

test("registers and logs in with email credentials", async ({ page, account }) => {
	await page.goto("/auth/register");
	await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveCount(0);
	await expect(page.getByRole("textbox", { name: "Username", exact: true })).toHaveCount(0);
	await expect(page.getByRole("link", { name: "Read the terms of use and privacy policy" })).toBeVisible();
	let documentRequests = 0;
	page.on("request", (request) => {
		if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documentRequests++;
	});
	await registerViaUi(page, account, "/dashboard?from=signup#documents");
	await expect(page.getByRole("heading", { name: "My documents", level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/dashboard\?from=signup#documents$/);
	// The real verification link performs a document navigation through Better Auth before password login.
	expect(documentRequests).toBeGreaterThanOrEqual(2);

	await logoutViaUi(page);
	await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();

	const beforeLogin = documentRequests;
	await loginViaUi(page, account, "/dashboard?from=login#documents");
	await expect(page.getByRole("heading", { name: "My documents", level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/dashboard\?from=login#documents$/);
	expect(documentRequests).toBe(beforeLogin + 1);
});

for (const [intent, title] of [
	["create", "Create a new CV"],
	["improve", "Improve my existing CV"],
] as const) {
	test(`restores the ${intent} choice after email proof and consumes it once`, async ({ page, account }) => {
		let welcomeAttempts = 0;
		await page.route("**/api/rpc/**", (route) => {
			if (!rpcRequestPaths(route.request()).includes("/api/rpc/career/personalWorkspace/completeWelcome"))
				return route.fallback();
			welcomeAttempts++;
			return route.fallback();
		});
		await registerViaUi(page, account, `/dashboard?cvIntent=${intent}&locale=en-US`);
		if (intent === "create") {
			await expect(page).toHaveURL(/\/cv\/start\?.*cvIntent=create/u);
			await expect(page.locator("#first-cv-title")).toBeVisible();
			await expect(page.getByRole("dialog")).toHaveCount(0);
			await page.reload();
			await expect(page.locator("#first-cv-title")).toBeVisible();
			return;
		}
		const dialog = page.getByRole("dialog", { name: title });
		await expect(dialog).toBeVisible();
		await expect(page).toHaveURL(/\/dashboard\?locale=en-US$/);
		expect(welcomeAttempts).toBe(0);
		const resumes = await page.request.get("/api/openapi/resumes");
		await expect(resumes).toBeOK();
		expect(await resumes.json()).toEqual([]);
		await expect(dialog.getByRole("button", { name: "Upload an existing CV" })).toBeVisible();
		await expect(dialog.getByRole("radiogroup")).toHaveCount(0);
		await dialog.getByRole("button", { name: "Close", exact: true }).click();
		await page.reload();
		await expect(page.getByRole("heading", { name: "My documents", level: 1 })).toBeVisible();
		await expect(dialog).toHaveCount(0);
		await page.goBack();
		await expect(dialog).toHaveCount(0);
	});
}

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`${locale} auth card keeps autofill and keyboard order across viewport sizes`, async ({ page }, testInfo) => {
		const arabic = locale === "ar-SA";
		for (const [width, height] of [
			[1440, 900],
			[1366, 768],
			[390, 844],
		] as const) {
			await page.setViewportSize({ width, height });
			await page.goto(`/auth/login?locale=${locale}`);
			await settleScreen(page);
			await expect(page.locator("html")).toHaveAttribute("dir", arabic ? "rtl" : "ltr");
			const panel = page.getByRole("region", { name: arabic ? "الحساب" : "Account", exact: true });
			const card = panel.locator("[data-auth-card]");
			const backdrop = page.locator("[data-auth-backdrop]");
			await expect(backdrop).toHaveAttribute("aria-hidden", "true");
			await expect(backdrop).toHaveCSS("pointer-events", "none");
			expect(await backdrop.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
			const guide = backdrop.locator(".landing-guide").first();
			if (width === 390) await expect(guide).toBeHidden();
			else await expect(guide).toBeVisible();
			const identifier = card.locator("#login-identifier");
			const password = card.locator("#login-password");
			const toggle = card.getByRole("button", { name: arabic ? "إظهار كلمة المرور" : "Show password" });
			const recovery = card.getByRole("button", { name: arabic ? "نسيت كلمة المرور؟" : "Forgot password?" });
			await expect(identifier).toHaveAttribute("autocomplete", "section-login username webauthn");
			await expect(password).toHaveAttribute("autocomplete", "section-login current-password");
			await identifier.focus();
			await page.keyboard.press("Tab");
			await expect(password).toBeFocused();
			await page.keyboard.press("Tab");
			await expect(toggle).toBeFocused();
			const [fieldBox, eyeBox] = await Promise.all([password.boundingBox(), toggle.boundingBox()]);
			if (!fieldBox || !eyeBox) throw new Error("Password field or visibility toggle has no rendered box");
			if (arabic) expect(eyeBox.x + eyeBox.width).toBeLessThanOrEqual(fieldBox.x + 1);
			else expect(fieldBox.x + fieldBox.width).toBeLessThanOrEqual(eyeBox.x + 1);
			const [identifierBox, identifierLabel, passwordLabel, recoveryBox] = await Promise.all([
				identifier.boundingBox(),
				card.locator("#login-identifier-label").boundingBox(),
				card.locator("#login-password-label").boundingBox(),
				recovery.boundingBox(),
			]);
			if (!identifierBox || !identifierLabel || !passwordLabel || !recoveryBox)
				throw new Error("Auth fields and password recovery must have rendered boxes");
			const identifierGap = identifierBox.y - (identifierLabel.y + identifierLabel.height);
			const passwordGap = fieldBox.y - (passwordLabel.y + passwordLabel.height);
			expect(Math.abs(identifierGap - passwordGap)).toBeLessThanOrEqual(2);
			expect(recoveryBox.height).toBeGreaterThanOrEqual(44);
			await page.keyboard.press("Tab");
			await expect(recovery).toBeFocused();
			await page.keyboard.press("Tab");
			await expect(card.locator('button[type="submit"]')).toBeFocused();
			await expect(card).toBeInViewport();
			expect(await panel.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
				await panel.evaluate((element) => element.clientWidth),
			);
			await page.screenshot({ path: testInfo.outputPath(`sign-in-${locale}-${width}.png`), animations: "disabled" });
		}

		await page.goto(`/auth/register?locale=${locale}`);
		await settleScreen(page);
		const consent = page.locator('label:has([name="consent"])');
		expect(await consent.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
		await expect(page.locator("#register-email")).toHaveAttribute("autocomplete", "email");
		await expect(page.locator("#register-password")).toHaveAttribute("autocomplete", "new-password");
		await page.setViewportSize({ width: 390, height: 420 });
		await page.locator("#register-password").focus();
		await page.keyboard.press("Tab");
		await page.keyboard.press("Tab");
		await expect(page.getByRole("checkbox")).toBeFocused();
		await expect(page.getByRole("checkbox")).toBeInViewport();

		await page.setViewportSize({ width: 1366, height: 420 });
		await page.goto(`/auth/verify-email?email=synthetic%40example.test&locale=${locale}`);
		await settleScreen(page);
		const panel = page.getByRole("region", { name: arabic ? "الحساب" : "Account", exact: true });
		const firstAction = panel.getByRole("button");
		const signInAction = panel.getByRole("link", { name: arabic ? "العودة إلى تسجيل الدخول" : "Back to sign in" });
		for (const width of [1366, 390]) {
			await page.setViewportSize({ width, height: 844 });
			const primary = await firstAction.boundingBox();
			const secondary = await signInAction.boundingBox();
			expect(primary).not.toBeNull();
			expect(secondary).not.toBeNull();
			if (!primary || !secondary) throw new Error("The recovery actions are missing");
			expect(Math.abs(primary.width - secondary.width)).toBeLessThanOrEqual(1);
			if (width === 390) {
				expect(secondary.y).toBeGreaterThanOrEqual(primary.y + primary.height);
			} else {
				expect(Math.abs(primary.y - secondary.y)).toBeLessThanOrEqual(1);
			}
		}
		await page.setViewportSize({ width: 1366, height: 420 });
		const lastAction = panel.getByRole("link").last();
		await firstAction.focus();
		await page.keyboard.press("Tab");
		await page.keyboard.press("Tab");
		await expect(lastAction).toBeFocused();
		await expect(lastAction).toBeInViewport();
		expect(await panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
		await panel.evaluate((element) => {
			element.scrollTop = 0;
		});
		await panel.hover();
		await page.mouse.wheel(0, 600);
		await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
		const documentSize = await page.evaluate(() => ({
			height: document.documentElement.clientHeight,
			scrollHeight: document.documentElement.scrollHeight,
			scrollY,
		}));
		expect(documentSize).toEqual({ height: 420, scrollHeight: 420, scrollY: 0 });
	});
}

for (const locale of ["ar-SA", "en-US"] as const) {
	for (const width of [390, 1440]) {
		test(`auth primary actions stretch and the identifier has no hint or example in ${locale} at ${width}`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 900 });
			for (const route of ["login", "register", "forgot-password"]) {
				await page.goto(`/auth/${route}?locale=${locale}`);
				const form = page.locator("form");
				const input = form.locator("input").first();
				const submit = form.locator('button[type="submit"]');
				await expect(submit).toBeVisible();
				const [field, button] = await Promise.all([input.boundingBox(), submit.boundingBox()]);
				expect(field).not.toBeNull();
				expect(button).not.toBeNull();
				if (!field || !button) throw new Error("Expected visible auth controls");
				expect(Math.abs(field.x - button.x)).toBeLessThan(2);
				expect(Math.abs(field.width - button.width)).toBeLessThan(2);
				if (route === "forgot-password") {
					const back = await form.locator('a[href^="/auth/login"]').boundingBox();
					if (!back) throw new Error("Expected a full-width sign-in recovery link");
					expect(Math.abs(back.width - button.width)).toBeLessThan(2);
					expect(back.y).toBeGreaterThan(button.y);
				}
				if (route !== "login") continue;
				expect(await input.getAttribute("placeholder")).toBeNull();
				await expect(form.locator('[data-slot="form-description"]')).toHaveCount(0);
				const password = form.locator("#login-password");
				const recovery = form.locator('a[href*="forgot-password"]');
				const label = form.locator("#login-password-label");
				const [labelBox, recoveryBox] = await Promise.all([label.boundingBox(), recovery.boundingBox()]);
				if (!labelBox || !recoveryBox) throw new Error("Expected password label and recovery link");
				expect(Math.abs(labelBox.y + labelBox.height / 2 - recoveryBox.y - recoveryBox.height / 2)).toBeLessThan(8);
				expect(locale === "ar-SA" ? recoveryBox.x < labelBox.x : recoveryBox.x > labelBox.x).toBe(true);
				await input.focus();
				await page.keyboard.press("Tab");
				await expect(password).toBeFocused();
				await page.keyboard.press("Tab");
				await expect(form.locator("button[aria-pressed]").first()).toBeFocused();
				await page.keyboard.press("Tab");
				await expect(recovery).toBeFocused();
			}
		});
	}
}

test("existing accounts can still sign in with a username", async ({ page, account, request, baseURL }) => {
	if (!baseURL) throw new Error("Missing test base URL");
	await registerViaApi(request, account, baseURL);
	await request.get(await capturedAuthLink(account.email, "verification"));
	await page.goto("/auth/login");
	await page.locator("#login-identifier").fill(account.username);
	await page.locator("#login-password").fill(account.password);
	await page.locator('form button[type="submit"]').click();
	await expect(page).toHaveURL(/\/dashboard/);
});

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`auth forms localize invalid fields and keep focus and text in ${locale}`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		const emailError =
			locale === "ar-SA" ? "أضف @ والمجال، مثل name@example.com" : "Add an @ and the domain, like name@example.com";
		const submissions: string[] = [];
		page.on("request", (request) => {
			if (
				request.method() === "POST" &&
				/\/api\/auth\/(?:sign-(?:in|up)\/|request-password-reset|reset-password)/u.test(request.url())
			)
				submissions.push(request.url());
		});
		for (const [route, field] of [
			["register", "#register-email"],
			["forgot-password", "#reset-email"],
			["login", "#login-identifier"],
		]) {
			await page.goto(`/auth/${route}?locale=${locale}`);
			const input = page.locator(field);
			await input.fill("broken@");
			if (route === "login") await page.locator("#login-password").fill("synthetic-password");
			await page.locator("form button[type=submit]").click();
			await expect(input).toBeFocused();
			await expect(input).toHaveValue("broken@");
			await expect(input).toHaveAttribute("aria-invalid", "true");
			await expect(input).toHaveAccessibleDescription(emailError);
		}
		for (const [route, field, search] of [
			["register", "#register-password", ""],
			["reset-password", "#new-password", "&token=synthetic-validation-only"],
		]) {
			await page.goto(`/auth/${route}?locale=${locale}${search}`);
			if (route === "register") await page.locator("#register-email").fill("synthetic@example.com");
			const input = page.locator(field);
			await input.fill("tiny");
			await page.locator("form button[type=submit]").click();
			await expect(input).toBeFocused();
			await expect(input).toHaveValue("tiny");
			await expect(input).toHaveAttribute("aria-invalid", "true");
			await expect(input).toHaveAccessibleDescription(locale === "ar-SA" ? /[\u0600-\u06ff].*8/u : /8.*characters/u);
		}
		expect(submissions).toEqual([]);
	});
}
