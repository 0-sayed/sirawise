import type { E2EAccount } from "../fixtures/data";
import type { Locator, Page, TestInfo } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
// @boundaries-ignore shared test-only PDF reader
import { extractQualificationPdf } from "../../../tooling/document-qualification/extract";
import { copyMessage } from "../fixtures/copy";
import { chooseImportReviewAction, flagImportReviewPage } from "../fixtures/import-review";
import { capturedAuthLink } from "../fixtures/mail";
import { rpcRequestPaths } from "../fixtures/rpc-failure";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";

type Locale = "ar-SA" | "en-US";

async function capture(page: Page, info: TestInfo, locale: Locale, screen: string) {
	await settleScreen(page);
	await expect(page.locator("html")).toHaveAttribute("lang", locale);
	await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar-SA" ? "rtl" : "ltr");
	const layout = await page.evaluate(() => ({
		width: window.innerWidth,
		scrollWidth: document.documentElement.scrollWidth,
		fonts: [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family),
	}));
	expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width);
	expect(layout.fonts).toContain(locale === "ar-SA" ? "IBM Plex Sans Arabic" : "IBM Plex Sans");
	await page.screenshot({ path: info.outputPath(`${screen}.png`), animations: "disabled" });
}

async function startFromLanding(page: Page, account: E2EAccount, locale: Locale, choice: string, info: TestInfo) {
	const password = copyMessage("common.fields.password", locale);
	await page.goto(`/?locale=${locale}`);
	await capture(page, info, locale, "landing");
	await page.locator("[data-landing-hero]").getByRole("link", { name: choice, exact: true }).click();
	await expect(page).toHaveURL(/\/auth\/register/u);
	await capture(page, info, locale, "register");
	await page.getByLabel(copyMessage("auth.email.label", locale), { exact: true }).fill(account.email);
	await page.getByLabel(password, { exact: true }).fill(account.password);
	await page.getByRole("checkbox").check();
	const submittedAt = Date.now();
	await page.getByRole("button", { name: locale === "ar-SA" ? "إنشاء حساب" : "Sign up", exact: true }).click();
	await expect(page).toHaveURL(/\/auth\/verify-email/u);
	await page.goto(await capturedAuthLink(account.email, "verification", submittedAt));
	await expect(page.getByRole("heading", { name: copyMessage("auth.verifyEmail.success", locale) })).toBeVisible();
	await capture(page, info, locale, "verified-sign-in");
	await expect(page.locator('input[name="identifier"]')).toHaveValue(account.email);
	await page.getByLabel(password, { exact: true }).fill(account.password);
	await page.getByRole("button", { name: copyMessage("common.navigation.signIn", locale), exact: true }).click();
	return submittedAt;
}

async function expectDownloadedPdf(page: Page, action: Locator, expected: string[], info: TestInfo) {
	const [download] = await Promise.all([page.waitForEvent("download"), action.click()]);
	const downloadedAt = Date.now();
	expect(await download.failure()).toBeNull();
	expect(download.suggestedFilename()).toMatch(/\.pdf$/u);
	const bytes = await readFile(await download.path());
	expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
	const readers = await extractQualificationPdf(bytes);
	const pdfJs = readers.find((reader) => reader.reader === "pdfjs");
	expect(pdfJs?.status).toBe("complete");
	const text = pdfJs?.text
		.replace(/\p{Bidi_Control}/gu, "")
		.replace(/\s+/gu, " ")
		.normalize("NFC");
	for (const value of expected) expect(text).toContain(value);
	await info.attach("downloaded CV", { body: bytes, contentType: "application/pdf" });
	return { hash: createHash("sha256").update(bytes).digest("hex"), downloadedAt };
}

async function expectOneCv(page: Page, id: string, candidate: string) {
	const list = await page.request.get("/api/openapi/resumes");
	await expect(list).toBeOK();
	const documents = (await list.json()) as { id: string; name: string }[];
	expect(documents).toEqual([expect.objectContaining({ id })]);
	const [document] = documents;
	if (!document) throw new Error("Missing saved CV");
	const saved = await page.request.get(`/api/openapi/resumes/${id}`);
	await expect(saved).toBeOK();
	expect(await saved.json()).toMatchObject({ id, data: { basics: { name: candidate } } });
	return document.name;
}

async function reopenOnlyCv(page: Page, id: string, candidate: string, fullName: string) {
	const documentName = await expectOneCv(page, id, candidate);
	await page.goto("/dashboard");
	await page.getByRole("link", { name: documentName, exact: true }).click();
	await expect(page).toHaveURL(new RegExp(`/builder/${id}(?:[/?]|$)`, "u"));
	await expect(page.getByRole("textbox", { name: fullName, exact: true })).toHaveValue(candidate);
	await expectOneCv(page, id, candidate);
}

