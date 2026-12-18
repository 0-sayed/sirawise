import type { Page } from "@playwright/test";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { copyMessage } from "../fixtures/copy";
import { openSidebarSection } from "../fixtures/resume";
import { mockRpcReads } from "../fixtures/rpc-failure";
import { expect, test } from "../fixtures/test";

const flow = /\/builder\/([^/]+)\/guided\/contact(?:\?|$)/;
const previewViewports = [
	{ width: 1440, height: 900 },
	{ width: 1366, height: 768 },
	{ width: 1150, height: 930 },
	{ width: 390, height: 844 },
];

async function expectPreviewFit(page: Page, fitHeight = false) {
	const viewport = page.viewportSize();
	const pane = page.locator('[data-slot="guided-preview-pages"]:visible');
	const canvas = pane.locator('[data-resume-preview-template][aria-hidden="false"] canvas').first();
	await expect(canvas).toBeVisible();
	await expect
		.poll(() =>
			canvas.evaluate(
				(element, { fitHeight, viewport }) => {
					if (viewport && (innerWidth !== viewport.width || innerHeight !== viewport.height)) return Infinity;
					const region = element.closest<HTMLElement>('[data-slot="guided-preview-pages"]');
					if (!region) throw new Error("Missing preview region");
					const style = getComputedStyle(region);
					const width =
						region.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
					const height =
						region.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
					const preview = element.getBoundingClientRect();
					const area = region.getBoundingClientRect();
					const pageRatio = 595.28 / 841.89;
					const expectedWidth = fitHeight ? Math.min(width, height * pageRatio) : width;
					return Math.max(
						Math.abs(preview.width - expectedWidth),
						Math.abs(preview.x + preview.width / 2 - area.x - area.width / 2),
						fitHeight ? Math.abs(preview.y + preview.height / 2 - area.y - area.height / 2) : 0,
					);
				},
				{ fitHeight, viewport },
			),
		)
		.toBeLessThanOrEqual(10);
}

async function startCv(page: Page, locale: "en-US" | "ar-SA" = "en-US") {
	await page.goto(`/cv/start?locale=${locale}`);
	const create = page.getByRole("button", {
		name: locale === "ar-SA" ? /^أنشئ سيرة ذاتية جديدة/u : /^Create a new CV/u,
	});
	await create.click();
	await expect(page.locator("#first-cv-title")).toBeEnabled();
	await page.locator("#first-cv-title").fill("Synthetic operations analyst");
	await page.locator('footer button[form="guided-cv-form"]').click();
	await expect(page).toHaveURL(flow);
	const [, id] = new URL(page.url()).pathname.match(flow) ?? [];
	if (!id) throw new Error("Missing resume ID");
	await page.goto(`/builder/${id}/guided/job-title?locale=${locale}`);
	return id;
}

async function savedCv(page: Page, id: string) {
	const response = await page.request.get(`/api/openapi/resumes/${id}`);
	await expect(response).toBeOK();
	return (await response.json()) as { data: ResumeData; updatedAt: string };
}

