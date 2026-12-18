import type { Locator, Page, TestInfo } from "@playwright/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { seedExistingResume } from "../fixtures/existing-inventory";
import { expectLabelsFit, expectNoHorizontalOverflow, expectNoLayoutShift } from "../fixtures/layout";
import { failRpcRead } from "../fixtures/rpc-failure";
import { settleScreen } from "../fixtures/screen";
import { expect, test } from "../fixtures/test";
import { variantClient } from "../fixtures/variants";

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

const savedTitle = "سيرة مهنية · English operations and service improvement, a complete accessible title";
async function seedLibrary(page: Page, includeSecondCv = true) {
	const data = structuredClone(defaultResumeData);
	data.metadata.template = "onyx";
	data.metadata.page.locale = "ar-SA";
	const id = await seedExistingResume(page, savedTitle, data);
	if (includeSecondCv)
		await seedExistingResume(page, "English CV", {
			...data,
			metadata: { ...data.metadata, page: { ...data.metadata.page, locale: "en-US" } },
		});
	await variantClient(page).coverLetters.create({
		name: "Synthetic English letter",
		documentLocale: "en-US",
		content: "<p>Synthetic letter body.</p>",
	});
	return id;
}
async function capture(page: Page, info: TestInfo, name: string) {
	await settleScreen(page);
	await info.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
}
async function noOverflow(page: Page) {
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	const geometry = await page.evaluate(() => {
		const header = document.querySelector('[data-slot="dashboard-header-content"]')?.getBoundingClientRect();
		const body = document.querySelector('[data-slot="dashboard-content"]')?.getBoundingClientRect();
		const sidebar = document.querySelector('aside[aria-label], [data-slot="sidebar"]')?.getBoundingClientRect();
		const rtl = document.documentElement.dir === "rtl";
		return {
			edgeDelta: header && body ? Math.abs((rtl ? header.right : header.left) - (rtl ? body.right : body.left)) : null,
			sidebarWidth: sidebar?.width ?? 0,
		};
	});
	if (geometry.edgeDelta !== null) expect(geometry.edgeDelta).toBeLessThanOrEqual(1);
	if (page.viewportSize()?.width === 1440 && geometry.sidebarWidth > 0) expect(geometry.sidebarWidth).toBe(236);
}

for (const locale of ["ar-SA", "en-US"] as const) {
	for (const [width, height] of [
		[1440, 900],
		[1530, 900],
		[390, 844],
	] as const) {
		test(`${locale} document tab labels stay on one line at ${width} × ${height}`, async ({ authPage: page }) => {
			await seedLibrary(page);
			await page.setViewportSize({ width, height });
			await page.goto(`/dashboard?locale=${locale}`);
			const tablist = page.getByRole("tablist");
			const tabs = tablist.getByRole("tab");
			await expect(tabs).toHaveCount(3);
			await page.evaluate(() => document.fonts.ready);
			await expect
				.poll(() =>
					tabs.evaluateAll((items) =>
						items.map((item) => {
							const range = document.createRange();
							range.selectNodeContents(item);
							const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 1);
							const center = item.getBoundingClientRect().y + item.clientHeight / 2;
							return rects.every((rect) => rect.top <= center + 1 && rect.bottom >= center - 1);
						}),
					),
				)
				.toEqual([true, true, true]);
			expect(await tablist.evaluate((list) => getComputedStyle(list).scrollbarWidth)).toBe("none");

			const first = tabs.first();
			const last = tabs.last();
			await first.press("End");
			await expect(last).toBeFocused();
			await page.keyboard.press("Enter");
			await expect(last).toHaveAttribute("aria-selected", "true");
			await expect(last).toBeInViewport({ ratio: 1 });
			await last.press("Home");
			await expect(first).toBeFocused();
			await page.keyboard.press("Enter");
			await expect(first).toHaveAttribute("aria-selected", "true");
			await expect(first).toBeInViewport({ ratio: 1 });
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
		});
	}
}

