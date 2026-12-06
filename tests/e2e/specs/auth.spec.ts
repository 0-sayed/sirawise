import { loginViaUi, logoutViaUi, registerViaUi } from "../fixtures/auth";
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
	await expect(page.getByRole("heading", { name: "Your workspace", level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/dashboard\?from=signup#documents$/);
	// The real verification link performs a document navigation through Better Auth before password login.
	expect(documentRequests).toBeGreaterThanOrEqual(2);

	await logoutViaUi(page);
	await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();

	const beforeLogin = documentRequests;
	await loginViaUi(page, account, "/dashboard?from=login#documents");
	await expect(page.getByRole("heading", { name: "Your workspace", level: 1 })).toBeVisible();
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
			return route.abort();
		});
		await registerViaUi(page, account, `/dashboard?cvIntent=${intent}&locale=en-US`);
		const dialog = page.getByRole("dialog", { name: title });
		await expect(dialog).toBeVisible();
		await expect(page).toHaveURL(/\/dashboard\?locale=en-US$/);
		await expect.poll(() => welcomeAttempts).toBe(1);
		if (intent === "improve") {
			await expect(dialog.getByRole("button", { name: "Upload an existing CV" })).toBeVisible();
			await expect(dialog.getByRole("radiogroup")).toHaveCount(0);
		} else {
			await expect(dialog.getByRole("radio", { name: "English" })).toBeChecked();
		}
		await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
		await page.reload();
		await expect(page.getByRole("heading", { name: "Your workspace", level: 1 })).toBeVisible();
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
			const identifier = card.locator("#login-identifier");
			const password = card.locator("#login-password");
			const toggle = card.getByRole("button", { name: arabic ? "إظهار كلمة المرور" : "Show password" });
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
			await page.keyboard.press("Tab");
			await expect(card.getByRole("button", { name: arabic ? "نسيت كلمة المرور؟" : "Forgot password?" })).toBeFocused();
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
