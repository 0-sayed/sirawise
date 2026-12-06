import type { Page } from "@playwright/test";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { openSidebarSection } from "../fixtures/resume";
import { expect, test } from "../fixtures/test";

const flow = /\/builder\/([^/]+)\/guided\/job-title(?:\?|$)/;

async function startCv(page: Page, locale: "en-US" | "ar-SA" = "en-US") {
	await page.goto(`/cv/start?locale=${locale}`);
	const create = page.getByRole("button", {
		name: locale === "ar-SA" ? "أنشئ سيرة ذاتية جديدة" : "Create a new CV",
		exact: true,
	});
	await create.dblclick();
	await expect(page).toHaveURL(flow);
	const [, id] = new URL(page.url()).pathname.match(flow) ?? [];
	if (!id) throw new Error("Missing resume ID");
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

test("creates one CV and keeps edits across reloads and editor switches", async ({ authPage: page }) => {
	const id = await startCv(page);
	const resumes = await page.request.get("/api/openapi/resumes");
	await expect(resumes).toBeOK();
	expect(await resumes.json()).toEqual([expect.objectContaining({ id })]);

	const jobTitle = page.getByRole("textbox", { name: "Job title", exact: true });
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
	for (const path of [`/builder/${id}/guided`, `/builder/${id}/guided/unknown-step`]) {
		await page.goto(path);
		await expect(page).toHaveURL(flow);
		await expect(page.getByRole("heading", { name: "Job title", exact: true })).toBeVisible();
	}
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
	const start = page.getByRole("textbox", { name: "Start", exact: true });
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
	await page.getByRole("textbox", { name: "End", exact: true }).fill("2019");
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
	await expect(page.getByRole("button", { name: "Add skill", exact: true })).toBeDisabled();
	await custom.fill("Synthetic bookkeeping");
	await custom.press("Enter");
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
	await startCv(page);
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
	await expect(page.getByText("Optional").first()).toBeVisible();
	const blocker = page.locator('[data-slot="alert"]').getByRole("link", { name: /email/i });
	await expect(blocker).toHaveAttribute("href", /\/guided\/contact/u);
	await blocker.click();
	await page.getByRole("textbox", { name: "Email address", exact: true }).fill("guided-review@example.test");
	await page
		.getByRole("navigation", { name: "CV builder steps" })
		.getByRole("link", { name: /Review and download/ })
		.click();

	const checked = page.locator("[data-pdf-bytes-hash]");
	await expect(checked).toHaveAttribute("data-pdf-bytes-hash", /^[a-f0-9]{64}$/);
	const before = await checked.getAttribute("data-pdf-bytes-hash");
	await page.getByRole("button", { name: "Persian", exact: true }).click();
	await expect(page.getByRole("button", { name: "Persian", exact: true })).toHaveAttribute("aria-pressed", "true");
	await expect(checked).toHaveAttribute("data-pdf-bytes-hash", /^[a-f0-9]{64}$/);
	await expect(checked).not.toHaveAttribute("data-pdf-bytes-hash", before ?? "");
	const hash = await checked.getAttribute("data-pdf-bytes-hash");
	await page.setViewportSize({ width: 390, height: 844 });
	const pages = page.getByRole("region", { name: "CV pages" });
	await page.getByRole("button", { name: "Zoom in", exact: true }).click();
	await expect.poll(() => pages.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
	await page.getByRole("button", { name: "Fit page to width", exact: true }).click();
	await expect.poll(() => pages.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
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
	await page.goto("/builder/" + id + "/guided/summary");
	await page.getByRole("textbox", { name: "Summary", exact: true }).fill("Synthetic Word revision marker.");
	await page.getByRole("button", { name: "Review and download", exact: true }).click();
	const word = page.getByRole("button", { name: "Download Word", exact: true });
	const enabled = process.env.FLAG_ENABLE_DOCX_EXPORT === "true";
	if (!enabled) {
		await expect(word).toBeDisabled();
		await expect(page.getByText("Word export is not available.")).toBeVisible();
		return;
	}
	await expect(word).toBeEnabled();
	const revision = (await savedCv(page, id)).updatedAt;
	const response = page.waitForResponse((result) => result.url().includes("/exports/docx?revision="));
	const event = page.waitForEvent("download");
	await word.click();
	const downloaded = await event;
	expect(new URL((await response).url()).searchParams.get("revision")).toBe(revision);
	expect(downloaded.suggestedFilename()).toMatch(/\.docx$/);
	const xml = execFileSync("unzip", ["-p", await downloaded.path(), "word/document.xml"], { encoding: "utf8" });
	expect(xml).toContain("Synthetic Word revision marker.");
	await expect(page.locator("footer").getByText("Word file ready", { exact: true })).toHaveCount(1);
	await page.getByRole("button", { name: "Persian", exact: true }).click();
	await expect(word).toBeDisabled();
	await expect(page.getByText("Word is available for Onyx CVs in Arabic or English.")).toBeVisible();
});
