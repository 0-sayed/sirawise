import type { E2EAccount } from "./data";
import type { Browser, Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";
import { createAuthenticatedContext } from "./auth";
import { createAccount } from "./data";
import { deleteE2EUser } from "./db";
import { cacheRemoteFonts } from "./font-cache";

type Fixtures = {
	account: E2EAccount;
	authPage: Page;
};

export const test = base.extend<Fixtures, { browser: Browser }>({
	browser: [
		async ({ browser }, use) => {
			const newContext = browser.newContext.bind(browser);
			browser.newContext = async (options) => {
				const context = await newContext(options);
				await cacheRemoteFonts(context);
				return context;
			};
			try {
				await use(browser);
			} finally {
				browser.newContext = newContext;
			}
		},
		{ scope: "worker" },
	],
	context: async ({ context, baseURL }, use) => {
		await cacheRemoteFonts(context);
		await context.addCookies([{ name: "locale", value: "en-US", url: baseURL ?? "http://localhost:3000" }]);
		try {
			await use(context);
		} finally {
			await context.unrouteAll({ behavior: "wait" });
			await context.request.post("/api/auth/sign-out", {
				headers: { origin: baseURL ?? "http://localhost:3000" },
				data: {},
			});
		}
	},
	account: async ({ baseURL: _baseURL }, use, testInfo) => {
		const account = createAccount(testInfo);

		try {
			await use(account);
		} finally {
			await deleteE2EUser(account);
		}
	},
	authPage: async ({ browser, request, account, hasTouch, timezoneId }, use, testInfo) => {
		const baseURL = String(testInfo.project.use.baseURL ?? "http://localhost:3000");
		const context = await createAuthenticatedContext(browser, request, account, baseURL, { hasTouch, timezoneId });

		try {
			await use(await context.newPage());
		} finally {
			try {
				await context.unrouteAll({ behavior: "wait" });
				await context.request.post("/api/auth/sign-out", { headers: { origin: baseURL }, data: {} });
			} finally {
				await context.close();
			}
		}
	},
});

export { expect };