for (const locale of ["ar-SA", "en-US"] as const)
	for (const width of [1440, 1920, 390]) {
		test(`${locale} ${width} library cards preserve selection, All-only Type and request boundaries`, async ({
			authPage: page,
		}, info) => {
			test.setTimeout(75_000);
			await seedLibrary(page);
			const reads: string[] = [];
			page.on("request", (request) => {
				const path = new URL(request.url()).pathname;
				if (
					/\/api\/rpc\/(resume\/getById|coverLetters\/(getById|listVersions|getVersion)|translations\/|words\/)/.test(
						path,
					)
				)
					reads.push(path);
			});
			await page.setViewportSize({ width, height: width === 390 ? 844 : 1024 });
			await page.goto(`/dashboard?locale=${locale}&view=grid`);
			const cards = page.locator('main [data-slot="document-card"]');
			await expect(cards).toHaveCount(3);
			const tabs = page.getByRole("tablist");
			await expect(tabs).toHaveAttribute("data-variant", "track");
			await expect
				.poll(() =>
					tabs
						.getByRole("tab")
						.evaluateAll((items) => new Set(items.map((item) => item.getBoundingClientRect().top)).size),
				)
				.toBe(1);
			if (width !== 390) expect(await tabs.evaluate((list) => list.scrollWidth - list.clientWidth)).toBe(0);
			if (width === 390) {
				const firstTab = tabs.getByRole("tab").first();
				const lastTab = tabs.getByRole("tab").last();
				await lastTab.press("Enter");
				await expect(lastTab).toHaveAttribute("aria-selected", "true");
				await firstTab.press("Enter");
				await expect(firstTab).toHaveAttribute("aria-selected", "true");
				await expect(tabs.locator('[data-slot="tabs-indicator"]')).toHaveCount(0);
				await expect(firstTab).toBeInViewport({ ratio: 1 });
			}
			await expect(cards.locator("img, canvas")).toHaveCount(0);
			await expect(cards.locator('time[data-slot="document-meta"]')).toHaveCount(3);
			for (const card of await cards.all()) {
				await expect(card.getByRole("checkbox")).toBeVisible();
			}
			await cards.last().scrollIntoViewIfNeeded();
			expect(reads).toEqual([]);
			await noOverflow(page);
			const filters = page.getByRole("button", { name: locale === "ar-SA" ? /^تصفية/u : /^Filters/u });
			if (width === 390) await filters.click();
			await page.getByRole("radio", { name: locale === "ar-SA" ? "قائمة" : "List", exact: true }).click();
			if (width === 390) await page.keyboard.press("Escape");
			await expect(cards).toHaveCount(0);
			await expect(page.locator('[data-slot="data-table-surface"] [data-slot="data-table"]')).toBeVisible();
			await expect(page.locator('tbody tr [data-slot="document-badges"]').first()).toBeVisible();
			for (const type of ["all", "resume", "letter"] as const) {
				await page
					.getByRole("tab")
					.nth(type === "all" ? 0 : type === "resume" ? 1 : 2)
					.click();
				const rows = page.locator("main tbody tr");
				await expect(rows).toHaveCount(type === "all" ? 3 : type === "resume" ? 2 : 1);
				await expect(
					page.getByRole("columnheader", { name: locale === "ar-SA" ? "النوع" : "Type", exact: true }),
				).toHaveCount(type === "all" && width !== 390 ? 1 : 0);
				await expect(rows.locator('[data-slot="document-type"]')).toHaveCount(type === "all" ? 3 : 0);
				if (type === "all" && width !== 390)
					await expect(rows.locator('[data-slot="document-type"]').first()).toBeVisible();
				await capture(page, info, `list-${type}-${locale}-${width}`);
				await noOverflow(page);
			}
			await page.getByRole("tab").first().click();
			await page.getByRole("searchbox").fill("no synthetic match");
			await expect(page.getByRole("button", { name: /Clear search and filters|مسح البحث/ })).toBeVisible();
			await expect(page.getByRole("searchbox")).toHaveValue("no synthetic match");
			await capture(page, info, `no-matches-${locale}-${width}`);
			await page.getByRole("searchbox").fill("");
			if (width === 390) await filters.click();
			await page
				.getByRole("combobox", { name: locale === "ar-SA" ? "ترتيب" : "Sort", exact: true })
				.selectOption("name");
			await page.getByRole("radio", { name: locale === "ar-SA" ? "الشبكة" : "Grid", exact: true }).click();
			if (width === 390) await page.keyboard.press("Escape");
			await cards.last().scrollIntoViewIfNeeded();
			await expect(cards.locator("img, canvas")).toHaveCount(0);
			expect(reads).toEqual([]);
		});
	}

function documentOptions(document: Locator) {
	return document.getByRole("button", { name: /^(More actions|Options for )/u });
}

async function expectPdfInDocumentMenu(page: Page, document: Locator) {
	await expect(document.getByRole("button", { name: "Download PDF" })).toHaveCount(0);
	await documentOptions(document).click();
	const items = page.getByRole("menu").getByRole("menuitem");
	await expect(items.nth(0)).toHaveText("Open");
	await expect(items.nth(1)).toHaveText("Download PDF");
	await expect(items.nth(1)).toBeEnabled();
	await page.keyboard.press("Escape");
}

test("reveals mouse and keyboard selection without shifting documents", async ({ authPage: page }) => {
	await page.setViewportSize({ width: 1530, height: 900 });
	await seedLibrary(page);
	for (const view of ["grid", "list"] as const) {
		await page.goto(`/dashboard?locale=en-US&view=${view}`);
		const documents = page.locator(view === "grid" ? '[data-slot="document-card"]' : "tbody tr");
		const first = documents.first();
		const firstCheckbox = first.getByRole("checkbox");
		const secondCheckbox = documents.nth(1).getByRole("checkbox");
		const firstControl = first.locator(".document-selection-control");
		const secondControl = documents.nth(1).locator(".document-selection-control");
		await page.mouse.move(0, 0);
		await expect(firstControl).toHaveCSS("opacity", "0");
		const bounds = await firstCheckbox.boundingBox();
		await first.hover();
		await expect(firstControl).toHaveCSS("opacity", "1");
		await expect(secondControl).toHaveCSS("opacity", "0");
		expect(await firstCheckbox.boundingBox()).toEqual(bounds);
		if (view === "list") await expect(page.locator("thead .document-selection-control")).toHaveCSS("opacity", "1");

		await page.mouse.move(0, 0);
		await documentOptions(first).focus();
		await expect(firstControl).toHaveCSS("opacity", "1");
		await firstCheckbox.check();
		const toolbar = page.getByRole("toolbar", { name: "Selected documents" });
		await expect(toolbar.getByText("1 selected")).toBeVisible();
		await expect(toolbar.getByRole("button", { name: "Clear selection" })).toBeVisible();
		expect(await firstCheckbox.boundingBox()).toEqual(bounds);
		await page.mouse.move(0, 0);
		await expect(secondControl).toHaveCSS("opacity", "1");
		await expect(secondCheckbox).not.toBeChecked();
		await page.keyboard.press("Escape");
		await expect(secondControl).toHaveCSS("opacity", "0");
	}
});

