import { isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { createSampleResumeFromDashboard } from "../fixtures/resume";
import { expect, test } from "../fixtures/test";

test("fresh account prepares a linked blank resume and selects only submitted attachments", async ({
	authPage: page,
}) => {
	await page.goto("/dashboard/applications");
	await page.getByRole("button", { name: "Save job", exact: true }).first().click();
	const save = page.getByRole("dialog", { name: "Save a job", exact: true });
	await expect(
		save.getByText("We read the page and save the posting for Check, the assistant and your letter."),
	).toBeVisible();
	await save.getByRole("tab", { name: "Paste text", exact: true }).click();
	await expect(
		save.getByText("We save the pasted posting for Check, the assistant and your cover letter."),
	).toBeVisible();
	await expect(
		save.getByText("We read the page and save the posting for Check, the assistant and your letter."),
	).toHaveCount(0);
	await save.getByLabel("Job description").fill("Write useful software for Fresh Company.");
	await save.getByRole("textbox", { name: "Role", exact: true }).fill("Engineer");
	await save.getByRole("textbox", { name: "Company", exact: true }).fill("Fresh Company");
	await save.getByRole("button", { name: "Save and tailor CV", exact: true }).click();
	await page.getByRole("button", { name: "Import or create a resume" }).click();
	await page.getByRole("button", { name: /^Write from scratch/ }).click();
	await expect(page).toHaveURL(/\/builder\/[^/]+\/guided\/job-title/);
	await expect(page.getByRole("textbox", { name: "Job title", exact: true })).toBeVisible();
	const resumeId = new URL(page.url()).pathname.split("/")[2];
	expect(new URL(page.url()).searchParams.has("assistant")).toBe(false);
	const jobs = await (await page.request.get("/api/openapi/applications")).json();
	const job = jobs[0];
	expect(job).toMatchObject({ status: "saved", resumeId, sentResumeVersionId: null });
	expect((await (await page.request.get(`/api/openapi/resumes/${resumeId}`)).json()).applicationId).toBe(job.id);
	const attachment = await page.request.put(`/api/openapi/applications/${job.id}`, {
		data: {
			expectedUpdatedAt: job.updatedAt,
			resumeFileUrl: "https://example.com/draft.pdf",
			resumeFileName: "Draft.pdf",
		},
	});
	await expect(attachment).toBeOK();
	await page.goto("/dashboard/applications");
	await page.getByText("Engineer", { exact: true }).first().click();
	await page.getByRole("combobox", { name: "Application stage", exact: true }).selectOption("applied");
	const confirm = page.getByRole("dialog", { name: "Mark as applied", exact: true });
	await confirm.getByRole("checkbox", { name: "Submitted attached resume: Draft.pdf", exact: true }).uncheck();
	await confirm.getByRole("button", { name: "Confirm applied" }).click();
	await expect(confirm).not.toBeVisible();
	const applied = await (await page.request.get(`/api/openapi/applications/${job.id}`)).json();
	expect(applied).toMatchObject({ status: "applied", resumeId, resumeFileUrl: null, resumeFileName: null });
	expect(applied.sentResumeVersionId).toBeTruthy();
});

test("save, manually prepare a copy, and confirm submitted documents without services", async ({
	authPage: page,
}, testInfo) => {
	const baseName = await createSampleResumeFromDashboard(page, testInfo);
	// oxlint-disable-next-line typescript/no-non-null-assertion -- The dashboard fixture waits for the builder URL before returning.
	const baseId = new URL(page.url()).pathname.split("/").at(-1)!;
	const original = await (await page.request.get(`/api/openapi/resumes/${baseId}`)).json();
	await page.goto("/dashboard/applications");
	await page.getByRole("button", { name: "Save job", exact: true }).first().click();
	const save = page.getByRole("dialog", { name: "Save a job", exact: true });
	await save.getByRole("tab", { name: "Paste text", exact: true }).click();
	await save
		.getByLabel("Job description")
		.fill("Engineer at Example. Build accessible web applications with TypeScript.");
	await save.getByRole("textbox", { name: "Role", exact: true }).fill("Engineer");
	await save.getByRole("textbox", { name: "Company", exact: true }).fill("Example");
	await save.getByRole("combobox", { name: "Resume (optional)", exact: true }).click();
	await page.getByRole("option", { name: baseName, exact: true }).click();
	await save.getByRole("button", { name: "Save and tailor CV", exact: true }).click();
	const copy = page.getByRole("dialog", { name: "Copy a CV for a job", exact: true });
	await expect(copy.getByText(baseName, { exact: true })).toBeVisible();
	await copy.getByRole("button", { name: "Create and open" }).click();
	await page.waitForURL(/\/builder\//);
	// oxlint-disable-next-line typescript/no-non-null-assertion -- waitForURL above verifies navigation to the new resume builder.
	const copyId = new URL(page.url()).pathname.split("/").at(-1)!;
	expect(copyId).not.toBe(baseId);
	await expect(page.getByRole("textbox", { name: "Full name", exact: true })).toBeVisible();
	expect(new URL(page.url()).searchParams.has("assistant")).toBe(false);
	const jobs = await (await page.request.get("/api/openapi/applications")).json();
	const job = jobs.find((item: { company: string }) => item.company === "Example");
	expect(job).toMatchObject({
		status: "saved",
		resumeId: copyId,
		sentResumeVersionId: null,
		postingSource: { method: "paste", truncated: false },
	});
	expect((await (await page.request.get(`/api/openapi/resumes/${baseId}`)).json()).data).toEqual(original.data);

	await page.goto("/dashboard/applications");
	await page.getByText("Engineer", { exact: true }).first().click();
	await page.getByRole("combobox", { name: "Application stage", exact: true }).selectOption("applied");
	const confirm = page.getByRole("dialog", { name: "Mark as applied", exact: true });
	await confirm.getByLabel("Application date").fill("2026-09-25");
	await confirm.getByLabel("Resume submitted (optional)").selectOption(copyId);
	await confirm.getByRole("button", { name: "Confirm applied" }).click();
	await expect(confirm).not.toBeVisible();
	const applied = await (await page.request.get(`/api/openapi/applications/${job.id}`)).json();
	expect(applied.status).toBe("applied");
	expect(applied.appliedAt).toContain("2026-09-25");
	expect(applied.sentResumeVersionId).toBeTruthy();
	const working = await (await page.request.get(`/api/openapi/resumes/${copyId}`)).json();
	const edited = await page.request.put(`/api/openapi/resumes/${copyId}`, {
		data: {
			name: "Edited after submitting",
			data: { ...working.data, basics: { ...working.data.basics, name: "Changed after submission" } },
		},
	});
	await expect(edited).toBeOK();
	expect((await (await page.request.get(`/api/openapi/applications/${job.id}`)).json()).sentResumeVersionId).toBe(
		applied.sentResumeVersionId,
	);
	const sent = await (
		await page.request.get(`/api/openapi/resumes/${copyId}/versions/${applied.sentResumeVersionId}`)
	).json();
	expect(sent.data).toEqual(working.data);
	expect((await (await page.request.get(`/api/openapi/resumes/${baseId}`)).json()).data).toEqual(original.data);
});

test("unreadable link preserves fields and source while offering immediate paste recovery", async ({
	authPage: page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/dashboard/applications");
	await page.getByRole("button", { name: "Save job", exact: true }).first().click();
	const dialog = page.getByRole("dialog", { name: "Save a job", exact: true });
	const source = "https://127.0.0.1/job";
	const link = dialog.getByLabel("Job link", { exact: true });
	const focusClearsScrollEdge = (element: Element) => {
		const scroller = element.closest<HTMLElement>('[data-slot="job-dialog-body"]');
		if (!scroller) return false;
		const field = element.getBoundingClientRect();
		const viewport = scroller.getBoundingClientRect();
		const inset = Number.parseFloat(getComputedStyle(scroller).paddingInlineStart);
		const left = viewport.left + scroller.clientLeft;
		return field.left - left >= inset && left + scroller.clientWidth - field.right >= inset;
	};
	await link.fill(source);
	await expect(link).toBeFocused();
	await expect.poll(() => link.evaluate(focusClearsScrollEdge)).toBe(true);
	await dialog.getByRole("textbox", { name: "Role", exact: true }).fill("Manual role");
	await dialog.getByRole("textbox", { name: "Company", exact: true }).fill("Manual company");
	if (isFeatureAvailable("jobSearch")) {
		await dialog.getByRole("button", { name: "Read job", exact: true }).click();
	} else {
		await expect(dialog.getByRole("button", { name: "Read job", exact: true })).toHaveCount(0);
		await dialog.getByRole("tab", { name: "Paste text", exact: true }).click();
	}
	const description = dialog.getByLabel("Job description");
	await description.focus();
	await expect(description).toBeFocused();
	await expect.poll(() => description.evaluate(focusClearsScrollEdge)).toBe(true);
	await expect(dialog.getByRole("textbox", { name: "Role", exact: true })).toHaveValue("Manual role");
	await expect(dialog.getByText("The original link stays with this job.", { exact: true })).toBeVisible();
	await dialog.getByRole("tab", { name: "Link", exact: true }).click();
	await expect(dialog.getByLabel("Job link", { exact: true })).toHaveValue(source);
	await dialog.getByRole("tab", { name: "Paste text", exact: true }).click();
	await dialog.getByLabel("Job description").fill("Complete manual description");
	await dialog.getByRole("button", { name: "Save job", exact: true }).click();
	await expect(dialog).not.toBeVisible();
	const jobs = await (await page.request.get("/api/openapi/applications")).json();
	expect(jobs[0]).toMatchObject({ sourceUrl: source, jobDescription: "Complete manual description", status: "saved" });
	await page.goto(`/dashboard/applications/${jobs[0].id}`);
	await page.locator("main header").getByRole("button", { name: "More actions", exact: true }).click();
	await page.getByRole("menuitem", { name: "Posting", exact: true }).click();
	const external = page.getByRole("dialog").getByRole("link", { name: source, exact: true });
	await expect(external).toHaveAttribute("href", source);
	const popup = page.waitForEvent("popup");
	await external.click();
	await (await popup).close();
	expect((await (await page.request.get(`/api/openapi/applications/${jobs[0].id}`)).json()).status).toBe("saved");
});

test("pasted descriptions announce clipping before preparation and preserve bounded evidence", async ({
	authPage: page,
}) => {
	await page.goto("/dashboard/applications");
	await page.getByRole("button", { name: "Save job", exact: true }).first().click();
	const dialog = page.getByRole("dialog", { name: "Save a job", exact: true });
	await dialog.getByRole("tab", { name: "Paste text", exact: true }).click();
	await dialog.getByLabel("Job description").fill("Description ".repeat(2000));
	await expect(dialog.getByRole("alert")).toContainText("clipped or incomplete");
	await dialog.getByRole("textbox", { name: "Role", exact: true }).fill("Engineer");
	await dialog.getByRole("textbox", { name: "Company", exact: true }).fill("Clipped");
	await dialog.getByRole("button", { name: "Save job", exact: true }).click();
	await expect(dialog).not.toBeVisible();
	const jobs = await (await page.request.get("/api/openapi/applications")).json();
	expect(jobs[0].jobDescription).toHaveLength(20_000);
	expect(jobs[0].postingSource).toMatchObject({ truncated: true, completeness: "incomplete" });
});