async function editorRoundTrip(page: Page, step: string, edit?: () => Promise<void>) {
	await page.getByRole("link", { name: "Full editor", exact: true }).click();
	await expect(page).toHaveURL(/\/builder\/[^/?]+\?/u);
	await edit?.();
	await page.getByRole("button", { name: /^Document menu:/ }).click();
	await page.getByRole("menuitem", { name: "Guided builder", exact: true }).click();
	await expect(page).toHaveURL(new RegExp(`/guided/${step}`));
	await page.reload();
	await expect(page.locator("#guided-step-title")).toBeVisible();
}

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`fits the PDF preview on Start, builder steps and review in ${locale}`, async ({ authPage: page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(`/cv/start?locale=${locale}`);
		for (const size of previewViewports) {
			await page.setViewportSize(size);
			if (size.width === 390)
				await page.getByRole("button", { name: locale === "ar-SA" ? "المعاينة" : "Preview", exact: true }).click();
			await expectPreviewFit(page, true);
			expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(size.height);
			if (size.width === 390) await page.keyboard.press("Escape");
		}
		await page.goto(`/cv/start?locale=${locale}&cvIntent=create`);
		await expect(page.locator('[data-slot="guided-step-panel"] h1')).toBeVisible();
		await expect(page.locator('footer button[form="guided-cv-form"]')).toBeInViewport({ ratio: 1 });
		await expect(
			page
				.getByRole("combobox", { name: locale === "ar-SA" ? "خطوات بناء السيرة" : "CV builder steps" })
				.locator("option:disabled"),
		).toHaveCount(6);
		expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(844);
		const id = await startCv(page, locale);
		for (const step of ["job-title", "skills", "review"]) {
			await page.goto(`/builder/${id}/guided/${step}?locale=${locale}`);
			for (const size of previewViewports) {
				await page.setViewportSize(size);
				if (size.width === 390) {
					await page.getByRole("button", { name: locale === "ar-SA" ? "المعاينة" : "Preview", exact: true }).click();
				}
				await expectPreviewFit(page);
				expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(size.height);
				if (size.width === 390) await page.keyboard.press("Escape");
			}
		}
	});

	test(`shows the shared limit notice for existing bases above the Start allowance in ${locale}`, async ({
		authPage: page,
	}) => {
		const id = await startCv(page, locale);
		await mockRpcReads(page, {
			"ai/usage/get": {
				plan: "start",
				baseCvs: { limit: 1, used: 105 },
				operations: { limit: 5, used: 5, reserved: 0, remaining: 0 },
			},
		});
		await page.goto(`/cv/start?locale=${locale}`);
		await expect(
			page.getByRole("alert").filter({
				hasText: locale === "ar-SA" ? "وصلت إلى حد السير الرئيسية" : "Main CV limit reached",
			}),
		).toBeVisible();
		await expect(
			page.getByRole("button", { name: locale === "ar-SA" ? "أنشئ سيرة ذاتية جديدة" : "Create a new CV" }),
		).toHaveCount(0);
		await page.goto(`/cv/start?locale=${locale}&cvIntent=create`);
		const notice = page
			.getByRole("alert")
			.filter({ hasText: locale === "ar-SA" ? "وصلت إلى حد السير الرئيسية" : "Main CV limit reached" });
		await expect(notice).toContainText(
			locale === "ar-SA"
				? "تشمل خطتك سيرة ذاتية رئيسية واحدة، ولديك واحدة بالفعل."
				: "Your plan includes one main CV. You already have one.",
		);
		await expect(notice).not.toContainText("105");
		await expect(page.locator("#first-cv-title")).toHaveCount(0);
		await expect(page.locator('footer button[form="guided-cv-form"]')).toHaveCount(0);
		await expect(page.locator("#guided-cv-form")).toHaveCount(0);
		await expect(
			page.getByRole("button", { name: locale === "ar-SA" ? "إنشاء نسخة لوظيفة" : "Make a copy for a job" }),
		).toBeVisible();
		const existing = notice.getByRole("button", {
			name: locale === "ar-SA" ? "فتح السيرة الحالية" : "Open existing CV",
			exact: true,
		});
		await expect(existing).toBeInViewport();
		await existing.click();
		await expect(page).toHaveURL(new RegExp(`/builder/${id}(?:[/?]|$)`));
		await expect(await (await page.request.get("/api/openapi/resumes")).json()).toHaveLength(1);
	});

	for (const width of [390, 1440]) {
		test(`shows named steps and adds only chosen skills at ${width}px in ${locale}`, async ({ authPage: page }) => {
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 900 });
			const id = await startCv(page, locale);
			const nav = page.getByRole("navigation", { name: ar ? "خطوات بناء السيرة" : "CV builder steps" });
			const labels = ar
				? ([
						"المسمى الوظيفي",
						"بيانات التواصل",
						"الخبرة",
						"التعليم",
						"المهارات",
						"النبذة المهنية",
						"المراجعة والتنزيل",
					] as const)
				: ([
						"Job title",
						"Contact details",
						"Experience",
						"Education",
						"Skills",
						"Professional summary",
						"Review and download",
					] as const);
			const picker = nav.locator("select:visible");
			const steps = width === 390 ? picker.getByRole("option") : nav.getByRole("link");
			await expect(steps).toHaveCount(labels.length);
			for (const [index, label] of labels.entries()) {
				await expect(steps.nth(index)).toContainText(label);
				if (width !== 390) await expect(steps.nth(index)).toBeInViewport({ ratio: 1 });
			}
			if (width === 390) await expect(picker).toHaveValue("job-title");
			else await expect(steps.first()).toHaveAttribute("aria-current", "step");

			// Enter an alias in one language and pick suggestions in the other, independently of the interface.
			const title = ar ? "Sr. Software Engiener" : "مديره المشأريع";
			await page.getByRole("textbox", { name: labels[0], exact: true }).fill(title);
			await page.getByRole("combobox", { name: ar ? "لغة السيرة الذاتية" : "CV language" }).click();
			await page.getByRole("option", { name: ar ? /en-US/u : /ar-SA/u }).click();
			const skills = nav.getByRole("link", { name: labels[4] });
			if (width === 390) {
				await picker.selectOption("skills");
				await expect(picker).toHaveValue("skills");
			} else {
				await skills.click();
				await expect(skills).toHaveAttribute("aria-current", "step");
			}
			await expect(page.getByText(ar ? "أضف 8 إلى 10 مهارات." : "Add 8 to 10 skills.", { exact: true })).toBeVisible();
			const name = ar ? "Software testing" : "تخطيط المشاريع";
			const other = ar ? "اختبار البرمجيات" : "Project planning";
			const suggestion = page.getByRole("button", { name, exact: true });
			await expect(suggestion).toBeInViewport();
			await expect(page.getByRole("button", { name: other, exact: true })).toHaveCount(0);
			expect((await savedCv(page, id)).data.sections.skills.items).toEqual([]);

			if (width === 390) await suggestion.click();
			else await suggestion.press("Enter");
			await expect(suggestion).toHaveCount(0);
			const custom = page.getByRole("textbox", { name: ar ? "مهارة أخرى" : "Custom skill", exact: true });
			const customName = ar ? "Synthetic accessibility review" : "تدقيق تجريبي";
			await custom.fill(customName);
			await custom.press("Enter");
			if (width === 390) await picker.selectOption("summary");
			else await nav.getByRole("link", { name: labels[5] }).click();
			await expect(page).toHaveURL(/\/guided\/summary/u);
			const saved = (await savedCv(page, id)).data;
			expect(saved.basics.headline).toBe(title);
			expect(saved.sections.skills.items.map((item) => item.name)).toEqual([name, customName]);
		});
	}
}

