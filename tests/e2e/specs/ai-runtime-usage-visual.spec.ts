import type { Route } from "@playwright/test";
import { copyMessage } from "../fixtures/copy";
import { createSampleResumeFromDashboard } from "../fixtures/resume";
import { captureReviewDirection, openReview } from "../fixtures/reviewable-ai";
import { failRpcRead, mockRpcReads, rpcRequestPaths } from "../fixtures/rpc-failure";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

for (const locale of ["en-US", "ar-SA"] as const)
	for (const width of [1440, 1366, 390]) {
		test(`assistant notices ${locale} ${width}`, async ({ authPage: page, baseURL }, testInfo) => {
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: width === 390 ? 844 : width === 1366 ? 768 : 900 });
			await page.request.post("/api/auth/update-user", {
				headers: { origin: baseURL ?? "http://localhost:3030" },
				data: { uiLocale: locale },
			});
			await createSampleResumeFromDashboard(page, testInfo);
			await page.reload();
			await openReview(page, width, "ai");
			await expect(page.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
			const notEnabled = page.locator('[data-slot="alert"][data-variant="info"]').filter({
				hasText: ar ? "المساعد غير متاح حاليًا" : "The assistant is currently unavailable",
			});
			await expect(notEnabled).toBeVisible();
			await expect(page.getByRole("region", { name: ar ? "خطة البداية" : "Start plan", exact: true })).toHaveCount(0);
			await notEnabled.scrollIntoViewIfNeeded();
			await settleScreen(page);
			expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain(
				ar ? "IBM Plex Sans Arabic" : "IBM Plex Sans",
			);
			expect(
				await page.evaluate(
					(family) =>
						document.fonts.check(`14px "${family}"`, family === "IBM Plex Sans Arabic" ? "العربية" : "Resume"),
					ar ? "IBM Plex Sans Arabic" : "IBM Plex Sans",
				),
			).toBe(true);
			await page.screenshot({ path: testInfo.outputPath("not-enabled.png") });
			// Presentation-only doubles. They do not register handlers or enable server-side processing.
			for (const state of ["unavailable", "exhausted", "busy"] as const) {
				const restore = await mockRpcReads(page, {
					"ai/availability": {
						state: state === "unavailable" ? "unavailable" : "ready",
						reason: state === "unavailable" ? "WORKER_UNAVAILABLE" : null,
					},
					"ai/usage/get": {
						plan: "start",
						operations: { limit: 5, used: state === "busy" ? 4 : 5, reserved: state === "busy" ? 1 : 0, remaining: 0 },
						baseCvs: { limit: 1, used: 1 },
					},
				});
				await page.reload();
				await openReview(page, width, "ai");
				const text =
					state === "unavailable"
						? ar
							? "الذكاء الاصطناعي غير متاح في هذه البيئة."
							: "AI is not available in this environment."
						: copyMessage(state === "exhausted" ? "allowance.ai.title" : "allowance.concurrent.title", locale);
				for (const reviewType of ["wording", "summary"] as const) {
					const name = copyMessage(`review.type.${reviewType}`, locale);
					await page.getByRole("tab", { name, exact: true }).click();
					const panel = page.getByRole("tabpanel", { name, exact: true });
					const notice = panel.getByText(text, { exact: true });
					await expect(notice).toBeVisible();
					await expect(page.getByText(text, { exact: true }).filter({ visible: true })).toHaveCount(1);
					const wordingAction = ar ? "مراجعة الصياغة" : "Review wording";
					const start = panel.getByRole("button", {
						name: reviewType === "wording" ? wordingAction : copyMessage("review.summary.launch", locale),
						exact: true,
					});
					if (state === "unavailable") {
						await expect(start).toHaveCount(0);
						await expect(panel.getByRole("button", { name: /^(Retry|إعادة المحاولة)$/u })).toBeVisible();
					} else {
						await expect(start).toBeDisabled();
						await expect(panel.getByRole("alert").filter({ hasText: text })).toBeVisible();
					}
					await notice.scrollIntoViewIfNeeded();
					await expect(page.getByRole("button", { name: /View plans|عرض الخطط/u })).toHaveCount(0);
					await settleScreen(page);
					if (reviewType === "wording") await page.screenshot({ path: testInfo.outputPath(`${state}.png`) });
					expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
				}
				await restore();
			}
			await page.goto("/dashboard");
			await page.goto(`/cv/start?cvIntent=create&locale=${locale}`);
			const limitNotice = page.getByRole("alert").filter({ hasText: copyMessage("allowance.base.title", locale) });
			await expect(limitNotice).toBeVisible();
			await limitNotice.scrollIntoViewIfNeeded();
			await settleScreen(page);
			await page.screenshot({ path: testInfo.outputPath("base-limit.png") });
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			const recover = limitNotice.getByRole("button", { name: ar ? "فتح السيرة الحالية" : "Open existing CV" });
			await recover.focus();
			await expect(recover).toBeFocused();
		});

		test(`Start usage in both reviews ${locale} ${width}`, async ({ authPage: page, baseURL }, info) => {
			test.slow();
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: width === 390 ? 844 : width === 1366 ? 768 : 900 });
			await expect(
				await page.request.post("/api/auth/update-user", {
					headers: { origin: baseURL ?? "http://localhost:3030" },
					data: { uiLocale: locale },
				}),
			).toBeOK();
			await createSampleResumeFromDashboard(page, info);
			const editor = new URL(page.url()).pathname;
			// Usage is visible in the editor when writing assistance is available.
			const available = { "ai/availability": { state: "ready", reason: null } };
			await mockRpcReads(page, available);
			const panel = page.getByRole("region", { name: ar ? "خطة البداية" : "Start plan", exact: true });
			const status = panel.getByRole("status");
			const remaining = (count: number) =>
				ar ? `عمليات الذكاء الاصطناعي المتبقية: ${count}` : `${count} AI operations left`;
			const openUsage = async (surface: "editor" | "guided") => {
				await page.goto(`${editor}${surface === "guided" ? "/guided/review" : ""}`);
				if (surface === "editor") await openReview(page, width, "ai");
				else await page.getByText(ar ? "المزيد من الخيارات" : "More options", { exact: true }).click();
				await expect(page.locator("html")).toHaveAttribute("dir", ar ? "rtl" : "ltr");
				await expect(panel).toBeVisible();
			};
			for (const surface of ["editor", "guided"] as const) {
				const capture = async (state: string) => {
					if (surface === "guided" && width > 390) {
						await expect(page.locator('[data-slot="guided-preview-pages"] canvas').first()).toBeVisible();
					}
					await settleScreen(page);
					const desktopReview = surface === "guided" && width > 390;
					if (desktopReview) {
						const scroll = page.locator('[data-slot="guided-review-scroll"]');
						await scroll.evaluate((element) => element.scrollTo({ top: 0, behavior: "instant" }));
						await expect(page.locator("#guided-completion")).toBeInViewport({ ratio: 1 });
						const templates = page.getByRole("group", { name: ar ? "قالب السيرة الذاتية" : "CV template" });
						await templates.scrollIntoViewIfNeeded();
						await expect(templates).toBeInViewport({ ratio: 1 });
						await panel.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
						expect(
							await scroll.evaluate(
								(element) =>
									(element.previousElementSibling?.getBoundingClientRect().bottom ?? Infinity) <=
									element.getBoundingClientRect().top,
							),
						).toBe(true);
						await expect(page.locator("#guided-completion")).toBeInViewport({ ratio: 1 });
					} else {
						await panel.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
					}
					await expect(panel).toBeInViewport({ ratio: 0.98 });
					const dimensions = await page.evaluate(() => ({
						overflowX: document.documentElement.scrollWidth - innerWidth,
						overflowY: document.documentElement.scrollHeight - innerHeight,
					}));
					expect(dimensions.overflowX).toBeLessThanOrEqual(0);
					if (width > 390) expect(dimensions.overflowY).toBeLessThanOrEqual(0);
					await captureReviewDirection(page, info, `${surface}-usage-${state}`);
				};
				const releaseUsage = Promise.withResolvers<void>();
				const holdUsage = async (route: Route) => {
					if (rpcRequestPaths(route.request()).includes("/api/rpc/ai/usage/get")) await releaseUsage.promise;
					await route.fallback();
				};
				await page.route("**/api/rpc/**", holdUsage);
				try {
					await openUsage(surface);
					await expect(status).toHaveText(ar ? "جارٍ تحميل استخدام خطة البداية…" : "Loading Start usage…");
					await capture("loading");
				} finally {
					releaseUsage.resolve();
					await page.unroute("**/api/rpc/**", holdUsage);
				}
				await expect(status).toContainText(remaining(5));
				await capture("zero-used");
				const restoreFailure = await failRpcRead(page, "ai/usage/get", available);
				await openUsage(surface);
				const error = panel.getByRole("alert");
				await expect(error).toContainText(ar ? "بيانات استخدام خطة البداية غير متاحة." : "Start usage is unavailable.");
				await expect(status).toHaveCount(0);
				await capture("service-failure");
				await restoreFailure();
				await error.getByRole("button", { name: /^(Retry|إعادة المحاولة)$/u }).click();
				await expect(status).toContainText(remaining(5));

				for (const limit of [5, null]) {
					const restore = await mockRpcReads(page, {
						...available,
						"ai/usage/get": {
							plan: "start",
							operations: { limit, used: limit ?? 0, reserved: 0, remaining: limit === null ? null : 0 },
							baseCvs: { limit: limit === null ? null : 1, used: 1 },
						},
					});
					await openUsage(surface);
					const limitNotice = (surface === "guided" ? panel : page)
						.getByRole("alert")
						.filter({ hasText: copyMessage("allowance.ai.title", locale) });
					if (limit === null) {
						await expect(status).toContainText(ar ? "عمليات ذكاء اصطناعي بلا حد" : "Unlimited AI operations");
						await expect(limitNotice).toHaveCount(0);
					} else {
						await expect(status).toContainText(remaining(0));
						await expect(limitNotice.first()).toBeVisible();
					}
					await capture(limit === null ? "unlimited" : "limit-reached");
					await restore();
				}
			}
		});
	}