function currentId(page: Page, segment: number) {
	const id = new URL(page.url()).pathname.split("/")[segment];
	if (!id) throw new Error("Missing document or import ID");
	return id;
}

for (const locale of ["ar-SA", "en-US"] as const) {
	const ar = locale === "ar-SA";
	const email = copyMessage("auth.email.label", locale);
	const fullName = ar ? "الاسم الكامل" : "Full name";
	const candidate = ar ? "نورة مثال" : "Taylor Example";
	for (const width of [390, 1440]) {
		test.describe(`${locale} at ${width}px`, () => {
			test.use({ viewport: { width, height: 900 }, reducedMotion: "reduce" });

			test("downloads the first guided PDF and reopens the only saved CV", async ({ page, account }, info) => {
				test.setTimeout(90_000);
				const headline = ar ? "محاسب" : "Accountant";
				let creates = 0;
				page.on("request", (request) => {
					if (rpcRequestPaths(request).includes("/api/rpc/resume/create")) creates++;
				});
				const started = await startFromLanding(
					page,
					account,
					locale,
					ar ? "أنشئ سيرة ذاتية جديدة" : "Create a new CV",
					info,
				);
				await expect(page).toHaveURL(/\/cv\/start\?/u);
				await expect(page.getByRole("button", { name: ar ? "ارفع السيرة" : "Upload CV", exact: true })).toHaveCount(0);
				await expect(page.getByRole("dialog")).toHaveCount(0);
				const callback = page.url();
				const title = page.locator("#first-cv-title");
				await expect(title).toBeEnabled();
				await page.reload();
				await expect(title).toBeEnabled();
				await page.locator('footer button[form="guided-cv-form"]').click();
				await expect(title).toBeFocused();
				expect(creates).toBe(0);
				await title.fill(headline);
				await page.locator('footer button[form="guided-cv-form"]').dblclick();
				await expect(page).toHaveURL(/\/guided\/contact/u);
				const id = currentId(page, 2);
				await page.reload();
				await page.getByRole("link", { name: ar ? "رجوع" : "Back", exact: true }).click();
				await expect(page.getByRole("textbox", { name: ar ? "المسمى الوظيفي" : "Job title", exact: true })).toHaveValue(
					headline,
				);
				await page.locator('footer button[type="submit"]').click();
				await expect(page).toHaveURL(/\/guided\/contact/u);
				expect(creates).toBe(1);
				await page.getByRole("textbox", { name: fullName, exact: true }).fill(candidate);
				await page.getByRole("textbox", { name: email, exact: true }).fill(account.email);
				const steps = page.getByRole("navigation", { name: ar ? "خطوات بناء السيرة" : "CV builder steps" });
				const picker = steps.locator("select:visible");
				if (await picker.count()) await picker.selectOption("review");
				else await steps.getByRole("link", { name: ar ? /المراجعة والتنزيل/u : /Review and download/u }).click();
				await expect(page).toHaveURL(/\/guided\/review/u);
				const checked = page.locator("[data-pdf-bytes-hash]");
				await expect(checked).toHaveAttribute("data-pdf-bytes-hash", /^[a-f0-9]{64}$/u);
				await capture(page, info, locale, "guided-review");
				if (width === 390) {
					const footer = page.locator("footer");
					const pdfName = ar ? "تنزيل PDF مجانًا" : "Download PDF free";
					const pdf = footer.getByRole("button", { name: pdfName, exact: true });
					await expect(pdf).toHaveAccessibleName(pdfName);
					await expect(pdf.locator('[data-slot="action-label"] > span:not([aria-hidden]):visible')).toHaveText("PDF");
					await expect(footer.getByRole("button", { name: ar ? /تنزيل.*Word/u : "Download Word" })).toBeVisible();
					const freeNote = page
						.getByRole("region", { name: ar ? "قابلية قراءة PDF" : "PDF readability", exact: true })
						.locator("p:not(details p)")
						.filter({ hasText: copyMessage("landing.pricing.free.pdf", locale) });
					await expect(freeNote).toBeInViewport();
					await expect(freeNote).toContainText(copyMessage("landing.pricing.free.name", locale));
				}
				const { hash, downloadedAt } = await expectDownloadedPdf(
					page,
					page.getByRole("button", { name: ar ? "تنزيل PDF مجانًا" : "Download PDF free", exact: true }),
					[candidate, headline, account.email],
					info,
				);
				await expect(checked).toHaveAttribute("data-pdf-bytes-hash", hash);
				info.annotations.push({
					type: "first PDF journey time",
					description: `${downloadedAt - started} ms from signup submission to download`,
				});

				await page
					.getByRole("link", { name: ar ? "مستنداتي" : "My documents", exact: true })
					.last()
					.click();
				await expect(page).toHaveURL(/\/dashboard/u);
				await reopenOnlyCv(page, id, candidate, fullName);
				await page.goto(callback);
				const resumeExisting = page.getByRole("alert").getByRole("button", {
					name: ar ? "فتح السيرة الحالية" : "Open existing CV",
					exact: true,
				});
				await expect(resumeExisting).toBeEnabled();
				await expect(title).toHaveCount(0);
				await resumeExisting.click();
				await expect(page).toHaveURL(new RegExp(`/builder/${id}(?:[/?#]|$)`, "u"));
				expect(creates).toBe(1);
			});

			test("resumes an interrupted import with its edit and original before saving and downloading", async ({
				page,
				account,
			}, info) => {
				test.setTimeout(90_000);
				await startFromLanding(page, account, locale, ar ? "ارفع السيرة" : "Upload CV", info);
				const upload = page.getByRole("dialog", { name: ar ? "حسّن سيرتي الذاتية الحالية" : "Improve my existing CV" });
				const file = ar ? "ar.pdf" : "en.pdf";
				await upload.locator('input[type="file"]').setInputFiles(`tooling/document-qualification/native/${file}`);
				await upload
					.getByRole("button", { name: ar ? "متابعة إلى المراجعة" : "Continue to review", exact: true })
					.click();
				await expect(page).toHaveURL(/\/dashboard\/import\/[\w-]+/u);
				const reviewPath = new URL(page.url()).pathname;
				const flowId = currentId(page, 3);
				const name = page.getByLabel(fullName, { exact: true });
				await expect(name).toHaveValue(ar ? "أحمد العتيبي" : "Ada Lovelace");
				await name.fill(candidate);
				await chooseImportReviewAction(page, copyMessage("review.import.leaveDraft", locale), ar);
				await expect(page).toHaveURL(/\/dashboard(?:\?|$)/u);
				const before = await page.request.get("/api/openapi/resumes");
				await expect(before).toBeOK();
				expect(await before.json()).toEqual([]);
				await flagImportReviewPage(page, flowId, 1);
				const resume = page.getByRole("link", { name: copyMessage("review.import.resumeDraft", locale), exact: true });
				await expect(resume).toHaveAccessibleDescription(file);
				await resume.click();
				await expect(page).toHaveURL((url) => url.pathname === reviewPath);
				await expect(name).toHaveValue(candidate);
				await capture(page, info, locale, "resumed-import");
				const flagged = page.getByText(copyMessage("review.import.pendingPages", locale), { exact: true });
				await expect(flagged).toBeVisible();
				const sourceLabel = copyMessage("review.import.copyazH8AS", locale);
				if (width === 390) await page.getByRole("tab", { name: sourceLabel, exact: true }).click();
				const original = page.getByRole("region", { name: sourceLabel, exact: true });
				const canvas = original.locator("canvas");
				await canvas.scrollIntoViewIfNeeded();
				await expect(canvas).toBeInViewport();
				await capture(page, info, locale, "original-pdf");
				await original
					.getByRole("button", { name: copyMessage("review.import.confirmPage", locale), exact: true })
					.click();
				await expect(flagged).toHaveCount(0);
				const sections = page.getByRole("tablist", { name: ar ? "أقسام المراجعة" : "Review sections" });
				for (const section of await sections.getByRole("tab").all()) {
					await section.click();
					await page.getByRole("button", { name: ar ? "تأكيد القسم" : "Confirm section", exact: true }).click();
				}
				await page.getByRole("button", { name: copyMessage("review.import.createOnly", locale), exact: true }).click();
				await expect(page).toHaveURL(/\/builder\/[^/?]+/u);
				const id = currentId(page, 2);
				await page.getByRole("button", { name: ar ? "تنزيل PDF" : "Download PDF", exact: true }).click();
				const download = page.getByRole("tabpanel", { name: ar ? "تنزيل" : "Download", exact: true });
				await expect(download).toBeVisible();
				await expectDownloadedPdf(
					page,
					download.getByRole("button", { name: ar ? "تحميل PDF" : "Download PDF", exact: true }),
					[candidate, "synthetic@example.test"],
					info,
				);
				await reopenOnlyCv(page, id, candidate, fullName);
			});
		});
	}
}