test("creates one CV and keeps edits across reloads and editor switches", async ({ authPage: page }) => {
	const id = await startCv(page);
	const resumes = await page.request.get("/api/openapi/resumes");
	await expect(resumes).toBeOK();
	expect(await resumes.json()).toEqual([expect.objectContaining({ id })]);

	const jobTitle = page.getByRole("textbox", { name: "Job title", exact: true });
	await jobTitle.clear();
	await page.getByRole("button", { name: "Next: Contact details" }).click();
	await expect(jobTitle).toBeFocused();
	await expect(page.getByText("Enter a job title to continue.")).toBeVisible();
	await jobTitle.fill("Synthetic Operations Analyst");
	await page.getByRole("combobox", { name: "CV language" }).click();
	await page.getByRole("option", { name: /ar-SA/ }).click();
	await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
	await page.getByRole("button", { name: "Next: Contact details" }).click();
	await expect(page).toHaveURL(/\/guided\/contact/);

	const name = page.getByRole("textbox", { name: "Full name", exact: true });
	await name.fill("  ");
	await page.getByRole("button", { name: "Next: Experience" }).click();
	await expect(name).toBeFocused();
	await expect(name).toHaveAttribute("aria-invalid", "true");
	await expect(page.getByText("Enter a name.", { exact: true })).toBeVisible();
	await expect(page).toHaveURL(/\/guided\/contact/);

	const contact = {
		"Full name": "Example Candidate",
		"Email address": "candidate@example.test",
		"Phone (optional)": "+966551234567",
		"City (optional)": "Riyadh",
		"Professional link (optional)": "https://example.test",
	};
	const email = page.getByRole("textbox", { name: "Email address", exact: true });
	await name.fill(contact["Full name"]);
	await email.fill("candidate@");
	await page.getByRole("button", { name: "Next: Experience" }).click();
	await expect(email).toBeFocused();
	await expect(page).toHaveURL(/\/guided\/contact/);
	for (const [label, value] of Object.entries(contact)) {
		await page.getByRole("textbox", { name: label, exact: true }).fill(value);
	}

	await page.getByRole("link", { name: "Full editor", exact: true }).click();
	await expect(page).toHaveURL(new RegExp(`/builder/${id}\\?`));
	const fullHeadline = page.getByRole("textbox", { name: "Headline", exact: true });
	await expect(fullHeadline).toHaveValue("Synthetic Operations Analyst");
	await fullHeadline.fill("Synthetic Program Analyst");
	await page.getByRole("button", { name: /^Document menu:/ }).click();
	await page.getByRole("menuitem", { name: "Guided builder", exact: true }).click();
	await expect(page).toHaveURL(/\/guided\/contact/);
	await page.reload();
	for (const [label, value] of Object.entries(contact)) {
		await expect(page.getByRole("textbox", { name: label, exact: true })).toHaveValue(value);
	}
	await page.getByRole("link", { name: "Back", exact: true }).click();
	await expect(jobTitle).toHaveValue("Synthetic Program Analyst");
	await page.reload();
	await expect(jobTitle).toHaveValue("Synthetic Program Analyst");

	const saved = await page.request.get(`/api/openapi/resumes/${id}`);
	await expect(saved).toBeOK();
	expect(await saved.json()).toMatchObject({
		id,
		data: {
			metadata: { page: { locale: "ar-SA" } },
			basics: {
				headline: "Synthetic Program Analyst",
				name: contact["Full name"],
				email: contact["Email address"],
				phone: contact["Phone (optional)"],
				location: contact["City (optional)"],
				website: { url: contact["Professional link (optional)"] },
			},
		},
	});
});

