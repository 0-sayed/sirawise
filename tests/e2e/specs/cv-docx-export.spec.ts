import type { Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { createSampleResumeFromDashboard } from "../fixtures/resume";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";
import { variantClient } from "../fixtures/variants";

const copy = {
	"en-US": {
		entry: "More download formats",
		mobileEntry: "Download PDF",
		unavailable: "Word file (DOCX) · Not available yet",
		word: "Word (DOCX) file",
		download: "Download Word",
		preparing: "Preparing Word file…",
		failed: "The Word file could not be generated. Try again or download PDF instead.",
		retry: "Try again",
		fallback: "Download PDF instead",
	},
	"ar-SA": {
		entry: "المزيد من صيغ التحميل",
		mobileEntry: "تنزيل PDF",
		unavailable: "ملف Word (DOCX) · غير متاح بعد",
		word: "ملف Word (DOCX)",
		download: "تنزيل ملف Word",
		preparing: "جارٍ تجهيز ملف Word…",
		failed: "تعذّر إنشاء ملف Word. حاول مرة أخرى أو نزّل ملف PDF بدلًا منه.",
		retry: "حاول مرة أخرى",
		fallback: "قم بتنزيل PDF بدلاً من ذلك",
	},
} as const;

async function capture(page: Page, name: string) {
	const directory = process.env.E2E_PUBLIC_EVIDENCE_DIR;
	if (directory) await page.screenshot({ path: join(directory, name + ".png"), animations: "disabled" });
}

for (const locale of ["en-US", "ar-SA"] as const) {
	for (const width of [1440, 390]) {
		test(`owner Word export at ${locale} ${width}`, async ({ authPage: page }, info) => {
			const labels = copy[locale];
			const arabic = locale === "ar-SA";
			const name = arabic ? "مرشح تجريبي" : "Synthetic Word Candidate";
			const id = `word-${locale}-${width}`;
			await page.setViewportSize({ width, height: 1000 });
			await createSampleResumeFromDashboard(page, info);
			const resumeId = new URL(page.url()).pathname.split("/").at(-1);
			if (!resumeId) throw new Error("The builder did not open a CV");
			const api = variantClient(page);
			const current = await api.resume.getById({ id: resumeId });
			const data = structuredClone(current.data);
			data.metadata.template = "onyx";
			data.metadata.page.locale = locale;
			data.basics.name = name;
			data.basics.email = "word-sample@example.test";
			await api.resume.update({ id: resumeId, data, expectedUpdatedAt: current.updatedAt });
			await page.context().addCookies([{ name: "locale", value: locale, url: new URL(page.url()).origin }]);
			const openDownload = async () => {
				await page.reload();
				await settleScreen(page);
				if (width === 1440) await expect(page.locator('[data-resume-preview-template="onyx"]').first()).toBeVisible();
				await page
					.getByRole("button", { name: width === 390 ? labels.mobileEntry : labels.entry, exact: true })
					.click();
				return page.locator('[data-slot="editor-panel"]');
			};
			const flags = await page.request.get("/api/openapi/flags");
			await expect(flags).toBeOK();
			expect(await flags.json()).toMatchObject({ resumeDocxAvailable: false });
			expect((await page.request.get(`/api/openapi/resumes/${resumeId}/exports/docx`)).status()).toBe(403);

			let panel = await openDownload();
			await expect(page.locator("html")).toHaveAttribute("dir", arabic ? "rtl" : "ltr");
			await expect(panel.getByRole("radio").first()).toHaveAttribute("aria-checked", "true");
			await expect(panel.getByText(labels.unavailable, { exact: true })).toBeVisible();
			await expect(panel.getByRole("radio", { name: /Word/ })).toHaveAttribute("aria-disabled", "true");
			await capture(page, id + "-unavailable");

			let holdCapability = false;
			const capability = Promise.withResolvers<void>();
			await page.route("**/api/rpc/flags/get", async (route) => {
				if (holdCapability) await capability.promise;
				const response = await route.fetch();
				const body = await response.json();
				body.json.resumeDocxAvailable = true;
				await route.fulfill({ response, json: body });
			});
			panel = await openDownload();
			await panel.getByText(labels.word, { exact: true }).click();
			const radio = panel.getByRole("radio", { name: /Word/ });
			await expect(radio).toHaveAttribute("aria-checked", "true");
			await expect(radio.getByText(".docx", { exact: true })).toBeVisible();
			const filename = panel.getByRole("textbox", { name: arabic ? "اسم الملف" : "File name", exact: true });
			await filename.fill(name + ".DOCX.docx");
			await filename.press("Tab");
			await expect(filename).toHaveValue(name);
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			await capture(page, id + "-selected");

			const button = panel.getByRole("button", { name: labels.download, exact: true });
			holdCapability = true;
			try {
				await button.click();
				await expect(button).toHaveAttribute("aria-busy", "true");
				await expect(button).toBeDisabled();
				await expect(button.locator('[data-slot="action-feedback"]')).toContainText(labels.preparing);
				await capture(page, id + "-preparing");
				await page.evaluate(() => {
					const click = HTMLAnchorElement.prototype.click;
					HTMLAnchorElement.prototype.click = function () {
						if (this.download.endsWith(".docx")) {
							HTMLAnchorElement.prototype.click = click;
							throw new Error("Synthetic Word download failure");
						}
						return click.call(this);
					};
				});
			} finally {
				holdCapability = false;
				capability.resolve();
			}

			await expect(panel.getByRole("alert")).toContainText(labels.failed);
			await expect(panel.getByRole("button", { name: labels.fallback, exact: true })).toBeVisible();
			await panel.getByRole("button", { name: labels.fallback, exact: true }).click({ trial: true });
			await capture(page, id + "-failed");
			const event = page.waitForEvent("download");
			await panel.getByRole("button", { name: labels.retry, exact: true }).click();
			const download = await event;
			expect(download.suggestedFilename()).toBe(name + ".docx");
			const xml = execFileSync("unzip", ["-p", await download.path(), "word/document.xml"], { encoding: "utf8" });
			expect(xml).toContain(name);
			expect(xml).toContain("word-sample@example.test");
			expect(xml).not.toContain("<w:tbl>");
			if (arabic) expect(xml).toContain("<w:bidi/>");
		});
	}
}
