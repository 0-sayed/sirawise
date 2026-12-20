import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { Pool } from "pg";
import { createAuthenticatedContext } from "../fixtures/auth";
import { createAccount } from "../fixtures/data";
import { settleScreen } from "../fixtures/screen";

const route = "/dashboard/users";
const admin = {
	name: "Insights Admin",
	username: "e2e_insights_admin",
	email: "e2e_insights_admin@example.test",
	password: randomUUID(),
};
const countries = ["2.88.1.10", "41.33.1.10", "2.48.1.10", "62.150.1.10", "46.32.100.1", "81.2.69.10", "192.168.1.2"];
const agents = ["Mozilla (Windows NT 10.0)", "Mozilla (iPhone; Mobile)", "Mozilla (iPad)", null];

async function seedInsights(pool: Pool) {
	for (let n = 1; n <= 40; n++) {
		const id = `insights-fixture-${n}`;
		const age = 2 + ((n * 13) % 53);
		const ip = countries[n <= 22 ? 0 : n % countries.length];
		await pool.query(
			`INSERT INTO public."user" (id,name,email,username,display_username,email_verified,ui_locale,created_at)
			VALUES ($1,$1,$1||'@example.test',$1,$1,$2,$3,now()-$4*interval '1 day')`,
			[id, n % 5 !== 0, n % 7 === 0 ? null : n % 3 === 0 ? "en-US" : "ar-SA", age],
		);
		await pool.query(
			`INSERT INTO public.session (id,token,user_id,ip_address,user_agent,created_at,updated_at,expires_at)
			VALUES ($1,$1,$2,$3,$4,now()-$5*interval '1 day',now()-$6*interval '1 day',now()-interval '1 day')`,
			[`${id}-session`, id, ip, agents[n % agents.length], age, Math.min(age, 1 + ((n * 17) % 37))],
		);
		await pool.query(`INSERT INTO public.account (id,account_id,user_id,provider_id) VALUES ($1,$1,$2,$3)`, [
			`${id}-account`,
			id,
			n % 3 === 0 ? "google" : "credential",
		]);
		if (n % 2 === 0)
			await pool.query(
				`INSERT INTO public.resume (id,user_id,name,slug,data,created_at)
				VALUES ($1,$2,'Fixture CV',$1,$3,now()-$4*interval '1 day')`,
				[`${id}-cv`, id, { metadata: { page: { locale: n % 3 === 0 ? "en-US" : "ar-SA" } } }, age],
			);
		if (n % 3 === 0)
			await pool.query(
				`INSERT INTO public.application (id,user_id,company,role,status,created_at)
				VALUES ($1,$2,'Fixture','Engineer','saved',now()-$3*interval '1 day')`,
				[`${id}-app`, id, age],
			);
	}
	await pool.query(`
		INSERT INTO public.resume (id,user_id,name,slug,data,variant_kind,base_resume_id)
		SELECT id||'-copy',user_id,'Fixture copy',id||'-copy','{"metadata":{"page":{"locale":"en-US"}}}','language',id
		FROM public.resume WHERE user_id IN ('insights-fixture-2','insights-fixture-4','insights-fixture-6')
	`);
	await pool.query(`
		INSERT INTO public.cover_letter (id,user_id,name,content,style)
		SELECT id||'-letter',id,'Fixture letter','Fixture letter','{}'
		FROM public."user" WHERE id IN ('insights-fixture-1','insights-fixture-2','insights-fixture-3','insights-fixture-4')
	`);
	await pool.query(`
		INSERT INTO public.ai_operation
		(id,user_id,request_key,fingerprint,kind,sources,route,consent_version,prompt_version,schema_version,
		 state,execution_started_at,delivered_at,result,failure_code,budget_closed)
		SELECT id||'-ai',id,id,id,'draft','[]','{}','fixture','fixture','fixture',
			CASE WHEN id IN ('insights-fixture-3','insights-fixture-4') THEN 'failed' ELSE 'succeeded' END,
			now(),
			CASE WHEN id IN ('insights-fixture-3','insights-fixture-4') THEN NULL ELSE now() END,
			CASE WHEN id IN ('insights-fixture-3','insights-fixture-4') THEN NULL ELSE '{}'::jsonb END,
			CASE id WHEN 'insights-fixture-3' THEN 'AI_VERIFICATION_FAILED' WHEN 'insights-fixture-4' THEN 'AI_PROVIDER_UNAVAILABLE' END,
			true
		FROM public."user" WHERE id IN ('insights-fixture-1','insights-fixture-2','insights-fixture-3','insights-fixture-4','insights-fixture-5')
	`);
}