test("resolves missing and invalid steps without changing the resume", async ({ authPage: page }) => {
	const id = await startCv(page);
	const before = await savedCv(page, id);
	for (const path of [`/builder/${id}/guided`, `/builder/${id}/guided/unknown-step`]) {
		await page.goto(path);
		await expect(page).toHaveURL(new RegExp(`/builder/${id}/guided/job-title(?:\\?|$)`));
		await expect(page.getByRole("heading", { name: "Job title", exact: true })).toBeVisible();
	}
	expect(await savedCv(page, id)).toEqual(before);
});

test("saves experience, projects, education, selected skills and summary across both layouts", async ({
	authPage: page,
}) => {
	test.setTimeout(90_000);
	const id = await startCv(page);
	await page.getByRole("textbox", { name: "Job title", exact: true }).fill("Senior Accountant");
	await page.getByRole("button", { name: "Next: Contact details" }).click();
	await page.getByRole("textbox", { name: "Full name", exact: true }).fill("Synthetic Accountant");
	await page.getByRole("button", { name: "Next: Experience" }).click();
	await page.getByRole("button", { name: "Add experience", exact: true }).click();
	await page.getByRole("textbox", { name: "Position", exact: true }).fill("Synthetic analyst");
	await page.getByRole("textbox", { name: "Company", exact: true }).fill("Example Ledger");
	const start = page.getByRole("textbox", { name: "Start date", exact: true });
	await start.fill("unknown date");
	await page.getByRole("button", { name: "Next: Education" }).click();
	await expect(start).toBeFocused();
	await expect(start).toHaveAttribute("aria-invalid", "true");
	await start.fill("2021-01");
	await page.getByRole("switch", { name: "Present", exact: true }).click();
	await page.getByRole("textbox", { name: "Description", exact: true }).fill("Reconciled the synthetic ledger.");
	await page.getByRole("button", { name: "Add project", exact: true }).click();
	await page.getByRole("textbox", { name: "Project name", exact: true }).fill("Sample audit");
	await page.getByRole("textbox", { name: "Project description", exact: true }).fill("Prepared an audit checklist.");
	await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
	const [experience] = (await savedCv(page, id)).data.sections.experience.items;
	expect(experience).toMatchObject({
		company: "Example Ledger",
		dates: { start: "2021-01", present: true, end: null },
	});
	await page.getByRole("button", { name: "Delete entry", exact: true }).first().click();
	await expect(page.getByText("Synthetic analyst", { exact: true })).toBeHidden();
	await page.getByRole("button", { name: "Undo", exact: true }).click();
	await expect(page.getByText("Synthetic analyst", { exact: true })).toBeVisible();

	await editorRoundTrip(page, "experience", async () => {
		await openSidebarSection(page, "Experience");
		await page.getByRole("button", { name: /Synthetic analyst, entry/ }).click();
		await page.locator('[data-entry-field="location"]').fill("Example City");
	});
	await page.getByText("Synthetic analyst", { exact: true }).click();
	await page.getByRole("textbox", { name: "Position", exact: true }).fill("Synthetic senior analyst");
	await page.getByRole("button", { name: "Next: Education" }).click();
	await expect(page).toHaveURL(/\/guided\/education/);
	const saved = await savedCv(page, id);
	expect(saved.data.sections.experience.items).toEqual([
		{ ...experience, position: "Synthetic senior analyst", location: "Example City" },
	]);
	expect(saved.data.sections.projects.items).toEqual([
		expect.objectContaining({
			name: "Sample audit",
			description: expect.stringContaining("Prepared an audit checklist."),
		}),
	]);

	await page.getByRole("button", { name: "Add education", exact: true }).click();
	await page.getByRole("textbox", { name: "School", exact: true }).fill("Example College");
	await page.getByRole("textbox", { name: "Degree", exact: true }).fill("Bachelor of Science");
	await page.getByRole("textbox", { name: "Area of study", exact: true }).fill("Accounting");
	await page.getByRole("textbox", { name: "End date", exact: true }).fill("2019");
	await editorRoundTrip(page, "education");
	const educationForm = page.getByRole("form", { name: "Education", exact: true });
	await expect(educationForm.getByText("Example College", { exact: true })).toBeVisible();
	expect((await savedCv(page, id)).data.sections.education.items).toEqual([
		expect.objectContaining({
			school: "Example College",
			degree: "Bachelor of Science",
			area: "Accounting",
			dates: expect.objectContaining({ end: "2019" }),
		}),
	]);

	await page.getByRole("button", { name: "Next: Skills" }).click();
	await page.getByRole("button", { name: "Excel", exact: true }).click();
	const custom = page.getByRole("textbox", { name: "Custom skill", exact: true });
	await custom.fill("  excel  ");
	await expect(page.getByText("This skill is already listed.")).toBeVisible();
	await expect(page.getByRole("button", { name: "Add skill", exact: true })).toHaveAttribute("aria-disabled", "true");
	await custom.fill("Synthetic bookkeeping");
	await custom.press("Enter");
	const skillRow = page.locator('[data-slot="disclosure"]').filter({ hasText: "Synthetic bookkeeping" }).locator("..");
	await expect(skillRow.getByRole("button", { name: "Delete entry" })).toHaveAttribute("data-variant", "danger-soft");
	expect(
		await skillRow.evaluate((row) => {
			const center = (element: Element) => {
				const { top, height } = element.getBoundingClientRect();
				return top + height / 2;
			};
			const summary = row.querySelector('[data-slot="disclosure-title"]');
			const caret = row.querySelector('[data-slot="disclosure-summary"] [data-icon="caret-down"]');
			const action = row.querySelector('[data-slot="disclosure-actions"] button');
			if (!summary || !caret || !action) throw new Error("Skill row is missing its title or controls.");
			return Math.max(Math.abs(center(summary) - center(caret)), Math.abs(center(summary) - center(action)));
		}),
	).toBeLessThanOrEqual(1);
	await page.locator("#guided-cv-form").getByText("Synthetic bookkeeping", { exact: true }).click();
	await page.getByRole("textbox", { name: "Skill name", exact: true }).fill("Synthetic audit planning");
	await page.getByRole("textbox", { name: "Skill name", exact: true }).press("Enter");
	await editorRoundTrip(page, "skills");
	expect((await savedCv(page, id)).data.sections.skills.items.map(({ name }) => name)).toEqual([
		"Excel",
		"Synthetic audit planning",
	]);

	await page.getByRole("button", { name: "Next: Professional summary" }).click();
	const summary = page.getByRole("textbox", { name: "Summary", exact: true });
	await summary.fill("Synthetic accountant with audit planning experience.");
	await editorRoundTrip(page, "summary");
	await expect(summary).toHaveText("Synthetic accountant with audit planning experience.");
	await summary.fill("Synthetic accountant with ledger and audit planning experience.");
	await page.getByRole("button", { name: "Review and download", exact: true }).click();
	await expect(page).toHaveURL(/\/guided\/review/u);
	expect((await savedCv(page, id)).data.summary.content).toContain(
		"Synthetic accountant with ledger and audit planning experience.",
	);
});

