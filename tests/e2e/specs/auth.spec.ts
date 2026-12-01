import { loginViaUi, logoutViaUi, registerViaUi } from "../fixtures/auth";
import { rpcRequestPaths } from "../fixtures/rpc-failure";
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
		await expect(page.getByRole("heading", { name: "My documents", level: 1 })).toBeVisible();
		await expect(dialog).toHaveCount(0);
		await page.goBack();
		await expect(dialog).toHaveCount(0);
	});
}
