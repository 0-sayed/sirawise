import type { Page } from "@playwright/test";
import { createSampleResumeFromDashboard } from "../fixtures/resume";
import { expect, test } from "../fixtures/test";

test("the Design panel ends at its last group while nearby tabs remain selectable", async ({
	authPage: page,
}, info) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await createSampleResumeFromDashboard(page, info);
	await page.locator("[data-mode-switch]").getByRole("tab", { name: "Design", exact: true }).click();
	const panel = page.locator("[data-editor-section-scroll]:visible");
	const tabs = page.locator('[data-slot="editor-section-bar"]:visible').getByRole("tab");
	await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));
	await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
	const pageTab = tabs.getByText("Page", { exact: true });
	await pageTab.click();
	await expect(tabs.filter({ hasText: /^Page$/ })).toHaveAttribute("aria-selected", "true");
	await expect
		.poll(() =>
			panel.evaluate((element) => {
				const last = element.querySelector("#design-advanced")?.getBoundingClientRect();
				const selected = element.querySelector("#design-page")?.getBoundingClientRect();
				const bounds = element.getBoundingClientRect();
				return !!last && !!selected && selected.bottom > bounds.top && bounds.bottom - last.bottom < last.height;
			}),
		)
		.toBe(true);
});

for (const width of [390, 1440]) {
	test(`the editor modes share one inset section track at ${width}px`, async ({ authPage: page }, info) => {
		await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
		await createSampleResumeFromDashboard(page, info);
		const modeSwitch = page.locator("[data-mode-switch]");
		const phoneViews = page.getByRole("navigation", { name: "Editor views" });
		const bar = page.locator('[data-slot="editor-section-bar"]:visible');
		const layouts = [];
		for (const mode of ["Write", "Design", "Review"]) {
			if (width === 390) {
				await phoneViews.getByRole("button", { name: mode, exact: true }).press("Enter");
			} else {
				await modeSwitch.getByRole("tab", { name: mode, exact: true }).click();
			}
			const track = bar.locator('[data-variant="editor-section"]');
			await expect(track).toBeVisible();
			layouts.push(
				await track.evaluate((element) => {
					const wrapper = element.parentElement;
					if (!wrapper) throw new Error("The editor section bar is missing");
					const style = getComputedStyle(wrapper);
					const bounds = element.getBoundingClientRect();
					return {
						inset: Number.parseFloat(style.paddingInlineStart),
						verticalInset: Number.parseFloat(style.paddingBlockStart),
						height: bounds.height,
						width: bounds.width,
						divider: Number.parseFloat(style.borderBlockEndWidth),
					};
				}),
			);
		}
		const [write, design, review] = layouts;
		if (!write || !design || !review) throw new Error("All three editor tracks must be measured");
		expect(write.inset).toBeGreaterThan(0);
		expect(write.divider).toBeGreaterThan(0);
		// Transformed DOM bounds can differ by less than a thousandth of a CSS pixel.
		for (const track of [write, review]) {
			expect(track.inset).toBe(design.inset);
			expect(track.verticalInset).toBe(design.verticalInset);
			expect(track.divider).toBe(design.divider);
			expect(track.width).toBeCloseTo(design.width, 3);
		}
		expect(review.height).toBeCloseTo(design.height, 3);
		if (width === 390) expect(write.height).toBeGreaterThan(design.height);
		else expect(write.height).toBeCloseTo(design.height, 3);
	});
}

async function expectCenteredGrip(page: Page) {
	await expect
		.poll(() =>
			page.evaluate(() => {
				const panel = document.querySelector(".editor-standard-layout > .editor-panel-container");
				const grip = document.querySelector(".editor-panel-grip");
				if (!panel || !grip) throw new Error("The editor panel is missing");
				const p = panel.getBoundingClientRect();
				const g = grip.getBoundingClientRect();
				const style = getComputedStyle(panel);
				const border = Number.parseFloat(style.borderInlineEndWidth);
				const line = style.direction === "rtl" ? p.left + border / 2 : p.right - border / 2;
				return Math.abs(line - (g.left + g.width / 2));
			}),
		)
		.toBeLessThanOrEqual(0.5);
}