test("downloads the saved CV directly from the dashboard", async ({ authPage: page }) => {
	test.setTimeout(60_000);
	await seedLibrary(page, false);
	await page.goto("/dashboard?locale=en-US");
	const card = page.getByRole("article", { name: savedTitle, exact: true });
	await documentOptions(card).click();
	const [download] = await Promise.all([
		page.waitForEvent("download"),
		page.getByRole("menuitem", { name: "Download PDF", exact: true }).click(),
	]);
	expect(download.suggestedFilename()).toMatch(/\.pdf$/u);
	expect(await download.failure()).toBeNull();
	const stream = await download.createReadStream();
	let header = Buffer.alloc(0);
	for await (const chunk of stream) {
		header = Buffer.concat([header, chunk]);
		if (header.length >= 5) break;
	}
	expect(header.subarray(0, 5).toString()).toBe("%PDF-");
	await expect(page).toHaveURL(/\/dashboard/u);
});

test.describe("touch controls", () => {
	test.use({ hasTouch: true });
	test("keyboard and touch card controls preserve selection, focus, mutations and feature gates", async ({
		authPage: page,
	}, info) => {
		const id = await seedLibrary(page, false);
		const api = variantClient(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/dashboard?locale=en-US&view=grid");
		let card = page.getByRole("article", { name: savedTitle, exact: true });
		const menu = () => card.getByRole("button", { name: "More actions", exact: true });
		await menu().focus();
		await page.keyboard.press("Enter");
		await expect(page.getByRole("menu")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(menu()).toBeFocused();
		await menu().tap();
		await expect(page.getByRole("menuitem", { name: "Copy public link" })).toHaveCount(0);
		await expect(page.getByRole("menuitem", { name: "Copies and languages" })).toBeVisible();
		await page.getByRole("menuitem", { name: "Select", exact: true }).click();
		await expect(card.getByRole("checkbox")).toBeChecked();
		await expect(
			page.getByRole("toolbar", { name: "Selected documents" }).getByRole("button", { name: "Select all" }),
		).toBeVisible();
		await card.getByRole("link", { name: savedTitle, exact: true }).tap();
		await expect(page).toHaveURL(/\/dashboard/);
		await expect(card.getByRole("checkbox")).not.toBeChecked();
		await menu().click();
		await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
		const name = `${savedTitle} renamed`;
		await page.getByRole("textbox", { name: "Name", exact: true }).fill(name);
		await page.keyboard.press("Enter");
		card = page.getByRole("article", { name, exact: true });
		await expect(card).toBeVisible();
		await menu().click();
		await page.getByRole("menuitem", { name: "Tags", exact: true }).click();
		const tags = page.getByRole("dialog", { name: "Tags", exact: true });
		await tags.getByRole("combobox").fill("Synthetic tag");
		await page.keyboard.press("Enter");
		await tags.getByRole("button", { name: "Save", exact: true }).click();
		await expect(tags).not.toBeVisible();
		await expect
			.poll(async () => (await api.documents.list({ trashed: false })).find((item) => item.id === id)?.tags)
			.toContain("Synthetic tag");
		await menu().click();
		await page.getByRole("menuitem", { name: "Lock editing", exact: true }).click();
		await menu().click();
		await expect(page.getByRole("menuitem", { name: "Rename", exact: true })).toBeDisabled();
		await expect(page.getByRole("menuitem", { name: "Move to Trash", exact: true })).toBeDisabled();
		await page.getByRole("menuitem", { name: "Unlock", exact: true }).click();
		await menu().click();
		const duplicateResponse = page.waitForResponse((response) => response.url().includes("/resume/duplicate"));
		await page.getByRole("menuitem", { name: "Duplicate", exact: true }).click();
		const denied = await duplicateResponse;
		expect(denied.status()).toBe(412);
		expect(await denied.json()).toMatchObject({ json: { data: { reason: "BASE_CV_LIMIT" } } });
		await expect(page.getByRole("article", { name: `${name} (copy)`, exact: true })).toHaveCount(0);
		await expect(card).toBeVisible();
		await menu().click();
		await page.getByRole("menuitem", { name: "Move to Trash", exact: true }).click();
		await expect(card).toHaveCount(0);
		await page.getByRole("button", { name: "Undo", exact: true }).click();
		await expect(card).toBeVisible();
		const applicationId = await api.applications.create({ company: "Synthetic employer", role: "Engineer" });
		const letter = page.getByRole("article", { name: "Synthetic English letter", exact: true });
		await letter.getByRole("button", { name: "More actions", exact: true }).click();
		await page.getByRole("menuitem", { name: "Duplicate", exact: true }).click();
		await expect(page.getByRole("article", { name: "Synthetic English letter (copy)", exact: true })).toBeVisible();
		await letter.getByRole("button", { name: "More actions", exact: true }).click();
		await page.getByRole("menuitem", { name: "Link to application", exact: true }).click();
		const linkDialog = page.getByRole("dialog", { name: "Link to application", exact: true });
		await linkDialog.getByRole("combobox").click();
		await page.getByRole("option", { name: /Engineer.*Synthetic employer/ }).click();
		await expect(linkDialog).not.toBeVisible();
		await expect(letter).toContainText("Engineer · Synthetic employer");
		await capture(page, info, "linked-letter-mobile");
		await api.applications.delete({ id: applicationId });
		await card.getByRole("link", { name, exact: true }).click();
		await expect(page).toHaveURL(new RegExp(`/builder/${id}`));
	});
});

test("initial error, compact loading and empty letters retain distinct recovery actions", async ({
	authPage: page,
}, info) => {
	const restoreRead = await failRpcRead(page, "documents/list");
	await page.goto("/dashboard?locale=en-US");
	await expect(page.getByRole("alert")).toContainText("Couldn’t load documents");
	await capture(page, info, "initial-error");
	await restoreRead();
	await page.getByRole("button", { name: "Try again", exact: true }).click();
	await expect(page.locator("main").getByRole("button", { name: "New", exact: true })).toHaveCount(1);
	await expect(page.getByRole("button", { name: "Import PDF", exact: true })).toHaveCount(0);
	await capture(page, info, "empty-account");
	await page.goto("/dashboard?locale=en-US&type=letter");
	await expect(page.getByText("No cover letters yet", { exact: true })).toBeVisible();
	await page.locator("main").getByRole("button", { name: "New", exact: true }).click();
	await expect(page).toHaveURL(/\/builder\/letter\/[^/?]+$/u);
	await capture(page, info, "empty-letters");
});

test("phone documents has one New action and a single filter entry", async ({ authPage: page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/dashboard?locale=en-US&type=resume&tags=%5B%22synthetic%22%5D");
	const main = page.locator("main");
	await expect(main.getByRole("heading", { name: "My documents", exact: true })).toHaveCount(1);
	await expect(main.getByRole("button", { name: "New", exact: true })).toHaveCount(1);
	await expect(main.getByText("Workspace tools", { exact: true })).toHaveCount(0);
	const filters = main.getByRole("button", { name: "Filters 1", exact: true });
	await expect(filters).toBeVisible();
	await filters.click();
	await expect(page.getByRole("dialog").getByRole("combobox", { name: "Sort" })).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(filters).toBeFocused();
});

test("an unavailable CV family offers one return to the document list", async ({ authPage: page }) => {
	await seedExistingResume(page, "Synthetic CV", defaultResumeData);
	await page.goto("/dashboard?locale=en-US&view=list&family=0a000000-0000-4000-8000-000000000009");
	await expect(page.getByText("This CV family is unavailable", { exact: true })).toHaveCount(1);
	await expect(page.getByText("Nothing matches these filters", { exact: true })).toHaveCount(0);
	const back = page.getByRole("button", { name: "Back to all documents", exact: true });
	await expect(back).toHaveCount(1);
	await back.click();
	await expect(page.getByRole("row", { name: /Synthetic CV/ })).toBeVisible();
	await expect(page.getByRole("columnheader", { name: "Application", exact: true })).toHaveCount(0);
});

test("CV kind filter composes with search and limits selection to visible CVs", async ({ authPage: page }) => {
	const id = await seedExistingResume(page, "Main Engineering", defaultResumeData);
	const source = await variantClient(page).resume.getById({ id });
	await variantClient(page).resume.variants.create({
		sourceResumeId: source.id,
		expectedUpdatedAt: source.updatedAt.toISOString(),
		variantKind: "language",
		targetLocale: "ar-SA",
		requestKey: crypto.randomUUID(),
	});
	await page.goto("/dashboard?locale=en-US&type=resume&view=list");
	await page.locator('[data-slot="shell-search"]').click();
	const palette = page.getByRole("dialog");
	await palette
		.locator('[data-slot="command-item"]')
		.filter({ hasText: /^Documents/ })
		.first()
		.click();
	await expect(palette.getByText("Main CV", { exact: true })).toBeVisible();
	await expect(palette.getByRole("option", { name: /Copy of.*Main Engineering/ }).locator("bdi")).toHaveAttribute(
		"dir",
		"auto",
	);
	await page.keyboard.press("Escape");
	await page.getByRole("combobox", { name: "CV kind" }).selectOption("copies");
	await expect(page).toHaveURL(/kind=copies/);
	await expect(page.locator("tbody")).not.toContainText("Copy of");
	await page.locator("table").hover();
	await page.getByRole("checkbox", { name: "Select all" }).check();
	await expect(page.locator("tbody").getByRole("row")).toHaveCount(1);
	await expect(page.locator("tbody").getByRole("checkbox")).toBeChecked();
	await page.getByRole("searchbox").fill("no synthetic match");
	await expect(page.getByText(/Nothing matches/)).toBeVisible();
	await page.getByRole("button", { name: "Clear search and filters" }).click();
	await expect(page.getByRole("combobox", { name: "CV kind" })).toHaveValue("all");
});

test("omits legacy language labels in the library and keeps one in the editor without changing the saved title", async ({
	authPage: page,
}) => {
	const api = variantClient(page);
	const name = "Synthetic letter · English · العربية · English";
	const { id } = await api.coverLetters.create({ name, documentLocale: "en-US" });
	for (const view of ["grid", "list"]) {
		await page.goto(`/dashboard?locale=en-US&type=letter&view=${view}`);
		await expect(page.getByText("Synthetic letter", { exact: true })).toBeVisible();
		await expect(page.getByText(/Synthetic letter ·/)).toHaveCount(0);
	}
	await page.goto(`/builder/letter/${id}?locale=en-US`);
	await expect(page.getByRole("button", { name: "Document menu: Synthetic letter · English" })).toBeVisible();
	expect((await api.coverLetters.getById({ id })).name).toBe(name);
});

test("uses the same width-based tracks in Grid and Folders without moving the toolbar", async ({ authPage: page }) => {
	const api = variantClient(page);
	const id = await seedExistingResume(page, "Synthetic family", defaultResumeData);
	const source = await api.resume.getById({ id });
	await api.resume.variants.create({
		sourceResumeId: id,
		expectedUpdatedAt: source.updatedAt.toISOString(),
		variantKind: "language",
		targetLocale: "ar-SA",
		requestKey: crypto.randomUUID(),
	});
	// Create the language copy before importing legacy inventory above the main-CV limit.
	for (let index = 0; index < 3; index++)
		await seedExistingResume(page, `Synthetic standalone ${index}`, defaultResumeData);
	for (const [width, height, columns] of [
		[1366, 768, 2],
		[1920, 1080, 3],
	] as const) {
		await page.setViewportSize({ width, height });
		await page.goto("/dashboard?locale=en-US&type=resume&view=grid");
		const grid = page.locator('[data-slot="document-grid"]');
		const tracks = (element: Element) => getComputedStyle(element).gridTemplateColumns.split(" ").length;
		await expect.poll(() => grid.evaluate(tracks)).toBe(columns);
		const search = page.getByRole("searchbox");
		await expect(search).toBeVisible();
		const before = await search.boundingBox();
		const shifts = await page.evaluateHandle(() => {
			let total = 0;
			const record = (entries: PerformanceEntry[]) => {
				for (const entry of entries as (PerformanceEntry & { hadRecentInput: boolean; value: number })[]) {
					if (!entry.hadRecentInput) total += entry.value;
				}
			};
			const observer = new PerformanceObserver((list) => record(list.getEntries()));
			observer.observe({ type: "layout-shift" });
			return () => {
				record(observer.takeRecords());
				observer.disconnect();
				return total;
			};
		});
		await page.getByRole("radio", { name: "Folders", exact: true }).click();
		const folders = page.locator('[data-slot="document-folders"]');
		await expect.poll(() => folders.evaluate(tracks)).toBe(columns);
		expect(await search.boundingBox()).toEqual(before);
		await settleScreen(page);
		expect(await shifts.evaluate((read) => read())).toBe(0);
		await shifts.dispose();
	}
});

test("opens a CV family from its folder and keeps selection scoped to visible checkboxes", async ({
	authPage: page,
}) => {
	const api = variantClient(page);
	const id = await seedExistingResume(page, "Synthetic main", defaultResumeData);
	const source = await api.resume.getById({ id });
	const copy = await api.resume.variants.create({
		sourceResumeId: id,
		expectedUpdatedAt: source.updatedAt.toISOString(),
		variantKind: "language",
		targetLocale: "ar-SA",
		requestKey: crypto.randomUUID(),
	});
	const copyName = (await api.resume.getById({ id: copy.resumeId })).name;
	await api.coverLetters.create({ resumeId: copy.resumeId, name: "Synthetic linked letter", documentLocale: "en-US" });
	await api.coverLetters.create({ name: "Synthetic unlinked letter", documentLocale: "en-US" });
	await seedExistingResume(page, "Standalone CV", defaultResumeData);
	await page.goto("/dashboard?locale=en-US");
	await expect(page.getByRole("radio", { name: "Grid", exact: true })).toBeChecked();
	await expect(page.locator('[data-layout="compact"]').first()).toBeVisible();
	await page.goto("/dashboard?locale=en-US&type=resume&view=folders");
	const oneCopy = page.getByRole("button", {
		name: "Show the group for Synthetic main, 1 copy · 1 letter",
		exact: true,
	});
	const folders = page.locator('[data-slot="document-folders"]');
	const folder = folders.getByRole("article", { name: "Synthetic main", exact: true });
	const standalone = page.locator('[data-slot="standalone-documents"]');
	await expect(folders.getByRole("article")).toContainText("Synthetic main");
	await expect(standalone.getByRole("heading", { name: "Standalone documents" })).toBeVisible();
	await expect(
		standalone
			.getByRole("article", { name: "Standalone CV" })
			.getByRole("heading", { name: "Standalone CV", level: 3 }),
	).toBeVisible();
	await expect(page.locator('[data-slot="document-folders"] + [data-slot="standalone-documents"]')).toHaveCount(1);
	await expect(
		folder.locator(`[data-slot="document-folder-preview"] a[href="/builder/${copy.resumeId}"]`),
	).toBeVisible();
	await expect(folder.getByRole("checkbox")).toHaveCount(1);
	await expectPdfInDocumentMenu(page, folder.locator('[data-slot="document-folder-preview"]').first());
	for (const [locale, scale] of [
		["en-US", "none"],
		["ar-SA", "-1"],
	] as const) {
		await page.goto(`/dashboard?locale=${locale}&type=resume&view=folders`);
		const chevrons = folder.locator('[data-icon="caret-right"]');
		await expect(chevrons).toHaveCount(2);
		for (const chevron of await chevrons.all()) {
			await expect(chevron).toHaveCSS("scale", new RegExp(`^${scale}(?: |$)`));
			await expect(chevron).toHaveCSS("rotate", "none");
		}
	}
	await page.goto("/dashboard?locale=en-US&type=resume&view=folders");
	await expect(page.getByRole("article", { name: copyName, exact: true })).toHaveCount(0);
	await folder.hover();
	await folder.getByRole("checkbox").check();
	await page.getByRole("button", { name: "Select all", exact: true }).click();
	await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
	await page.getByRole("button", { name: "Move to Trash", exact: true }).click();
	const confirmation = page.getByRole("alertdialog");
	await expect(confirmation).toContainText(
		"Copies and letters stay in My documents unless you selected them separately.",
	);
	await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
	await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
	await page.getByRole("button", { name: "Clear selection" }).click();
	await oneCopy.focus();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(new RegExp(`[?&]family=${id}`));
	await expect(page.getByRole("heading", { name: "Synthetic main and its 1 copy · 1 letter" })).toBeVisible();
	await expect(page.locator('[data-layout="wide"][data-document-id="' + id + '"]')).toBeVisible();
	const copyRow = page.locator(`[data-layout="family"][data-document-id="${copy.resumeId}"]`);
	await expect(copyRow.getByRole("checkbox")).toBeVisible();
	await expect(copyRow.getByRole("button", { name: "More actions" })).toBeVisible();
	await expectPdfInDocumentMenu(page, copyRow);
	const letterRow = page.getByRole("article", { name: "Synthetic linked letter" });
	await expect(letterRow).toBeVisible();
	await expectPdfInDocumentMenu(page, letterRow);
	await expect(page.getByRole("article", { name: "Synthetic unlinked letter" })).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Back to all documents" })).toBeVisible();
	await expect(page.getByRole("article", { name: "Standalone CV" })).toHaveCount(0);
	await page.goBack();
	await expect(oneCopy).toBeVisible();
	const mainLink = page.locator(`a[href="/builder/${id}"][dir="auto"]`);
	for (const view of ["grid", "list"] as const) {
		await page.goto(`/dashboard?locale=en-US&view=${view}`);
		await expect(page.locator('[data-slot="document-folders"]')).toHaveCount(0);
		const main = page.getByRole(view === "grid" ? "article" : "row").filter({ has: mainLink });
		const copyLink = page.locator(`a[href="/builder/${copy.resumeId}"][dir="auto"]`);
		const copyCard = page.getByRole(view === "grid" ? "article" : "row").filter({ has: copyLink });
		await expectPdfInDocumentMenu(page, main);
		await expectPdfInDocumentMenu(page, copyCard);
		await expect(main.getByRole("button", { name: "Copy for a job", exact: true })).toHaveCount(0);
		await main.getByRole("button", { name: "More actions", exact: true }).click();
		await expect(page.getByRole("menuitem", { name: "Copy for a job" })).toBeEnabled();
		await page.getByRole("menuitem", { name: "Show the group", exact: true }).click();
		await expect(page).toHaveURL(new RegExp(`[?&]family=${id}`));
		await expect(copyRow).toBeVisible();
	}
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/dashboard?locale=en-US");
	await page.getByRole("button", { name: "Filters", exact: true }).click();
	const phoneViews = page.getByRole("dialog").getByRole("radiogroup", { name: "View", exact: true });
	await expect(phoneViews.getByRole("radio")).toHaveCount(3);
	await expect(phoneViews.getByRole("radio", { name: "Grid", exact: true })).toBeChecked();
	await phoneViews.getByRole("radio", { name: "Folders", exact: true }).click();
	await page.goto("/dashboard?locale=en-US");
	await page.getByRole("button", { name: "Filters", exact: true }).click();
	await expect(phoneViews.getByRole("radio", { name: "Folders", exact: true })).toBeChecked();
	await phoneViews.getByRole("radio", { name: "Grid", exact: true }).click();
	await page.goto("/dashboard?locale=en-US");
	await expect(page.locator('[data-layout="compact"]').first()).toBeVisible();
	const phoneMain = page.getByRole("article", { name: "Synthetic main", exact: true }).filter({ has: mainLink });
	await phoneMain.getByRole("button", { name: "More actions", exact: true }).click();
	await expect(page.getByRole("menuitem", { name: "Copy for a job" })).toBeEnabled();
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/dashboard?locale=en-US&view=folders");
	await page.getByRole("tab", { name: /Cover letters/ }).click();
	await page
		.getByRole("article", { name: "Synthetic linked letter" })
		.getByRole("link", { name: "Synthetic main" })
		.click();
	await expect(page).toHaveURL(new RegExp(`[?&]family=${id}`));

	await page.getByRole("button", { name: "Back to all documents" }).click();
	await folder
		.locator('[data-slot="document-card-menu"]')
		.getByRole("button", { name: "More actions", exact: true })
		.click();
	await page.getByRole("menuitem", { name: "Move to Trash", exact: true }).click();
	await confirmation.getByRole("button", { name: "Move to Trash", exact: true }).click();
	await expect(folder).toHaveCount(0);
	await expect(standalone.getByRole("article", { name: copyName, exact: true })).toBeVisible();
	await expect(page.getByRole("article", { name: "Synthetic linked letter", exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Undo", exact: true }).click();
	await expect(folder).toBeVisible();
	await expect(standalone.getByRole("article", { name: copyName, exact: true })).toHaveCount(0);
	await expect(
		folder.locator(`[data-slot="document-folder-preview"] a[href="/builder/${copy.resumeId}"]`),
	).toBeVisible();
});

test("compact grid fits names on one line when space permits and stretches each row", async ({ authPage: page }) => {
	const names = ["QA Word synthetic", "Ineligible Word QA", "سيرة ذاتية بدون عنوان"];
	const longName = "A deliberately long synthetic document name that needs more than one line in the grid";
	for (const name of [longName, ...names]) await seedExistingResume(page, name, defaultResumeData);
	await page.setViewportSize({ width: 1530, height: 900 });

	for (const locale of ["ar-SA", "en-US"] as const) {
		await page.goto(`/dashboard?locale=${locale}&type=resume&view=grid`);
		await page.evaluate(() => document.fonts.ready);
		for (const name of names) {
			const link = page.getByRole("link", { name, exact: true });
			await expect(link).toBeVisible();
			expect(await gridTitleLines(link)).toBe(1);
		}
		expect(await gridTitleLines(page.getByRole("link", { name: longName, exact: true }))).toBeGreaterThan(1);

		const rows = await page.locator('article[data-layout="compact"]').evaluateAll((articles) => {
			const byTop: Record<number, number[]> = {};
			for (const article of articles) {
				const { top, height } = article.getBoundingClientRect();
				(byTop[top] ??= []).push(height);
			}
			return Object.values(byTop);
		});
		expect(rows.some((row) => row.length > 1)).toBe(true);
		for (const row of rows) expect(new Set(row).size).toBe(1);
	}
});

function gridTitleLines(link: Locator) {
	return link.evaluate((element) => {
		const range = document.createRange();
		range.selectNodeContents(element);
		return new Set(Array.from(range.getClientRects(), ({ top }) => top)).size;
	});
}

test.describe("shared tab track geometry", () => {
	for (const locale of ["ar-SA", "en-US"] as const) {
		for (const [width, height] of [
			[1440, 900],
			[1530, 900],
			[1900, 950],
			[390, 844],
		] as const) {
			test(`${locale} ${width} tab tracks fit with classic scrollbars`, async ({ authPage: page }) => {
				await page.setViewportSize({ width, height });
				const geometry = async (minimum: number) => {
					await settleScreen(page);
					const tracks = await page
						.locator(
							'[data-variant="track"][data-slot="tabs-list"], [data-variant="editor-section"], [data-slot="editor-section-bar"]',
						)
						.evaluateAll((elements) =>
							elements
								.filter((element) => element.getClientRects().length)
								.map((element) => {
									const track = element.getBoundingClientRect();
									const active = element.matches('[data-slot="editor-section-bar"]')
										? null
										: element.querySelector('[aria-selected="true"], [aria-current="step"], [aria-current="page"]');
									const tab = active?.getBoundingClientRect();
									const controls = [...element.querySelectorAll('[role="tab"], li > button')]
										.map((control) => control.getBoundingClientRect())
										.filter((bounds) => bounds.width > 0 && bounds.height > 0);
									const wrapped = new Set(controls.map(({ top, height }) => Math.round(top + height / 2))).size > 1;
									const top = wrapped ? Math.min(...controls.map((bounds) => bounds.top)) : tab?.top;
									const bottom = wrapped ? Math.max(...controls.map((bounds) => bounds.bottom)) : tab?.bottom;
									return {
										label: element.getAttribute("aria-label") ?? element.getAttribute("data-slot"),
										clientHeight: element.clientHeight,
										scrollHeight: element.scrollHeight,
										clientWidth: element.clientWidth,
										scrollWidth: element.scrollWidth,
										start: top === undefined ? undefined : Math.round(top - track.top),
										end: bottom === undefined ? undefined : Math.round(track.bottom - bottom),
									};
								}),
						);
					expect(tracks.length).toBeGreaterThanOrEqual(minimum);
					for (const track of tracks) {
						expect(track.scrollHeight, `${track.label} vertical overflow`).toBe(track.clientHeight);
						if (width > 390) expect(track.scrollWidth, `${track.label} horizontal overflow`).toBe(track.clientWidth);
						if (track.start !== undefined && track.end !== undefined && track.scrollWidth === track.clientWidth) {
							expect(track.start, `${track.label} top inset`).toBeGreaterThan(0);
							expect(Math.abs(track.start - track.end), `${track.label} balanced inset`).toBeLessThanOrEqual(1);
						}
					}
				};

				const resumeId = await seedLibrary(page, false);
				const cvLibrary = await variantClient(page).documents.list({ trashed: false });
				const letter = cvLibrary.find(({ type }) => type === "letter");
				if (!letter) throw new Error("Missing synthetic letter");
				await variantClient(page).applications.create({ company: "Synthetic company", role: "Engineer" });
				await page.goto(`/dashboard?locale=${locale}&view=grid`);
				const bar = page.getByRole("tablist", { name: locale === "ar-SA" ? "نوع المستند" : "Document type" });
				await expect(bar).toBeVisible();
				const letters = bar.getByRole("tab", { name: locale === "ar-SA" ? /خطابات التقديم/ : /Cover letters/ });
				await expect(letters).toHaveAccessibleName(
					locale === "ar-SA" ? /خطابات التقديم\s+1\s+تجريبي/u : /Cover letters\s+1\s+Beta/,
				);
				expect(await bar.locator("..").evaluate((element) => element.scrollHeight)).toBe(
					await bar.locator("..").evaluate((element) => element.clientHeight),
				);
				await geometry(1);
				for (const path of [
					"/dashboard/settings",
					"/dashboard/applications?view=list",
					"/dashboard/review-guide?tab=ats",
				]) {
					await page.goto(`${path}${path.includes("?") ? "&" : "?"}locale=${locale}`);
					await test.step(path, () => geometry(width === 390 && path.includes("/settings") ? 0 : 1));
				}
				const ar = locale === "ar-SA";
				await test.step("Application dialogs", async () => {
					await page.goto(`/dashboard/applications?view=list&locale=${locale}`);
					await page.getByRole("button", { name: ar ? "حفظ الوظيفة" : "Save job", exact: true }).click();
					await expect(page.getByRole("dialog").getByRole("tablist")).toBeVisible();
					await geometry(2);
					await page.keyboard.press("Escape");
					const csv = page.getByRole("button", { name: ar ? "استيراد أو تصدير CSV" : "Import or export CSV" });
					await expect(csv).toHaveText("CSV");
					await csv.click();
					await page
						.getByRole("menuitem", { name: ar ? "الاستيراد من ملف CSV" : "Import from CSV", exact: true })
						.click();
					await expect(page.getByRole("dialog").getByRole("tablist")).toBeVisible();
					await geometry(2);
					const sheet = page.getByRole("dialog");
					await sheet.getByRole("button", { name: ar ? /لصق البيانات بدل/ : "Paste data instead" }).click();
					await sheet
						.getByRole("textbox", { name: ar ? "بيانات CSV" : "CSV data" })
						.fill("Company,Role\nSynthetic employer with a long name,Synthetic position with a long name");
					const next = sheet.getByRole("button", { name: ar ? "التالي" : "Next", exact: true });
					await expectNoLayoutShift(page, () => next.click());
					await expectNoLayoutShift(page, () => next.click());
					await expectNoHorizontalOverflow(page);
				});
				const mode = (name: string) =>
					width === 390
						? page
								.getByRole("navigation", { name: ar ? "طرق عرض المحرر" : "Editor views" })
								.getByRole("button", { name, exact: true })
						: page.locator("[data-mode-switch]").getByRole("tab", { name, exact: true });
				await test.step("CV editor tracks", async () => {
					await page.goto(`/builder/${resumeId}?locale=${locale}`);
					await expect(page.locator('[data-slot="write-stepper"]')).toBeVisible();
					await geometry(2);
					await mode(ar ? "التصميم" : "Design").click();
					await expect(page.getByRole("tablist", { name: ar ? "مجموعات التصميم" : "Design groups" })).toBeVisible();
					await geometry(2);
					await mode(ar ? "مراجعة" : "Review").click();
					await expect(page.getByRole("tablist", { name: ar ? "أقسام المراجعة" : "Review sections" })).toBeVisible();
					await geometry(2);
				});
				await test.step("Cover letter editor tracks", async () => {
					await page.goto(`/builder/letter/${letter.id}?locale=${locale}`);
					await mode(ar ? "التصميم" : "Design").click();
					await expect(page.getByRole("tablist", { name: ar ? "مجموعات التصميم" : "Design groups" })).toBeVisible();
					await geometry(2);
					await expect(
						page.getByRole("button", { name: ar ? "تنزيل PDF" : "Download PDF", exact: true }),
					).toBeVisible();
					await page.keyboard.press("Control+Shift+E");
					await expect(page.getByRole("dialog").getByRole("tablist")).toBeVisible();
					await geometry(1);
				});
			});
		}
	}
});

test("phone document menu scrolls the last command fully into view without shifting the page", async ({
	authPage: page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(
		await page.request.post("/api/openapi/resumes", {
			data: { name: "Synthetic CV for verifying the phone action menu", tags: [], withSampleData: false },
		}),
	).toBeOK();
	await page.goto("/dashboard?locale=en-US&view=grid");
	const more = page.getByRole("main").getByRole("button", { name: "More actions", exact: true }).first();
	const menu = page.getByRole("menu");
	await expectNoLayoutShift(page, async () => {
		await more.click();
		await expect(menu).toBeVisible();
	});
	await page.keyboard.press("Escape");
	await more.press("Enter");
	await expect(menu).toBeVisible();
	await page.keyboard.press("End");
	const last = menu.getByRole("menuitem").last();
	await expect(last).toBeFocused();
	await expect(last).toBeInViewport({ ratio: 1 });
	await expectLabelsFit(last);
	await expectNoHorizontalOverflow(page);
});