test("scrolls long experience and a multi-page PDF in separate panels", async ({ authPage: page }) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	const id = await startCv(page);
	const { data, updatedAt } = await savedCv(page, id);
	data.basics.name = "Synthetic applicant";
	data.sections.experience.items = Array.from({ length: 16 }, (_, index) => ({
		id: `synthetic-experience-${index}`,
		hidden: false,
		company: `Example organization ${index + 1}`,
		position: "Synthetic analyst",
		location: "",
		period: "",
		description: `<p>${"Reviewed synthetic transaction records and outlined follow-up steps. ".repeat(12)}</p>`,
		website: { label: "", url: "", inlineLink: false },
		roles: [],
	}));
	await expect(
		await page.request.put(`/api/openapi/resumes/${id}`, { data: { data, expectedUpdatedAt: updatedAt } }),
	).toBeOK();
	await page.goto(`/builder/${id}/guided/experience`);
	const form = page.locator('[data-slot="guided-step-panel"]');
	const preview = page.getByRole("region", { name: "CV pages" });
	await expect(
		preview.locator('canvas[aria-label^="Resume page 1 of "]:not([aria-label$="of 1"])').first(),
	).toBeVisible();
	await form.evaluate((element) => {
		element.scrollTop = element.scrollHeight;
	});
	await expect(form.getByRole("button", { name: "Add experience", exact: true })).toBeInViewport();
	const scrollTop = await form.evaluate((element) => element.scrollTop);
	expect(scrollTop).toBeGreaterThan(0);
	await expect(preview).toHaveJSProperty("scrollTop", 0);
	await preview.evaluate((element) => {
		element.scrollTop = element.scrollHeight;
	});
	expect(await preview.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
	await expect(form).toHaveJSProperty("scrollTop", scrollTop);
	await expect(page.getByRole("link", { name: "Back", exact: true })).toBeInViewport();
	await expect(page.getByRole("button", { name: "Next: Education" })).toBeInViewport();
});