test("admin-only aggregate insights, recovery and bilingual layouts", async ({ baseURL, playwright }, testInfo) => {
	test.setTimeout(120_000);
	if (!baseURL) throw new Error("Admin insights tests require the browser harness URL");
	const database = new URL(process.env.DATABASE_MIGRATION_URL ?? "invalid:");
	const isolated = process.env.TEST_INFERENCE_ISOLATION === "true";
	const localHarness =
		["127.0.0.1", "localhost", "[::1]"].includes(database.hostname) &&
		/^\/ci_browser_[0-9]+_[0-9a-f]{6}$/u.test(database.pathname);
	const githubDatabase =
		process.env.GITHUB_ACTIONS === "true" &&
		database.hostname === "localhost" &&
		database.port === "55432" &&
		database.pathname === "/postgres";
	if (!isolated || (!localHarness && !githubDatabase)) {
		throw new Error("Admin insights tests require a disposable local browser database");
	}
	const pool = new Pool({ connectionString: database.toString() });
	const browser = await chromium.launch({ headless: true });
	const request = await playwright.request.newContext({ baseURL });
	const adminRequest = await playwright.request.newContext({ baseURL });
	const normalAccount = createAccount(testInfo);
	try {
		const signedOut = await request.get("/api/rpc/userInsights/read");
		expect(signedOut.status()).toBe(401);
		const normalContext = await createAuthenticatedContext(browser, request, normalAccount, baseURL);
		const normalPage = await normalContext.newPage();
		await normalPage.goto("/dashboard?locale=en-US");
		await expect(normalPage.getByRole("link", { name: "Users", exact: true })).toHaveCount(0);
		const denial = await normalContext.request.get("/api/rpc/userInsights/read");
		expect(denial.status()).toBe(403);
		expect(await denial.text()).not.toMatch(/"tiles"|"countries"|"weeks"/u);
		await normalPage.setViewportSize({ width: 390, height: 844 });
		await normalPage.locator('[data-slot="header-account"]').click();
		await expect(normalPage.getByRole("menuitem", { name: "Users", exact: true })).toHaveCount(0);
		await normalPage.goto(`${route}?locale=en-US`);
		await expect(normalPage.getByRole("heading", { name: /page not found/i })).toBeVisible();
		await expect(normalPage).toHaveTitle(/couldn.t find that page/i);
		await normalContext.close();

		const context = await createAuthenticatedContext(browser, adminRequest, admin, baseURL);
		const refresh = await pool.query<{ id: string }>(
			'SELECT id FROM public."user" WHERE email=$1 AND last_active_at IS NOT NULL',
			[admin.email],
		);
		expect(refresh.rowCount).toBe(1);
		const adminId = refresh.rows[0]?.id;
		await pool.query("UPDATE public.\"user\" SET last_active_at=now()-interval '2 days' WHERE id=$1", [adminId]);
		await pool.query(
			"UPDATE public.session SET expires_at=now()+interval '1 day', updated_at=now()-interval '2 days' WHERE user_id=$1",
			[adminId],
		);
		expect((await context.request.get("/api/auth/get-session?disableCookieCache=true")).ok()).toBe(true);
		expect(
			(
				await pool.query("SELECT id FROM public.\"user\" WHERE id=$1 AND last_active_at>now()-interval '5 minutes'", [
					adminId,
				])
			).rowCount,
		).toBe(1);
		await seedInsights(pool);
		const insights = await context.request.get("/api/rpc/userInsights/read");
		expect(insights.status()).toBe(200);
		const payload = await insights.text();
		expect(payload).toContain('"tiles"');
		expect(payload).not.toMatch(
			/"(?:name|email|\w*id|ip(?:Address)?|userAgent|user_agent|username)"\s*:|@|Mozilla\/|\b\d{1,3}(?:\.\d{1,3}){3}\b/iu,
		);
		const page = await context.newPage();
		await page.route("**/*", (requestRoute) => {
			const url = new URL(requestRoute.request().url());
			return url.origin === baseURL ? requestRoute.continue() : requestRoute.abort();
		});
		await page.goto(`${route}?locale=en-US`);
		await expect(page.getByRole("link", { name: "Users", exact: true })).toHaveAttribute("aria-current", "page");
		await expect(page.getByRole("table", { name: "Users by country" })).toContainText("Saudi Arabia");
		await expect(page.getByRole("table", { name: "New users per week" })).toContainText("Week starting");
		await expect(page.getByRole("heading", { name: "Sign-up steps" })).toBeVisible();
		await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
		await page.getByRole("button", { name: "Collapse sidebar" }).click();
		await expect(page.getByRole("link", { name: "Users", exact: true })).toHaveAttribute("aria-current", "page");
		await page.getByRole("button", { name: "Expand sidebar" }).click();
		const marker = page.locator("circle[tabindex]").first();
		await marker.focus();
		await expect(marker).toBeFocused();
		await expect(page.locator("figure [role=status]")).toContainText(/\d/u);
		const output = process.env.E2E_PUBLIC_EVIDENCE_DIR;
		if (output) await mkdir(output, { recursive: true });
		for (const locale of ["ar-SA", "en-US"]) {
			const title = locale === "ar-SA" ? "المستخدمون" : "Users";
			for (const [width, height] of [
				[1440, 900],
				[1366, 768],
				[1920, 1080],
				[390, 844],
			]) {
				await page.setViewportSize({ width, height });
				await page.goto(`${route}?locale=${locale}`);
				await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
				await expect(page.getByRole("table", { name: /Users by country|المستخدمون حسب البلد/u })).toBeVisible();
				await expect(page).toHaveTitle(new RegExp("^" + title + " —"));
				const table = page.getByRole("table", { name: /Users by country|المستخدمون حسب البلد/u });
				await expect(table.locator("tbody tr").last()).toContainText(locale === "ar-SA" ? "غير معروف" : "Unknown");
				await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar-SA" ? "rtl" : "ltr");
				const dates = await page
					.locator("time[datetime]")
					.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().x));
				expect(dates).toHaveLength(8);
				expect(dates[0] < dates[7]).toBe(locale === "en-US");
				await settleScreen(page);
				expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
				if (output) await page.screenshot({ path: join(output, `users-${locale}-${width}x${height}.png`) });
				if (output && (width === 1440 || width === 390)) {
					await page.locator('[data-slot="dashboard-scroll-panel"]').evaluate((panel) => {
						panel.scrollTop = panel.scrollHeight;
					});
					await page.screenshot({ path: join(output, `users-${locale}-${width}x${height}-details.png`) });
				}
				if (width === 390) {
					await expect(page.locator('[data-slot="header-account"]')).toHaveAttribute("aria-current", "page");
					await page.locator('[data-slot="header-account"]').click();
					await expect(page.getByRole("menuitem", { name: title })).toBeVisible();
				}
			}
			await page.setViewportSize({ width: 1440, height: 900 });
			await page.emulateMedia({ colorScheme: "dark" });
			await page.goto(`${route}?locale=${locale}`);
			await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
			await expect(page.getByRole("table", { name: /Users by country|المستخدمون حسب البلد/u })).toBeVisible();
			await settleScreen(page);
			if (output) await page.screenshot({ path: join(output, `users-${locale}-dark.png`) });
			await page.emulateMedia({ colorScheme: "light" });
		}
		const rpc = /\/api\/rpc\//u;
		await page.route(rpc, async (intercept) => {
			const request = intercept.request();
			if (!request.url().includes("/userInsights/read") && !request.postData()?.includes("/userInsights/read")) {
				await intercept.fallback();
				return;
			}
			const response = await intercept.fetch();
			const body = await response.text();
			expect(body).toMatch(/"tiles":\{"total":\d+/u);
			const headers = response.headers();
			delete headers["content-length"];
			delete headers["content-encoding"];
			await intercept.fulfill({
				response,
				headers,
				body: body.replace(/("tiles":\{"total":)\d+/u, (_match, prefix: string) => `${prefix}0`),
			});
		});
		for (const [locale, message] of [
			["ar-SA", "لا يوجد مستخدمون بعد"],
			["en-US", "No users yet"],
		]) {
			await page.goto(`${route}?locale=${locale}`);
			await expect(page.getByText(message)).toBeVisible();
			if (output) await page.screenshot({ path: join(output, `users-empty-${locale}.png`) });
		}
		await page.unroute(rpc);
		if (!localHarness) return;

		const runtime = new URL(process.env.DATABASE_URL ?? "invalid:").username;
		if (!/^ci_browser_runtime_[0-9]+_[0-9a-f]{6}$/u.test(runtime)) throw new Error("Browser runtime role required");
		await pool.query(`REVOKE EXECUTE ON FUNCTION public.master_cv_admin_user_insights() FROM "${runtime}"`);
		try {
			for (const [locale, message] of [
				["ar-SA", "تعذّر تحميل إحصاءات المستخدمين"],
				["en-US", "Couldn’t load user insights"],
			]) {
				await page.goto(`${route}?locale=${locale}`);
				await expect(page.getByText(message)).toBeVisible();
				if (output) await page.screenshot({ path: join(output, `users-error-${locale}.png`) });
			}
		} finally {
			await pool.query(`GRANT EXECUTE ON FUNCTION public.master_cv_admin_user_insights() TO "${runtime}"`);
		}
		await page.getByRole("button", { name: "Try again" }).click();
		await expect(page.getByRole("table", { name: "Users by country" })).toBeVisible();
	} finally {
		await browser.close();
		await request.dispose();
		await adminRequest.dispose();
		await pool.query(
			'DELETE FROM public."user" WHERE (email, username) IN (SELECT * FROM unnest($1::text[], $2::text[]))',
			[
				[
					admin.email,
					normalAccount.email,
					...Array.from({ length: 40 }, (_, n) => `insights-fixture-${n + 1}@example.test`),
				],
				[admin.username, normalAccount.username, ...Array.from({ length: 40 }, (_, n) => `insights-fixture-${n + 1}`)],
			],
		);
		await pool.end();
	}
});