for (const locale of ["ar-SA", "en-US"]) {
	test(`editor grip stays centered before and after a drag in ${locale}`, async ({ authPage: page, baseURL }, info) => {
		if (!baseURL) throw new Error("The browser base URL is missing");
		await page.setViewportSize({ width: 1366, height: 768 });
		await createSampleResumeFromDashboard(page, info);
		const path = new URL(page.url()).pathname;
		await page.request.post("/api/auth/update-user", { headers: { origin: baseURL }, data: { uiLocale: locale } });
		await page.goto(`${path}?locale=${locale}`);
		const steps = page.locator('[data-slot="write-stepper"]');
		await expect(steps.getByRole("button")).toHaveCount(6);
		const stepLayout = await steps.evaluate((element) => {
			const buttons = Array.from(element.querySelectorAll("button"));
			return {
				rows: new Set(buttons.map((button) => button.offsetTop)).size,
				fits: element.scrollWidth <= element.clientWidth,
				multiline: buttons.some((button) => getComputedStyle(button).whiteSpace !== "nowrap"),
			};
		});
		expect(stepLayout).toEqual({ rows: 1, fits: true, multiline: false });
		expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(768);
		await expect(steps).toHaveAttribute("data-variant", "editor-section");
		const handle = page.locator(".editor-panel-resizer");
		await handle.dblclick();
		await expectCenteredGrip(page);
		const before = Number(await handle.getAttribute("aria-valuenow"));
		const box = await handle.boundingBox();
		if (!box) throw new Error("The resize handle is missing");
		const x = box.x + box.width / 2;
		const y = box.y + box.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + (locale === "ar-SA" ? -96 : 96), y, { steps: 8 });
		await page.mouse.up();
		await expect(handle).toHaveAttribute("aria-valuenow", String(before + 96));
		await expectCenteredGrip(page);
		await handle.focus();
		await page.keyboard.press("End");
		const wide = page.locator(".editor-panel-fields .editor-panel-short-field.col-span-full").first();
		await expect(wide).toBeVisible();
		await expect(wide).toHaveCSS("grid-column-start", "1");
		await expect(wide).toHaveCSS("grid-column-end", "-1");
	});
}

test("the phone keeps writing steps visible and reveals the active step when the form scrolls", async ({
	authPage: page,
}, info) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await createSampleResumeFromDashboard(page, info);
	const steps = page.locator('[data-slot="write-stepper"]');
	const form = page.locator("[data-editor-section-scroll]:visible");
	await expect(form).toHaveCount(1);
	const selected = steps.locator('[aria-current="step"]');
	const selectedBackground = await selected.evaluate((element) => getComputedStyle(element).backgroundColor);
	await selected.hover();
	await expect(selected).toHaveCSS("background-color", selectedBackground);
	await page.mouse.move(0, 0);
	const before = await steps.boundingBox();
	await form.evaluate((element) => element.scrollTo(0, element.scrollHeight));
	await expect(steps.getByRole("button").first()).not.toHaveAttribute("aria-current", "step");
	expect((await steps.boundingBox())?.y).toBe(before?.y);
	await expect
		.poll(() =>
			steps.locator('[aria-current="step"]').evaluate((active) => {
				const bounds = active.getBoundingClientRect();
				const track = active.closest('[data-slot="write-stepper"]')?.getBoundingClientRect();
				return Boolean(track && bounds.left >= track.left - 1 && bounds.right <= track.right + 1);
			}),
		)
		.toBe(true);
	const last = steps.getByRole("button").last();
	await last.focus();
	await expect(last).toBeFocused();
	await expect
		.poll(() =>
			last.evaluate((tab) => {
				const bounds = tab.getBoundingClientRect();
				const track = tab.closest('[data-variant="editor-section"]')?.getBoundingClientRect();
				return Boolean(track && bounds.left >= track.left - 1 && bounds.right <= track.right + 1);
			}),
		)
		.toBe(true);
});

test("the phone entry editor traps keyboard focus and returns it to the entry", async ({ authPage: page }, info) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await createSampleResumeFromDashboard(page, info);
	const section = page.locator('[data-section-id="experience"]');
	const heading = section.locator("button[aria-expanded]").first();
	if ((await heading.getAttribute("aria-expanded")) !== "true") await heading.click();
	const entry = section.locator('[data-slot="collapsible-content"] button[aria-expanded]').first();
	await entry.click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();
	await expect(dialog.locator('[data-slot="back-navigation"]')).toBeFocused();
	await page.keyboard.press("Shift+Tab");
	await expect(dialog.locator(":focus")).toBeVisible();
	await page.keyboard.press("Tab");
	await expect(dialog.locator('[data-slot="back-navigation"]')).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(dialog).toBeHidden();
	await expect(entry).toBeFocused();
});

test("advanced photo settings stay in the writing panel without an inner scrollbar", async ({
	authPage: page,
}, info) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await createSampleResumeFromDashboard(page, info);
	const photo = page.locator("#sidebar-picture");
	const trigger = photo.locator('[data-slot="collapsible-trigger"]').first();
	await trigger.click();
	const more = photo.getByRole("button", { name: "More options", exact: true });
	await more.click();
	const settings = photo.locator('[data-slot="collapsible-content"]').last();
	await expect(more).toHaveAttribute("aria-expanded", "true");
	await expect(settings).toHaveCSS("overflow", "visible");
	const last = settings.getByRole("spinbutton").last();
	await last.scrollIntoViewIfNeeded();
	await expect(last).toBeInViewport({ ratio: 1 });
	expect(
		await settings.evaluate((element) =>
			[element, ...element.querySelectorAll("*")].some(
				(node) => /auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight,
			),
		),
	).toBe(false);
});