for (const locale of ["ar-SA", "en-US"] as const) {
	for (const [width, height] of [
		[1440, 900],
		[1366, 768],
	] as const) {
		test(`fits both real editor panels at ${width} × ${height} in ${locale}`, async ({ authPage: page }) => {
			await page.setViewportSize({ width, height });
			const id = await startCv(page, locale);
			await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar-SA" ? "rtl" : "ltr");
			for (const step of ["job-title", "contact", "experience", "education", "skills", "summary", "review"]) {
				await page.goto(`/builder/${id}/guided/${step}?locale=${locale}`);
				await expect(page.locator("#guided-step-title")).toBeVisible();
				await expect(page.locator('[data-slot="guided-preview-pages"] canvas').first()).toBeVisible();
				await page.evaluate(() => document.fonts.ready);
				expect(
					await page.evaluate(() => {
						const root = document.scrollingElement;
						return root && root.scrollHeight <= innerHeight && root.scrollWidth <= innerWidth;
					}),
				).toBe(true);
				await expect(page.locator("footer")).toBeInViewport({ ratio: 1 });
				if (step === "review") {
					const name = locale === "ar-SA" ? "تنزيل PDF مجانًا" : "Download PDF free";
					await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
				}
			}
		});
	}
}

test("shows PDF preview in a phone sheet and returns focus to its trigger", async ({ authPage: page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const id = await startCv(page);
	const trigger = page.getByRole("button", { name: "Preview", exact: true });
	await trigger.click();
	const sheet = page.getByRole("dialog", { name: "CV preview", exact: true });
	await expect(sheet.locator("canvas").first()).toBeVisible();
	await sheet.getByRole("button", { name: "Back to editing" }).click();
	await expect(sheet).toBeHidden();
	await expect(trigger).toBeFocused();
	await page.getByRole("textbox", { name: "Job title", exact: true }).fill("Synthetic accountant");
	await page.setViewportSize({ width: 390, height: 500 });
	await expect(page.getByRole("button", { name: "Next", exact: true })).toBeInViewport({ ratio: 1 });
	await page.getByRole("button", { name: "Next", exact: true }).click();
	await expect(page).toHaveURL(/\/guided\/contact/);
	await page.reload();
	await expect(page.getByRole("heading", { name: "Contact details", exact: true })).toBeVisible();
	await page.getByRole("link", { name: "Back", exact: true }).click();
	await expect(page.getByRole("textbox", { name: "Job title", exact: true })).toHaveValue("Synthetic accountant");
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/builder/${id}/guided/review?locale=en-US`);
	await expect(page.locator('[data-slot="guided-preview-pages"]:visible')).toHaveCount(0);
	await trigger.click();
	await expect(sheet.locator("canvas").first()).toBeVisible();
	await sheet.getByRole("button", { name: "Back to editing" }).click();
	await expect(trigger).toBeFocused();
});

test("reviews the selected PDF revision, follows a blocker to contact, and downloads the checked file", async ({
	authPage: page,
}) => {
	await startCv(page);
	await page.getByRole("textbox", { name: "Job title", exact: true }).fill("Synthetic accountant");
	await page.getByRole("button", { name: "Next: Contact details", exact: true }).click();
	await page.getByRole("textbox", { name: "Full name", exact: true }).fill("Synthetic Guided Candidate");
	await page
		.getByRole("navigation", { name: "CV builder steps" })
		.getByRole("link", { name: /Review and download/ })
		.click();
	await expect(page).toHaveURL(/\/guided\/review/u);
	await expect(page.getByText("There is an issue that may block reading")).toBeVisible();
	const blocker = page.locator('[data-slot="alert"]').getByRole("link", { name: /email/i });
	await expect(blocker).toHaveAttribute("href", /\/guided\/contact/u);
	const desktop = page.viewportSize();
	if (!desktop) throw new Error("The desktop viewport is unavailable");
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(blocker).toBeInViewport();
	await blocker.click();
	await page.setViewportSize(desktop);
	await page.getByRole("textbox", { name: "Email address", exact: true }).fill("guided-review@example.test");
	await page.getByRole("link", { name: "Back to review", exact: true }).click();

	const checked = page.locator("[data-pdf-bytes-hash]");
	await expect(checked).toHaveAttribute("data-pdf-bytes-hash", /^[a-f0-9]{64}$/);
	const before = await checked.getAttribute("data-pdf-bytes-hash");
	await page.getByText("More options", { exact: true }).click();
	await page.getByRole("button", { name: "Persian", exact: true }).click();
	await expect(page.getByRole("button", { name: "Persian", exact: true })).toHaveAttribute("aria-pressed", "true");
	await expect(checked).toHaveAttribute("data-pdf-bytes-hash", /^[a-f0-9]{64}$/);
	await expect(checked).not.toHaveAttribute("data-pdf-bytes-hash", before ?? "");
	const hash = await checked.getAttribute("data-pdf-bytes-hash");
	await page.setViewportSize({ width: 390, height: 844 });
	await page.getByRole("button", { name: "Preview", exact: true }).click();
	const pages = page.getByRole("region", { name: "CV pages" });
	await page.getByRole("button", { name: "Zoom in", exact: true }).click();
	await expect.poll(() => pages.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
	await page.getByRole("button", { name: "Fit page to width", exact: true }).click();
	await expect.poll(() => pages.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
	await page.getByRole("button", { name: "Back to editing", exact: true }).click();
	const event = page.waitForEvent("download");
	await page.getByRole("button", { name: "Download PDF free", exact: true }).click();
	const file = await event;
	const bytes = await readFile(await file.path());
	expect(file.suggestedFilename()).toMatch(/\.pdf$/);
	expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
	expect(createHash("sha256").update(bytes).digest("hex")).toBe(hash);
	await expect(page.locator("footer").getByRole("status").last()).toHaveText("PDF ready");
	await page.getByRole("link", { name: "Open review workspace" }).click();
	await expect(page).toHaveURL(/mode=check/u);
});

test("honors Word availability and downloads the saved Word revision when enabled", async ({ authPage: page }) => {
	const id = await startCv(page);
	expect((await savedCv(page, id)).data.metadata.template).toBe("onyx");
	await page.goto(`/builder/${id}/guided/contact`);
	await page.getByRole("textbox", { name: "Full name", exact: true }).fill("Synthetic Word Candidate");
	await page.getByRole("button", { name: "Next: Experience", exact: true }).click();
	await expect(page).toHaveURL(/\/guided\/experience/);
	await mockRpcReads(page, {
		"ai/usage/get": {
			plan: "start",
			baseCvs: { limit: 1, used: 1 },
			operations: { limit: 5, used: 5, reserved: 0, remaining: 0 },
		},
	});
	await page.goto("/builder/" + id + "/guided/summary");
	await page.getByRole("textbox", { name: "Summary", exact: true }).fill("Synthetic Word revision marker.");
	await page.getByRole("button", { name: "Review and download", exact: true }).click();
	const word = page.getByRole("button", { name: "Download Word", exact: true });
	const requirements = copyMessage("export.format.docx.ineligible");
	const allowance = page.locator("[data-allowance-limit]");
	const more = page.getByText("More options", { exact: true });
	await expect(allowance).toBeHidden();
	await more.click();
	await expect(allowance).toBeVisible();
	await more.click();
	const enabled = process.env.FLAG_ENABLE_DOCX_EXPORT === "true";
	if (!enabled) {
		await expect(word).toBeDisabled();
		await expect(page.getByText("Word export is not offered yet.")).toBeVisible();
		await expect(page.getByText(requirements, { exact: true })).toBeHidden();
		await page.getByText("More options", { exact: true }).click();
		await expect(page.getByText(requirements, { exact: true })).toBeVisible();
		return;
	}
	await expect(word).toBeEnabled();
	const revision = (await savedCv(page, id)).updatedAt;
	const response = page.waitForResponse((result) => result.url().includes("/exports/docx?revision="));
	const event = page.waitForEvent("download");
	await word.click();
	const downloaded = await event;
	expect(new URL((await response).url()).searchParams.get("revision")).toBe(revision);
	expect(downloaded.suggestedFilename()).toBe("Synthetic-Word-Candidate-Resume.docx");
	const xml = execFileSync("unzip", ["-p", await downloaded.path(), "word/document.xml"], { encoding: "utf8" });
	expect(xml).toContain("Synthetic Word revision marker.");
	await expect(page.locator("footer").getByText("Word file ready", { exact: true })).toHaveCount(1);
	await page.getByText("More options", { exact: true }).click();
	const templates = page.getByRole("group", { name: "CV template", exact: true });
	await templates.getByRole("button", { name: "Persian", exact: true }).click();
	await expect.poll(async () => (await savedCv(page, id)).data.metadata.template).toBe("persian");
	await page.getByText("More options", { exact: true }).click();
	await expect(word).toBeDisabled();
	const reason = page.locator("#guided-word-reason");
	await expect(reason).toBeVisible();
	await expect(reason).toContainText("Choose a single-column Onyx template and Arabic or English for Word.");
	await expect(word).toHaveAccessibleDescription(
		"Choose a single-column Onyx template and Arabic or English for Word.",
	);
	await expect(page.getByRole("button", { name: "Download PDF free", exact: true })).toBeEnabled();
	const options = page.getByText("More options", { exact: true });
	await expect(options).toBeVisible();
	await options.click();
	await templates.getByRole("button", { name: "Onyx", exact: true }).click();
	await expect(word).toBeEnabled();
});

for (const locale of ["ar-SA", "en-US"] as const) {
	for (const width of [360, 390]) {
		test(`phone footer and experience dates fit in ${locale} at ${width}px`, async ({ authPage: page }) => {
			const ar = locale === "ar-SA";
			await page.setViewportSize({ width, height: 844 });
			const id = await startCv(page, locale);
			const steps = ["job-title", "contact", "experience", "education", "skills", "summary", "review"];
			for (const step of steps) {
				await page.goto(`/builder/${id}/guided/${step}?locale=${locale}`);
				const footer = page.locator("footer");
				const controls = footer.locator("button:visible, a:visible");
				await expect(controls).toHaveCount(3);
				await expect(footer.locator('button[data-variant="primary"]')).toHaveCount(1);
				await page.evaluate(() => document.fonts.ready.then(() => undefined));
				const boxes = await controls.evaluateAll((elements) =>
					elements.map((element) => {
						const box = element.getBoundingClientRect();
						const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
						let text: Node | null;
						let readable = true;
						while ((text = walker.nextNode())) {
							if (!text.textContent?.trim()) continue;
							const range = document.createRange();
							range.selectNodeContents(text);
							const label = range.getBoundingClientRect();
							if (label.width === 0 || label.height === 0) continue;
							readable &&= label.left >= box.left - 1 && label.right <= box.right + 1;
						}
						return { left: box.left, right: box.right, top: box.top, width: box.width, height: box.height, readable };
					}),
				);
				const ordered = boxes.sort((left, right) => left.left - right.left);
				for (const [index, box] of ordered.entries()) {
					expect(box.width).toBeGreaterThanOrEqual(44);
					expect(box.height).toBeGreaterThanOrEqual(44);
					expect(box.readable).toBe(true);
					expect(box.left).toBeGreaterThanOrEqual(0);
					expect(box.right).toBeLessThanOrEqual(width);
					expect(box.top).toBeCloseTo(ordered[0].top, 0);
					if (index > 0) expect(box.left).toBeGreaterThanOrEqual(ordered[index - 1].right);
				}
				if (step === "review") {
					await expect(footer.getByRole("button", { name: ar ? /تنزيل.*Word/u : "Download Word" })).toBeVisible();
					await expect(
						footer.getByRole("button", { name: ar ? "تنزيل PDF مجانًا" : "Download PDF free" }),
					).toHaveAttribute("data-variant", "primary");
				} else {
					await expect(footer.getByRole("button", { name: ar ? "التالي" : "Next", exact: true })).toBeVisible();
				}
				if (step !== "experience") continue;
				await page.getByRole("button", { name: ar ? /أضف الخبرة|إضافة خبرة/u : "Add experience", exact: true }).click();
				const dates = page.getByPlaceholder(ar ? "مارس 2022" : "Mar 2022", { exact: true });
				await expect(dates).toHaveCount(2);
				for (const date of await dates.all()) {
					await expect(date).toBeVisible();
					expect(
						await date.evaluate((input: HTMLInputElement) => {
							const style = getComputedStyle(input);
							const canvas = document.createElement("canvas").getContext("2d");
							if (!canvas) throw new Error("Unable to measure the month placeholder");
							canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
							const available =
								input.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
							return available >= canvas.measureText(input.placeholder).width;
						}),
					).toBe(true);
				}
			}
		});
	}
}
