import type { Locator } from "@playwright/test";
import { expect, test } from "@playwright/test";

async function bounds(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) throw new Error("Expected a visible element");
	return box;
}

function option(panel: Locator, name: string, value: string) {
	return panel.locator(`[data-style-lab-choice="${name}"] [data-style-lab-option="${value}"]`);
}

const labels = {
	"ar-SA": {
		title: "مختبر المظهر",
		dock: "تثبيت مختبر المظهر",
		float: "تعويم مختبر المظهر",
		minimize: "أغلق مختبر المظهر",
		help: "ساعدني في الاختيار",
		changed: "ما الذي تغيّر",
		changedCount: "1 من 70",
		changedName: "ما الذي تغيّر: 1 من 70 إعدادًا",
	},
	"en-US": {
		title: "Style lab",
		dock: "Dock Style lab",
		float: "Float Style lab",
		minimize: "Close Style lab",
		help: "Help me choose",
		changed: "What changed",
		changedCount: "1 of 70",
		changedName: "What changed: 1 of 70 settings",
	},
};

test("a minimized preset keeps the application theme and the gallery restores keyboard focus", async ({ page }) => {
	await page.emulateMedia({ colorScheme: "dark" });
	await page.goto("/?locale=en-US");
	const launcher = page.getByRole("button", { name: "Style lab", exact: true });
	await launcher.press("Enter");
	const panel = page.getByRole("complementary", { name: "Style lab" });
	const minimize = panel.getByRole("button", { name: labels["en-US"].minimize });
	const galleryOption = panel.getByRole("radio", { name: "Component gallery" });
	const gallery = page.getByRole("region", { name: "Component gallery" });
	await option(panel, "preset", "warm-paper").click();
	await galleryOption.press("Space");
	await expect(gallery).toBeVisible();
	await expect(gallery.locator('[data-slot="shell-search"]')).toHaveCount(0);
	await gallery.getByRole("button", { name: /^Back to / }).press("Enter");
	await expect(galleryOption).toBeFocused();

	await galleryOption.press("Space");
	await expect(gallery).toBeVisible();
	await minimize.press("Enter");
	await expect(launcher).toBeFocused();
	await page.reload();
	const html = page.locator("html");
	await expect(panel).toHaveCount(0);
	await expect(html).toHaveAttribute("data-style-preset", "warm-paper");
	await expect(html).toHaveClass(/\bdark\b/u);
});

test("Style lab stops page motion until it closes", async ({ page }) => {
	await page.goto("/?locale=en-US");
	const trigger = page.getByRole("button", { name: "Style lab", exact: true });
	const drift = () =>
		page.evaluate(() =>
			document
				.getAnimations()
				.some((animation) => animation instanceof CSSAnimation && animation.animationName === "landing-drift"),
		);

	await expect.poll(drift).toBe(true);
	await trigger.click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await option(panel, "preset", "warm-paper").click();
	await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
	await panel.getByRole("button", { name: labels["en-US"].minimize }).click();
	await expect.poll(drift).toBe(true);
});

test("motion choices play distinct specimens and one page sample", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	const search = panel.getByRole("searchbox");
	await search.fill("Motion");
	const pageSample = page.locator("[data-style-lab-page] [data-style-motion-sample]").first();
	const pageMotion = () => pageSample.evaluate((node) => node.getAnimations().length);
	const specimens = new Set<string>();
	const samples = new Set<string>();
	for (const value of ["preset", "full", "reduced", "none"]) {
		const choice = option(panel, "motion", value);
		await choice.click();
		const demo = choice.locator("[data-style-specimen-motion] > i");
		await expect.poll(() => demo.evaluate((node) => node.getAnimations().length)).toBe(value === "none" ? 0 : 1);
		specimens.add(
			await demo.evaluate((node) => {
				const { animationName, animationDuration } = getComputedStyle(node);
				return animationName + animationDuration;
			}),
		);
		if (value !== "none") {
			await expect(async () => {
				const sample = await pageSample.evaluate((node) => {
					const style = getComputedStyle(node);
					const animation = node.getAnimations()[0];
					if (!animation) return null;
					const currentTime = animation.currentTime;
					animation.currentTime = 0;
					const result = { opacity: style.opacity, transform: style.transform };
					animation.currentTime = currentTime;
					return result;
				});
				expect(sample).toBeTruthy();
				expect(sample?.transform === "none").toBe(value === "reduced");
				expect(Number(sample?.opacity)).toBeLessThan(1);
				samples.add(JSON.stringify(sample));
			}).toPass({ intervals: [16, 32, 64] });
		} else {
			const sample = await pageSample.evaluate((node) => {
				const { opacity, transform } = getComputedStyle(node);
				return { opacity, transform };
			});
			expect(sample).toEqual({ opacity: "1", transform: "none" });
			samples.add(JSON.stringify(sample));
		}
		await expect.poll(pageMotion).toBe(0);
	}
	expect(specimens.size).toBe(4);
	expect(samples.size).toBe(4);
	await option(panel, "motion", "full").hover();
	await expect.poll(pageMotion).toBe(1);
	await search.fill("Text contrast");
	await expect(panel.locator("[data-style-specimen-motion]")).toHaveCount(0);
	await expect(page.locator("html")).toHaveAttribute("data-style-motion", "none");
	await panel.getByRole("button", { name: "Close Style lab" }).click();
	await expect(page.locator("html")).toHaveAttribute("data-style-motion", "none");
});

test("neutral tones and text contrast reach the gallery and their specimens", async ({ page }) => {
	await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
	await page.addInitScript(() => localStorage.setItem("sirawise:style-lab", '{"palette":"burgundy"}'));
	await page.goto("/?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await panel.getByRole("radio", { name: "Component gallery" }).click();
	const gallery = page.locator("[data-style-lab-gallery]");
	const card = gallery.locator('[data-slot="section-card"]').first();
	const text = card.locator(".text-ink-2").first();
	const search = panel.getByRole("searchbox");
	await search.fill("Neutral color tone");
	const counts = [new Set<string>(), new Set<string>(), new Set<string>(), new Set<string>()];
	for (const tone of ["warm", "neutral", "cool"]) {
		const choice = option(panel, "neutralTone", tone);
		await choice.click();
		const pageColor = await gallery.evaluate((node) => getComputedStyle(node).backgroundColor);
		const surface = await card.evaluate((node) => getComputedStyle(node).backgroundColor);
		const border = await card.evaluate((node) => getComputedStyle(node).borderTopColor);
		const ink = await text.evaluate((node) => getComputedStyle(node).color);
		const sample = choice.locator("[data-style-specimen-neutral]");
		const swatch = sample.locator("span");
		await expect(sample).toHaveCSS("background-color", pageColor);
		await expect(swatch).toHaveCSS("background-color", surface);
		await expect(swatch).toHaveCSS("border-top-color", border);
		await expect(swatch).toHaveCSS("color", ink);
		[pageColor, surface, border, ink].forEach((value, index) => counts[index]?.add(value));
	}
	expect(counts.map(({ size }) => size)).toEqual([3, 3, 3, 3]);

	await search.fill("Text contrast");
	const colors = new Set<string>();
	for (const value of ["preset", "normal", "high"]) {
		const choice = option(panel, "contrast", value);
		await choice.click();
		const color = await text.evaluate((node) => getComputedStyle(node).color);
		await expect(choice.locator("[data-style-specimen-contrast] > :last-child")).toHaveCSS("color", color);
		colors.add(color);
	}
	expect(colors.size).toBe(3);
});

test("logo size uses the real mark and selects only the chosen card", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await panel.getByRole("searchbox").fill("Logo size");
	const choices = panel.locator('[data-style-lab-choice="logoSize"]');
	await expect(option(panel, "logoSize", "preset")).toContainText("(same as Standard)");
	const visibleMark = page.locator("header [data-slot=brand-mark] img:visible").first();
	const widths = new Map<string, number>();
	for (const value of ["preset", "standard", "prominent"]) {
		const choice = option(panel, "logoSize", value);
		await choice.click();
		await expect(choices.getByRole("radio", { checked: true })).toHaveCount(1);
		await expect(choice.getByRole("radio")).toBeChecked();
		const specimen = choice.locator("[data-style-specimen-logo] img:visible");
		await expect(specimen).toHaveAttribute("src", /\/master-cv\/(dark|light)\.svg$/);
		const width = await visibleMark.evaluate((node) => getComputedStyle(node).inlineSize);
		await expect(specimen).toHaveCSS("inline-size", width);
		widths.set(value, Number.parseFloat(width));
	}
	expect(widths.get("preset")).toBe(widths.get("standard"));
	expect(widths.get("prominent")).toBeGreaterThan(widths.get("standard") ?? Number.POSITIVE_INFINITY);
});

test("Style lab keeps one Phosphor stylesheet and clears it when returning to Hugeicons", async ({ page }) => {
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await panel.getByRole("searchbox").fill("Icon set");

	const icon = page.locator("main [data-slot=icon]").first();
	const phosphorSheets = () =>
		page.evaluate(
			() =>
				[...document.styleSheets].filter((sheet) =>
					[...sheet.cssRules].some(
						(rule) => rule instanceof CSSFontFaceRule && rule.style.fontFamily.includes("Phosphor"),
					),
				).length,
		);
	for (const style of ["thin", "bold", "thin"]) {
		await option(panel, "iconSet", style).click();
		await expect(icon.locator(`.ph-${style}`)).toBeVisible();
		await expect.poll(phosphorSheets).toBe(1);
	}
	await option(panel, "iconSet", "hugeicons").click();
	await expect(icon.locator("svg")).toBeVisible();
	await expect.poll(phosphorSheets).toBe(0);
});

test("landing language label fits the Pure White preset on a phone", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/?locale=en-US");
	const banner = page.getByRole("banner");
	await banner.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await option(panel, "preset", "clean-white").click();
	await expect(page.locator("html")).toHaveAttribute("data-style-preset", "clean-white");
	await panel.getByRole("button", { name: labels["en-US"].minimize }).press("Enter");
	const language = banner.getByRole("button", { name: "Switch interface to Arabic" });
	await expect(language).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	const button = await bounds(language);
	const label = await bounds(language.getByText("Arabic", { exact: true }));
	expect(label.x).toBeGreaterThanOrEqual(button.x);
	expect(label.x + label.width).toBeLessThanOrEqual(button.x + button.width);
});

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`preview controls share the toolbar grid and switch locally in ${locale}`, async ({ page }) => {
		const arabic = locale === "ar-SA";
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(`/auth/login?locale=${locale}`);
		await page.getByRole("button", { name: labels[locale].title, exact: true }).click();
		const panel = page.getByRole("complementary", { name: labels[locale].title });
		const language = panel.getByRole("radiogroup", { name: arabic ? "لغة المعاينة" : "Preview language" });
		const width = panel.getByRole("radiogroup", { name: arabic ? "عرض المعاينة" : "Preview width" });
		const search = panel.getByRole("searchbox");

		for (const viewport of [
			{ width: 1440, height: 900 },
			{ width: 390, height: 844 },
		]) {
			await page.setViewportSize(viewport);
			const [languageBox, widthBox, searchBox] = await Promise.all([bounds(language), bounds(width), bounds(search)]);
			expect(languageBox.height).toBe(widthBox.height);
			expect(languageBox.y).toBe(widthBox.y);
			expect(Math.min(languageBox.x, widthBox.x)).toBeCloseTo(searchBox.x, 0);
			expect(Math.max(languageBox.x + languageBox.width, widthBox.x + widthBox.width)).toBeCloseTo(
				searchBox.x + searchBox.width,
				0,
			);
		}

		await page.setViewportSize({ width: 1440, height: 900 });
		await panel.getByRole("separator").press("Home");
		const [languageBox, widthBox, searchBox] = await Promise.all([bounds(language), bounds(width), bounds(search)]);
		expect(languageBox.y).toBeLessThan(widthBox.y);
		for (const group of [languageBox, widthBox]) {
			expect(group.x).toBeCloseTo(searchBox.x, 0);
			expect(group.width).toBeCloseTo(searchBox.width, 0);
		}

		const tabletName = arabic ? "عرض الجهاز اللوحي" : "Tablet width";
		const tablet = width.getByRole("radio", { name: tabletName });
		await tablet.hover();
		await expect(page.getByRole("tooltip")).toHaveText(tabletName);
		await tablet.click();
		await expect(tablet).toBeChecked();
		await tablet.press(arabic ? "ArrowLeft" : "ArrowRight");
		await expect(width.getByRole("radio", { name: arabic ? "عرض الهاتف" : "Phone width" })).toBeChecked();

		await expect(language.getByRole("radio", { name: arabic ? "العربية" : "English" })).toBeChecked();
		await language.getByRole("radio", { name: arabic ? "English" : "العربية" }).click();
		await expect(page.locator("html")).toHaveAttribute("lang", arabic ? "en-US" : "ar-SA");
		await expect(page).toHaveURL(`/auth/login?locale=${locale}`);
	});

	test(`Style lab uses a comparison icon and a localized settings count in ${locale}`, async ({ page }) => {
		const label = labels[locale];
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/auth/login?locale=${locale}`);
		await page.getByRole("button", { name: label.title, exact: true }).click();
		const panel = page.getByRole("complementary", { name: label.title });
		await option(panel, "preset", "clean-white").click();
		const changed = panel.getByRole("button", { name: label.changedName, exact: true });
		await expect(changed.getByText(label.changed, { exact: true })).toBeVisible();
		await expect(changed.getByText(label.changedCount, { exact: true })).toBeVisible();

		const help = panel.getByRole("button", { name: label.help, exact: true });
		await expect(help.locator('[data-icon="arrows-left-right"]')).toBeVisible();
		await help.click();
		await expect(panel.locator("[data-style-lab-wizard]")).toBeVisible();
		await expect(panel.locator('[data-icon*="spark"], [data-icon*="magic"]')).toHaveCount(0);
	});

	test(`Style lab keeps the workspace visible and remembers window geometry in ${locale}`, async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(`/auth/login?locale=${locale}`);
		const label = labels[locale];
		const launcher = page.getByRole("button", { name: label.title, exact: true });
		const panel = page.getByRole("complementary", { name: label.title });
		const workspace = page.locator("[data-style-lab-workspace]");
		await launcher.click();
		await expect(panel).toHaveAttribute("data-style-lab-panel", "docked");
		await expect(panel.getByRole("button", { name: label.dock })).toHaveAttribute("aria-pressed", "true");

		const splitter = panel.getByRole("separator");
		await splitter.press("End");
		await expect(splitter).toHaveAttribute("aria-valuenow", "520");
		const dock = await bounds(panel);
		expect(dock).toEqual({ x: 920, y: 0, width: 520, height: 900 });
		expect(await bounds(workspace)).toEqual({ x: 0, y: 0, width: 920, height: 900 });
		const grip = await bounds(splitter);
		await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
		await page.mouse.down();
		await page.mouse.move(grip.x + grip.width / 2 + 400, grip.y + grip.height / 2);
		await page.mouse.up();
		await expect(splitter).toHaveAttribute("aria-valuenow", "300");
		await splitter.press("ArrowLeft");
		await expect(splitter).toHaveAttribute("aria-valuenow", "316");
		expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(900);

		await panel.getByRole("button", { name: label.float }).click();
		await expect(panel).toHaveAttribute("data-style-lab-panel", "floating");
		await expect(workspace).toHaveCSS("display", "contents");
		const heading = await bounds(panel.getByRole("heading", { name: label.title }));
		await page.mouse.move(heading.x + heading.width / 2, heading.y + heading.height / 2);
		await page.mouse.down();
		await page.mouse.move(200, 103, { steps: 3 });
		await page.mouse.up();
		const moved = await bounds(panel);
		expect(moved.x).toBeLessThan(992);
		const resize = await bounds(panel.locator("[data-style-lab-float-resize]"));
		await page.mouse.move(resize.x + resize.width / 2, resize.y + resize.height / 2);
		await page.mouse.down();
		await page.mouse.move(resize.x + resize.width / 2 + 65, resize.y + resize.height / 2 - 80);
		await page.mouse.up();
		const resized = await bounds(panel);
		expect(resized.width).toBeGreaterThan(moved.width);
		expect(resized.height).toBeLessThan(moved.height);

		await panel.getByRole("button", { name: label.minimize }).click();
		await expect(panel).toHaveCount(0);
		await expect(launcher).toBeFocused();
		await page.reload();
		await expect(launcher).toBeVisible();
		await expect(panel).toHaveCount(0);
		await launcher.click();
		await expect(panel).toHaveAttribute("data-style-lab-panel", "floating");
		expect(await bounds(panel)).toEqual(resized);
		await page.reload();
		await expect(panel).toHaveAttribute("data-style-lab-panel", "floating");
		expect(await bounds(panel)).toEqual(resized);
		await panel.getByRole("button", { name: label.dock }).click();
		await expect(panel).toHaveAttribute("data-style-lab-panel", "docked");
		expect((await bounds(panel)).width).toBe(316);
	});
}

test("Style lab copies a readable message, offers selected text, and pastes a saved look", async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
	});
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await option(panel, "preset", "warm-paper").click();
	const search = panel.getByRole("searchbox");
	await search.fill("Accent color");
	await option(panel, "accent", "forest").click();
	const copy = panel.getByRole("button", { name: "Copy my look" });
	await copy.click();

	const dialog = page.getByRole("dialog");
	const selection = dialog.getByRole("textbox", { name: "Copy my look" });
	await expect(selection).toBeFocused();
	const text = await selection.inputValue();
	expect(text).toContain("Preset: Warm Paper\n- Accent color: Forest green (#28583e)");
	expect(await selection.evaluate((input: HTMLTextAreaElement) => input.selectionEnd - input.selectionStart)).toBe(
		text.length,
	);
	await dialog.press("Escape");
	await panel.getByRole("button", { name: "Saved looks", exact: true }).click();
	await dialog.getByLabel("Look name").fill("Forest");
	await dialog.getByRole("button", { name: "Save current look" }).click();
	await dialog.press("Escape");
	await search.clear();
	await option(panel, "preset", "current").click();
	await panel.getByRole("button", { name: "Saved looks", exact: true }).click();
	const forestLook = dialog.getByRole("listitem").filter({ hasText: "Forest" });
	const thumbnail = forestLook.locator("[data-lab-saved-thumbnail]");
	await expect(thumbnail).toBeVisible();
	await expect(thumbnail.locator("[data-style-specimen-workspace] b").first()).toHaveCSS(
		"background-color",
		"rgb(40, 88, 62)",
	);
	await forestLook.getByRole("button", { name: "Forest", exact: true }).click();
	await expect(forestLook.getByRole("button", { name: "Forest", exact: true })).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator("html")).toHaveAttribute("data-style-preset", "warm-paper");
	await forestLook.getByRole("button", { name: "Delete", exact: true }).click();
	await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
	await expect(forestLook).toBeVisible();
	await forestLook.getByRole("button", { name: "Copy" }).click();
	await expect(selection).toHaveValue(text);
	await dialog.press("Escape");
	await panel.getByRole("button", { name: "Share", exact: true }).click();
	await page.getByRole("menuitem", { name: "Paste a look" }).click();
	await dialog.getByRole("textbox", { name: "Shared look or settings code" }).fill(text);
	await dialog.getByRole("button", { name: "Apply", exact: true }).click();
	await expect(option(panel, "preset", "warm-paper").getByRole("radio")).toBeChecked();
	await search.fill("Accent color");
	await expect(option(panel, "accent", "forest").getByRole("radio")).toBeChecked();

	await page.evaluate(() => {
		Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.resolve() } });
	});
	await copy.click();
	await expect(panel.getByText("Copied", { exact: true })).toBeVisible();
	await expect(selection).toHaveCount(0);
});

test("Style lab fits narrow viewports in both docked and floating modes", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await expect(panel).toHaveAttribute("data-style-lab-panel", "docked");
	const box = await bounds(panel);
	const workspace = await bounds(page.locator("[data-style-lab-workspace]"));
	expect(box.width).toBe(390);
	expect(box.y).toBeCloseTo(workspace.height, 0);

	await panel.getByRole("button", { name: "Float Style lab" }).click();
	await expect(panel).toHaveAttribute("data-style-lab-panel", "floating");
	const window = await bounds(panel);
	expect(window.x).toBeGreaterThanOrEqual(0);
	expect(window.y).toBeGreaterThanOrEqual(0);
	expect(window.x + window.width).toBeLessThanOrEqual(390);
	expect(window.y + window.height).toBeLessThanOrEqual(844);
});

test("Style lab explains controls, previews an absent tag, and resets individual values", async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	const controls = panel.getByRole("searchbox", { name: "Search controls" });
	await controls.fill("Tag style");
	const tagStyle = panel.getByRole("radiogroup", { name: "Tag style", exact: true });
	await tagStyle.getByRole("radio", { name: "Preset default" }).focus();
	await expect(tagStyle).toHaveAccessibleDescription("Changes tags and tag filters in documents and applications.");
	const gallery = page.getByRole("region", { name: "Component gallery" });
	await expect(gallery).toHaveCount(0);
	await option(panel, "tag", "preset").hover();
	const reveal = panel.getByRole("button", { name: "Not on this page, view in gallery" });
	await expect(reveal).toBeVisible();
	await expect(gallery).toHaveCount(0);
	await reveal.click();
	await expect(gallery).toBeVisible();
	const tag = gallery.locator('[data-style-part~="tag"]').first();
	await expect(tag).toHaveAttribute("data-style-lab-highlight", "");
	const original = await tag.evaluate((node) => getComputedStyle(node).backgroundColor);
	await option(panel, "tag", "solid").click();
	await expect(tag).not.toHaveCSS("background-color", original);
	await gallery.evaluate((node) => (node.scrollTop = node.scrollHeight));
	const back = gallery.getByRole("button", { name: /^Back to / });
	await expect(back).toBeInViewport();
	await back.click({ trial: true });

	await controls.clear();
	await panel.getByRole("tab", { name: "Basic" }).click();
	await option(panel, "preset", "opus-pick").click();
	await expect(option(panel, "preset", "opus-pick").getByRole("radio")).toBeChecked();
	await expect(panel.getByRole("radiogroup", { name: "Preset", exact: true })).toHaveAccessibleDescription(
		"A dark green sidebar and underlined tabs.",
	);
	await panel.getByText("What changed", { exact: false }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("button", { name: "Reset Tag style", exact: true }).click();
	await expect(dialog.getByRole("button", { name: "Reset Tag style", exact: true })).toHaveCount(0);
	await dialog.getByRole("button", { name: "Reset Preset", exact: true }).click();
	await expect(dialog.getByText("Your look matches Current.")).toBeVisible();
	await dialog.press("Escape");

	await panel.getByRole("button", { name: "Close Style lab" }).click();
	await expect(gallery).toHaveCount(0);
	await expect(page.locator("[data-style-lab-highlight]")).toHaveCount(0);
});

for (const locale of ["ar-SA", "en-US"] as const) {
	test(`gallery preserves URL, focus, scrolling and form state in ${locale}`, async ({ page }) => {
		const ar = locale === "ar-SA";
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/auth/login?locale=${locale}`);
		await page.getByRole("button", { name: labels[locale].title, exact: true }).click();
		const panel = page.getByRole("complementary", { name: labels[locale].title });
		const original = page.locator("[data-style-lab-page]");
		const workspace = page.locator("[data-style-lab-workspace]");
		const email = original.locator("#login-identifier");
		await email.fill("synthetic@example.test");
		await email.focus();
		const scroll = await workspace.evaluate((node) => {
			node.scrollTop = 24;
			return node.scrollTop;
		});
		const search = panel.getByRole("searchbox");
		await search.fill(ar ? "الإشعار" : "Toast style");
		await email.focus();
		await workspace.evaluate((node, top) => node.scrollTo({ top, behavior: "instant" }), scroll);
		await option(panel, "toastStyle", "status").hover();
		const gallery = workspace.locator("[data-style-lab-gallery]");
		const action = panel.locator("[data-style-gallery-action]");
		await expect(action).toBeVisible();
		await expect(gallery).toHaveCount(0);
		expect(await workspace.evaluate((node) => node.scrollTop)).toBe(scroll);
		await action.click();
		await expect(original).toBeHidden();
		await expect(original).toHaveAttribute("inert", "");
		await expect(gallery).toBeVisible();
		await expect(gallery.locator('[data-slot="toast"]')).toHaveAttribute("data-style-lab-highlight", "");
		await expect(page).toHaveURL(`/auth/login?locale=${locale}`);
		await gallery.locator("[data-style-gallery-back]").getByRole("button").first().click();
		await expect(gallery).toHaveCount(0);
		await expect(original).toBeVisible();
		await expect(email).toBeFocused();
		await expect(email).toHaveValue("synthetic@example.test");
		expect(await workspace.evaluate((node) => node.scrollTop)).toBe(scroll);
	});
}

test("Style lab previews the native color picker and saves one undo step on commit", async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await panel.getByRole("searchbox").fill("Custom");
	const picker = panel.locator('input[name="customAccent"]');
	const root = page.locator("html");
	const selector = "[data-style-lab-swatch-button]";
	const swatches = panel.locator(selector);
	await expect(swatches).toHaveCount(120);
	await swatches.first().hover();
	await expect(page.getByRole("tooltip")).toContainText("#");
	await swatches.nth(1).focus();
	await expect(page.getByRole("tooltip")).toHaveCount(1);

	const initial = await picker.inputValue();
	await picker.evaluate((input: HTMLInputElement) => {
		input.value = "#064e3b";
		input.dispatchEvent(new Event("input", { bubbles: true }));
	});
	await expect(root).toHaveAttribute("data-style-custom-accent", "");
	await expect(panel.getByRole("button", { name: "Undo" })).toHaveAttribute("aria-disabled", "true");
	await picker.evaluate((input: HTMLInputElement) => {
		input.value = "#123456";
		input.dispatchEvent(new Event("input", { bubbles: true }));
		input.dispatchEvent(new Event("change", { bubbles: true }));
	});
	await expect(picker).toHaveValue("#123456");
	await panel.getByRole("button", { name: "Undo" }).click();
	await expect(root).not.toHaveAttribute("data-style-custom-accent", "");
	await expect(picker).toHaveValue(initial);
	await panel.getByRole("button", { name: "Redo" }).click();
	await expect(picker).toHaveValue("#123456");
});

test("Style lab updates the range readout and combines keyboard changes into one undo step", async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await panel.getByRole("searchbox").fill("Base text size");
	const slider = panel.locator('input[name="baseSize"]');
	const root = page.locator("html");
	const initial = Number(await slider.inputValue());
	const step = Number(await slider.getAttribute("step"));
	await slider.press("ArrowRight");
	await slider.press("ArrowRight");
	await slider.press("ArrowRight");
	const larger = String(initial + 3 * step);
	await expect(slider).toHaveAttribute("aria-valuetext", "Standard text");
	await expect(root).toHaveCSS("--lab-base-size", larger + "px");
	await slider.press("Control+z");
	await expect(slider).toHaveValue(String(initial));
	await expect(root).not.toHaveAttribute("data-style-fine-base-size", "");
	await slider.press("Control+Shift+z");
	await expect(slider).toHaveValue(larger);

	const bounds = await slider.boundingBox();
	if (!bounds) throw new Error("The range control must be visible to drag it");
	const center = bounds.y + bounds.height / 2;
	await page.mouse.move(bounds.x + bounds.width / 2, center);
	await page.mouse.down();
	await page.mouse.move(bounds.x + bounds.width * 0.95, center, { steps: 3 });
	const dragged = await slider.inputValue();
	expect(dragged).not.toBe(larger);
	await expect(root).toHaveCSS("--lab-base-size", dragged + "px");
	await page.mouse.up();
	await panel.getByRole("button", { name: "Undo" }).click();
	await expect(slider).toHaveValue(larger);
});

test("Style lab shape changes preview controls and preserves the option geometry", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.addInitScript(() => localStorage.setItem("sirawise:style-lab", '{"preset":"warm-paper","radius":18}'));
	await page.goto("/auth/login?locale=en-US");
	const launcher = page.getByRole("button", { name: "Style lab", exact: true });
	await expect(page.locator("header").getByRole("button", { name: "Style lab", exact: true })).toBeVisible();
	await launcher.click();
	await expect(launcher).toHaveAttribute("aria-pressed", "true");
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await panel.getByRole("searchbox").fill("Shape");
	const cardOnPage = page.locator("[data-auth-card]");
	const field = panel.getByRole("searchbox");
	const sharp = option(panel, "corners", "sharp");
	await sharp.hover();
	await expect(cardOnPage).toHaveCSS("border-top-left-radius", "0px");
	await expect(sharp.getByRole("radio")).not.toBeChecked();
	await panel.getByRole("heading", { name: "Style lab" }).hover();
	await expect(cardOnPage).toHaveCSS("border-top-left-radius", "18px");
	const cardRadius = await sharp.evaluate((node) => getComputedStyle(node).borderTopLeftRadius);
	const fieldRadius = await field.evaluate((node) => getComputedStyle(node).borderTopLeftRadius);
	const preview = page.getByRole("region", { name: "Component gallery" });
	for (const [key, radius] of [
		["sharp", "0px"],
		["medium", "10px"],
		["round", "20px"],
	]) {
		const card = option(panel, "corners", key);
		await card.click();
		await expect(card.getByRole("radio")).toBeChecked();
		await expect(card).toHaveCSS("border-top-left-radius", cardRadius);
		await expect(card.locator("[data-style-specimen-edge]")).toHaveCSS("border-top-left-radius", radius);
		await expect(cardOnPage).toHaveCSS("border-top-left-radius", radius);
		await expect(cardOnPage).toHaveAttribute("data-style-lab-highlight", "");
		await expect(preview).toHaveCount(0);
		await expect(field).toHaveCSS("border-top-left-radius", fieldRadius);
	}
	const compare = panel.locator("[data-style-lab-header]").getByRole("button", { name: "Hold to compare with before" });
	await compare.focus();
	await page.keyboard.down("Space");
	await expect(cardOnPage).toHaveCSS("border-top-left-radius", "18px");
	await page.keyboard.up("Space");
	await expect(cardOnPage).toHaveCSS("border-top-left-radius", "20px");
	await panel.locator('[data-style-lab-choice="corners"] input[type="radio"]').evaluateAll((inputs) => {
		for (const input of inputs) (input as HTMLInputElement).click();
	});
	await launcher.click();
	await expect(launcher).toHaveAttribute("aria-pressed", "false");
	await expect(panel).toHaveCount(0);
});

test("Style lab applies logo, focus, tint, and borders with a full palette", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
	await page.addInitScript(() => {
		localStorage.setItem("sirawise:style-lab", '{"palette":"burgundy","borderStrength":38}');
	});
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	const card = page.locator("[data-auth-card]");
	const search = panel.getByRole("searchbox");
	await search.fill("Logo size");
	const mark = page.locator('header [data-slot="brand-logo"] [data-slot="brand-mark"] img').first();
	await option(panel, "logoSize", "prominent").click();
	await expect(mark).toHaveCSS("inline-size", "40px");
	await option(panel, "logoSize", "standard").click();
	await expect(mark).toHaveCSS("inline-size", "32px");
	await search.fill("Focus ring");
	const email = page.getByRole("textbox", { name: "Email address", exact: true });
	for (const [ring, width, offset] of [
		["thin", "1px", "2px"],
		["thick", "3px", "2px"],
		["offset", "2px", "6px"],
	]) {
		await option(panel, "focusRing", ring).click();
		await email.focus();
		await email.press("ArrowRight");
		await expect(email).toHaveCSS("outline-width", width);
		await expect(email).toHaveCSS("outline-offset", offset);
	}
	await search.fill("Brand color coverage");
	await option(panel, "brandCoverage", "surfaces").click();
	await search.fill("Page tint");
	for (const [tint, color] of [
		["warm", "rgb(246, 240, 230)"],
		["cool", "rgb(237, 242, 247)"],
		["green", "rgb(237, 244, 236)"],
	]) {
		const choice = option(panel, "pageTint", tint);
		await choice.click();
		await expect(choice.getByRole("radio")).toBeChecked();
		await expect(page.locator("body")).toHaveCSS("background-color", color);
		await expect(choice.locator("[data-style-specimen-workspace]")).toHaveCSS("background-color", color);
	}
	await search.fill("Border strength");
	const borders = new Set<string>();
	for (const border of ["subtle", "normal", "strong"]) {
		const choice = option(panel, "border", border);
		await choice.click();
		await expect(choice.getByRole("radio")).toBeChecked();
		await expect
			.poll(() => card.evaluate((node) => getComputedStyle(node).borderTopColor))
			.not.toBe([...borders].at(-1));
		borders.add(await card.evaluate((node) => getComputedStyle(node).borderTopColor));
	}
	expect(borders.size).toBe(3);
});

test("layout choices stay under the pointer and apply one hover preview", async ({ page }) => {
	test.setTimeout(90_000);
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	const search = panel.getByRole("searchbox");
	await page.evaluate(() => document.fonts.ready);
	for (const [name, attribute, query, values] of [
		["density", "density", "Density", ["compact", "comfortable", "roomy"]],
		["pageWidth", "fine-page-width", "Page max width", ["760", "1040", "1440"]],
		["baseSize", "fine-base-size", "Base text size", ["14", "16", "20"]],
		["textSize", "text-size", "Text size", ["large", "larger"]],
		["applicationSpacing", "application-spacing", "Application row spacing", ["compact", "standard", "roomy"]],
		["cardPadding", "card-padding", "Card padding", ["compact", "standard", "generous"]],
		["headerHeight", "header-height", "Header height", ["compact", "standard"]],
		["titleScale", "title-scale", "Title size scale", ["subtle", "balanced", "pronounced"]],
		["popupSpacing", "popup-spacing", "Dialog and popup spacing", ["compact", "roomy"]],
		["iconSize", "icon-size", "Icon size", ["small", "large"]],
	] as const) {
		await search.fill(query);
		for (const value of values) {
			const card = attribute.startsWith("fine-")
				? panel
						.locator(`[data-style-lab-specimen="${name}"]`)
						.locator("..")
						.and(panel.locator(`[data-style-lab-option="${value}"]`))
				: option(panel, name, value);
			const applied = attribute.startsWith("fine-") ? "" : value;
			await card.scrollIntoViewIfNeeded();
			const size = await bounds(card);
			const recording = card.evaluate(async (element, setting) => {
				const attribute = "data-style-" + setting;
				const positions = new Set<string>();
				let changes = 0;
				const observer = new MutationObserver((records) => {
					changes += records.length;
				});
				observer.observe(document.documentElement, { attributes: true, attributeFilter: [attribute] });
				const start = performance.now();
				while (performance.now() - start < 425) {
					await new Promise(requestAnimationFrame);
					const { x, y, width, height } = element.getBoundingClientRect();
					positions.add(JSON.stringify([x, y, width, height]));
				}
				observer.disconnect();
				return { changes, positions: [...positions], preview: document.documentElement.getAttribute(attribute) };
			}, attribute);
			await page.mouse.move(size.x + size.width / 2, size.y + size.height / 2);
			await expect(page.locator("html")).toHaveAttribute("data-style-" + attribute, applied);
			await page.mouse.move(size.x + size.width / 2 + 4, size.y + size.height / 2);
			const result = await recording;
			expect(result, name + " " + value).toMatchObject({ changes: 1, preview: applied });
			expect(result.positions, name + " " + value).toHaveLength(1);
			await panel.getByRole("heading", { name: "Style lab" }).hover();
			await expect(page.locator("html")).not.toHaveAttribute("data-style-" + attribute, applied);
		}
	}
});

const auditedChoices = [
	["iconSize", "Icon size", ["standard", "small", "large"], '[data-slot="icon"]', "inline-size"],
	["popupSurface", "Dialog and popup surface", ["raised", "soft"], '[data-slot="popover-content"]', "background-color"],
	[
		"popupSpacing",
		"Dialog and popup spacing",
		["standard", "compact", "roomy"],
		'[data-slot="popover-content"]',
		"padding-top",
	],
	["toastStyle", "Toast style", ["neutral", "status"], '[data-slot="toast"]', "background-color"],
	["tooltipStyle", "Tooltip style", ["dark", "light"], '[data-slot="tooltip-content"]', "background-color"],
	[
		"dialogDim",
		"Dim behind dialogs",
		["standard", "light", "strong"],
		'[data-slot="dialog-overlay"]',
		"background-color",
	],
	["disabledLook", "Disabled look", ["softer", "clearer"], "[disabled]", "color"],
	["badgeSize", "Badge and count size", ["standard", "large"], "[data-count-digits]", "height"],
	["badgeShape", "Badge and count shape", ["standard", "square"], "[data-count-digits]", "border-top-left-radius"],
	["progressSize", "Progress ring size", ["standard", "large"], '[data-slot="progress-ring"]', "width"],
	[
		"progressStroke",
		"Progress ring stroke",
		["standard", "bold"],
		'[data-slot="progress-ring"] circle',
		"stroke-width",
	],
	["photoSize", "Account photo size", ["standard", "large"], '[data-slot="avatar"]', "width"],
	[
		"photoFrame",
		"Account photo frame",
		["standard", "outlined"],
		'[data-slot="avatar"]',
		"border-top-width",
		"::after",
	],
	[
		"calendarColors",
		"Calendar event colors",
		["standard", "coastal", "desert"],
		"[data-calendar-kind]",
		"background-color",
	],
	["chartLabels", "Chart label size", ["standard", "large"], '[data-slot="insight-bar-label"]', "font-size"],
	["scrollbars", "Scrollbars", ["thin", "visible"], '[data-slot="scroll-area"]', "scrollbar-width"],
	["emptyStates", "Empty states", ["standard", "compact"], '[data-slot="empty-state"]', "padding-top"],
	[
		"statusColors",
		"Status colors",
		["preset", "accessible", "muted", "vivid"],
		'[data-variant="warn"]',
		"background-color",
	],
] as const;

const galleryTargets: Record<string, readonly (readonly [string, string, (string | undefined)?])[]> = {
	preset: [
		[".type-body", "font-family"],
		[".app-sidebar-appearance", "background-color"],
		[".shell-toolbar", "background-color"],
	],
	palette: [
		["[data-style-part~=primary]", "background-color"],
		[".app-sidebar-appearance", "background-color"],
	],
	appearance: [[".shell-toolbar", "background-color color"]],
	reading: [
		[".type-body.text-ink-2", "font-size color"],
		["[data-slot=skeleton]", "--d2"],
	],
	brandCoverage: [
		["[aria-current=page]", "background-color color"],
		["[data-slot=section-card]", "background-color"],
	],
	neutralTone: [
		[".shell-toolbar", "background-color"],
		[".type-body.text-ink-2", "color"],
	],
	accent: [["[data-style-part~=primary]", "background-color color"]],
	customAccent: [["[data-style-part~=primary]", "background-color color"]],
	secondaryAccent: [["[data-shape=tag][data-variant=neutral]", "background-color color"]],
	customSecondary: [["[data-shape=tag][data-variant=neutral]", "background-color color"]],
	sidebar: [[".app-sidebar-appearance", "background-color color"]],
	surfaces: [["[data-slot=section-card]", "background-color border-top-color box-shadow"]],
	corners: [["[data-slot=section-card]", "border-top-left-radius"]],
	density: [
		["[data-style-gallery-focused]", "height"],
		["tbody td", "padding-top"],
	],
	border: [["[data-slot=section-card]", "border-top-color"]],
	tag: [["[data-shape=tag]", "background-color border-top-color color"]],
	selection: [
		["[role=tablist]", "background-color"],
		["[role=tab][aria-selected=true]", "background-color box-shadow border-top-left-radius"],
	],
	primary: [["[data-style-part~=primary]", "background-color color"]],
	font: [[".type-body.text-ink-2", "font-family"]],
	headingFont: [["h1", "font-family"]],
	fontPair: [
		["h1", "font-family"],
		[".type-body.text-ink-2", "font-family"],
	],
	headingWeight: [["h1", "font-weight"]],
	textSize: [[".type-body.text-ink-2", "font-size"]],
	titleScale: [
		["h1", "font-size"],
		["[data-slot=section-card-title]", "font-size"],
	],
	typeScale: [
		["h1", "font-size"],
		[".type-body.text-ink-2", "font-size line-height"],
	],
	contrast: [[".type-body.text-ink-2", "color"]],
	iconSet: [
		["[data-icon=file-text] > :first-child", "font-family"],
		["[data-icon=file-text] > :first-child", "content", "::before"],
	],
	iconWeight: [
		["[data-icon=file-text] svg", "stroke-width"],
		["[data-icon=file-text] svg path", "stroke-width"],
	],
	iconShape: [["[data-icon-button]", "border-top-left-radius"]],
	avatarShape: [["[data-slot=avatar]", "border-top-left-radius"]],
	rows: [
		["tbody tr:nth-child(2)", "background-color border-bottom-color"],
		["tbody tr:nth-child(2) td", "border-bottom-color"],
	],
	applicationRows: [
		["tbody tr:nth-child(2)", "background-color border-bottom-color"],
		["table", "border-spacing border-collapse"],
	],
	applicationSpacing: [["tbody td", "padding-top"]],
	pageTint: [["[data-style-lab-gallery]", "background-color"]],
	header: [[".shell-toolbar", "background-color"]],
	headerHeight: [[".shell-toolbar", "height"]],
	logoSize: [["[data-slot=brand-mark] img", "width"]],
	searchField: [["[data-slot=shell-search-preview]", "background-color border-top-color"]],
	sidebarLabels: [
		["[data-slot=sidebar-label]", "display font-size"],
		["[aria-current=page]", "gap"],
	],
	sidebarHighlight: [
		["[aria-current=page]", "background-color color"],
		["[aria-current=page]", "border-inline-start-color", "::before"],
	],
	cardPadding: [["[data-slot=section-card]", "padding-top"]],
	editorBackdrop: [["[data-slot=cv-canvas]", "background-color"]],
	fieldAppearance: [["[data-style-gallery-focused]", "background-color border-top-color"]],
	focusRing: [["[data-style-gallery-focused]", "outline-width outline-offset"]],
	// The gallery is static while the lab is open. The motion choice still sets the saved duration tokens.
	motion: [["[data-slot=skeleton]", "--d1 --d2 --d3"]],
	arabicLeading: [["p[lang=ar]", "line-height"]],
	baseSize: [[".type-body.text-ink-2", "font-size"]],
	lineHeight: [[".type-body.text-ink-2", "line-height"]],
	latinTracking: [["p[lang=en]", "letter-spacing"]],
	sidebarWidth: [[".app-sidebar-appearance", "width"]],
	pageWidth: [["[data-slot=dashboard-content]", "max-width width"]],
	controlHeight: [["[data-style-gallery-focused]", "height"]],
	radius: [["[data-slot=section-card]", "border-top-left-radius"]],
	shadow: [["[data-slot=section-card]", "box-shadow"]],
	borderStrength: [["[data-slot=section-card]", "border-top-color"]],
};
for (const [setting, , , selector, property, pseudo] of auditedChoices)
	galleryTargets[setting] = [[selector, property, pseudo]];

test("each style choice has a visible computed effect on its gallery component", async ({ page }) => {
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 1920, height: 900 });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await panel.getByRole("radio", { name: "Component gallery" }).click();
	const covered = new Set<string>();
	const gallery = page.locator("[data-style-lab-gallery]");

	async function compare(name: string, options: Locator, getName: (choice: Locator) => Promise<string | null>) {
		const probes = galleryTargets[name];
		expect(probes, name + " has a gallery target").toBeDefined();
		const variations: Record<string, string> = {};
		const count = await options.count();
		expect(count, name).toBeGreaterThan(1);
		const snapshot = () =>
			gallery.evaluate(async (scope, targets) => {
				await new Promise(requestAnimationFrame);
				await new Promise(requestAnimationFrame);
				return targets.map(([selector, properties, pseudo]) => {
					const target = scope.matches(selector) ? scope : scope.querySelector(selector);
					if (!target) return null;
					const computed = getComputedStyle(target, pseudo);
					return properties.split(" ").map((property) => computed.getPropertyValue(property));
				});
			}, probes);
		for (let index = 0; index < count; index++) {
			const choice = options.nth(index);
			const value = (await getName(choice)) ?? String(index);
			if (await choice.isEnabled()) {
				// The trusted interactions in the other tests cover pointing and keyboard. Keep the gallery scroll
				// isolated here so that auto-scrolling the panel cannot trigger an unrelated hover preview.
				await choice.evaluate((node) => (node.querySelector("input") ?? (node as HTMLElement)).click());
			}
			if (name === "iconSet") {
				const icon = gallery.locator("[data-icon=file-text]").first();
				if (value === "preset" || value === "hugeicons") await expect(icon.locator("svg")).toHaveCount(1);
				else await expect(icon.locator("[class*=ph-file-text]")).toHaveCount(1);
			}
			const styles = await snapshot();
			expect
				.soft(
					styles.every((entry) => entry !== null),
					name + " targets are present",
				)
				.toBe(true);
			variations[value] = JSON.stringify(styles);
		}
		// Inherited choices can legitimately match one explicit choice. Every value must differ
		// from at least one other value for this control.
		const unchanged = Object.entries(variations)
			.filter(([, signature]) => Object.values(variations).every((other) => other === signature))
			.map(([value]) => value);
		expect.soft(unchanged, name + " choices with no visible change").toEqual([]);
		covered.add(name);
		if (await options.first().isEnabled())
			await options.first().evaluate((node) => (node.querySelector("input") ?? (node as HTMLElement)).click());
	}

	async function compareControls(scope: Locator) {
		for (const group of await scope.locator("[data-style-lab-choice]").all()) {
			const name = (await group.getAttribute("data-style-lab-choice")) ?? "";
			if (!covered.has(name))
				await compare(name, group.locator("[data-style-lab-option]"), (choice) =>
					choice.getAttribute("data-style-lab-option"),
				);
		}
		for (const group of await scope.locator("[data-style-lab-control]").all()) {
			const name = (await group.getAttribute("data-style-lab-control")) ?? "";
			const range = group.locator("[data-style-lab-range-options] button");
			const swatches = group.locator("[data-style-lab-swatch-button]");
			if ((await range.count()) > 0 && !covered.has(name)) {
				await compare(name, range, (choice) => choice.getAttribute("data-style-lab-option"));
				await group.getByRole("button", { name: "Preset default" }).evaluate((node) => (node as HTMLElement).click());
			}
			if ((await swatches.count()) > 0 && !covered.has(name)) {
				await compare(name, swatches, (choice) => choice.getAttribute("aria-label"));
				await group.getByRole("button", { name: "Preset default" }).evaluate((node) => (node as HTMLElement).click());
			}
		}
	}

	await compareControls(panel);
	await compare("palette", panel.locator("[data-style-lab-palette-default], [data-style-lab-palette]"), (choice) =>
		choice.getAttribute("data-style-lab-palette").then((value) => value ?? "preset"),
	);
	const advanced = panel.getByRole("tab", { name: "Advanced" });
	await advanced.click();
	await expect(advanced).toHaveAttribute("aria-selected", "true");
	const groups = panel.locator("[data-slot=accordion-item]");
	await expect(groups.first()).toBeAttached();
	for (const group of await groups.all()) {
		const trigger = group.locator("[data-slot=accordion-trigger]");
		if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
		await expect(trigger).toHaveAttribute("aria-expanded", "true");
		const content = group.locator("[data-slot=accordion-content]");
		await expect(content.locator("[data-style-lab-control]").first()).toBeAttached();
		await compareControls(content);
	}
	expect([...covered].sort()).toEqual(Object.keys(galleryTargets).sort());
});

test("advanced choices show distinct computed component styles in cards and in the gallery", async ({ page }) => {
	test.setTimeout(90_000);
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	const search = panel.getByRole("searchbox");
	await panel.getByRole("radio", { name: "Component gallery" }).click();
	const gallery = page.locator("[data-style-lab-gallery]");
	for (const [setting, label, values, selector, property, pseudo] of auditedChoices) {
		await search.fill(label);
		const computed = (target: Locator) =>
			target
				.first()
				.evaluate((node, params) => getComputedStyle(node, params.pseudo).getPropertyValue(params.property), {
					property,
					pseudo,
				});
		const cardStyles = new Set();
		const liveStyles = new Set();
		for (const value of values) {
			const choice = option(panel, setting, value);
			await choice.click();
			await expect(choice.getByRole("radio")).toBeChecked();
			const specimen = choice.locator(selector);
			const preview = gallery.locator(selector);
			await expect(specimen.first()).toBeAttached();
			await expect(preview.first()).toBeAttached();
			cardStyles.add(await computed(specimen));
			if (liveStyles.size)
				await expect.poll(() => computed(preview), { message: label + " " + value }).not.toBe([...liveStyles].at(-1));
			liveStyles.add(await computed(preview));
		}
		expect(cardStyles.size, label + " option cards").toBe(values.length);
		expect(liveStyles.size, label + " live preview").toBe(values.length);
		for (const [index, value] of values.entries()) {
			expect(await computed(option(panel, setting, value).locator(selector)), label + " " + value).toBe(
				[...cardStyles][index],
			);
		}
	}
	await search.fill("Badge and count size");
	await option(panel, "badgeSize", "large").click();
	await expect(gallery.locator("[data-count-digits]")).toHaveText("99+");
});

test("reading, tablet, and light and dark previews show their changes", async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/?locale=en-US");
	await page.getByRole("banner").getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	const root = page.locator("html");
	const search = panel.getByRole("searchbox");
	await search.fill("Reading presets");
	const bodySize = await page.locator("body").evaluate((node) => getComputedStyle(node).fontSize);
	await option(panel, "reading", "easier").click();
	await expect(root).toHaveAttribute("data-style-contrast", "high");
	await expect(root).toHaveAttribute("data-style-motion", "reduced");
	await expect(page.locator("body")).not.toHaveCSS("font-size", bodySize);
	await option(panel, "reading", "standard").click();
	await expect(root).not.toHaveAttribute("data-style-contrast", "high");
	await expect(page.locator("body")).toHaveCSS("font-size", bodySize);

	const width = panel.getByRole("radiogroup", { name: "Preview width" });
	const workspace = page.locator("[data-style-lab-workspace]");
	const widths = [];
	for (const name of ["Desktop width", "Tablet width", "Phone width"]) {
		const size = width.getByRole("radio", { name });
		await size.click();
		await expect(size).toBeChecked();
		widths.push((await bounds(workspace)).width);
	}
	expect(widths[0]).toBeGreaterThan(widths[1]);
	expect(widths[1]).toBeGreaterThan(widths[2]);

	await search.fill("Toast style");
	await option(panel, "toastStyle", "status").click();
	await panel.getByRole("radio", { name: "Component gallery" }).click();
	const preview = page.getByRole("region", { name: "Component gallery" });
	await preview.getByRole("button", { name: "Compare light and dark" }).click();
	const light = preview.locator('[data-lab-mode-pair] [data-style-lab-mode="light"]');
	const dark = preview.locator('[data-lab-mode-pair] [data-style-lab-mode="dark"]');
	await expect(light).toBeVisible();
	await expect(dark).toBeVisible();
	await expect(dark).not.toHaveCSS(
		"background-color",
		await light.evaluate((node) => getComputedStyle(node).backgroundColor),
	);

	await panel.getByRole("radio", { name: "This page" }).click();
	await search.fill("Title size scale");
	const hero = page.locator("[data-landing-hero] h1");
	const sizes = [];
	for (const value of ["subtle", "balanced", "pronounced"]) {
		await option(panel, "titleScale", value).click();
		await expect(root).toHaveAttribute("data-style-title-scale", value);
		sizes.push(await hero.evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize)));
	}
	expect(sizes[0]).toBeLessThan(sizes[1]);
	expect(sizes[1]).toBeLessThan(sizes[2]);
});

test("Arabic Style lab labels and copied look use Arabic", async ({ page }) => {
	await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
	await page.goto("/auth/login?locale=ar-SA");
	await page.getByRole("button", { name: "مختبر المظهر", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "مختبر المظهر" });
	await expect(panel.getByRole("radio", { name: "English" })).toBeVisible();
	const latinOnly = () =>
		panel
			.locator(
				'[data-style-lab-option-label], [role="tab"], [data-style-lab-choice] label, select option, [aria-label]',
			)
			.evaluateAll((nodes) =>
				nodes
					.filter((node) => !node.matches('[role="radio"]:has([lang="en"])'))
					.map((node) => (node.getAttribute("aria-label") || node.textContent || "").trim())
					.filter((label) => /[a-z]/i.test(label) && !/\p{Script=Arabic}/u.test(label)),
			);
	expect(await latinOnly()).toEqual([]);
	await panel.getByRole("tab", { name: "متقدم" }).click();
	expect(await latinOnly()).toEqual([]);
	await panel.getByRole("tab", { name: "الأساسيات" }).click();
	await option(panel, "preset", "warm-paper").click();
	await panel.getByRole("button", { name: "نسخ مظهري" }).click();
	await expect(page.getByRole("dialog").getByRole("textbox")).toHaveValue(/ورق دافئ/);
});

test("density reaches shared controls while preserving touch height", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	await panel.getByRole("searchbox").fill("Density");
	const probes = [
		["dialog-content", "padding-top"],
		["sheet-body", "padding-top"],
		["dropdown-menu-content", "padding-top"],
		["popover-content", "padding-top"],
		["command-item", "gap"],
		["settings-row", "padding-top"],
		["app-bottom-nav", "gap"],
		["document-skeleton", "padding-top"],
	];
	await page.evaluate((slots) => {
		const preview = document.createElement("div");
		preview.dataset.densityProbes = "";
		preview.hidden = true;
		for (const [slot] of slots) {
			const node = document.createElement("div");
			if (slot === "sheet-body") {
				node.dataset.slot = "editor-panel-body";
				node.dataset.styleSheetBody = "";
			} else node.dataset.slot = slot;
			if (slot === "app-bottom-nav") node.append(document.createElement("a"));
			preview.append(node);
		}
		document.body.append(preview);
	}, probes);
	const values = [];
	for (const density of ["compact", "comfortable", "roomy"]) {
		await option(panel, "density", density).click();
		await expect(page.locator("html")).toHaveAttribute("data-style-density", density);
		values.push(
			await page.locator("[data-density-probes]").evaluate(
				(root, slots) =>
					slots.map(([slot, property]) => {
						const element = root.querySelector(
							slot === "sheet-body" ? "[data-style-sheet-body]" : `[data-slot="${slot}"]`,
						);
						if (!element) throw new Error("Missing " + slot);
						const target = slot === "app-bottom-nav" ? element.firstElementChild : element;
						if (!target) throw new Error("Missing mobile tab");
						const style = getComputedStyle(target);
						if (slot === "app-bottom-nav" && Number.parseFloat(style.minBlockSize) < 44)
							throw new Error("Mobile tabs below 44px");
						return Number.parseFloat(style.getPropertyValue(property));
					}),
				probes,
			),
		);
	}
	for (const [index, [slot]] of probes.entries()) {
		expect(values[0][index], slot).toBeLessThan(values[1][index]);
		expect(values[1][index], slot).toBeLessThan(values[2][index]);
	}
});

test("page width and heading weight reach shared layouts and labels", async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	const search = panel.getByRole("searchbox");
	await page.evaluate(() => {
		const probes = document.createElement("div");
		probes.hidden = true;
		probes.dataset.styleReach = "";
		probes.innerHTML =
			'<div class="form-content"></div><div class="settings-content"></div>' +
			'<label data-slot="label"></label><button data-slot="button"></button>' +
			'<table data-slot="data-table"><thead><tr><th>Title</th></tr></thead></table>';
		document.body.append(probes);
	});
	const probes = page.locator("[data-style-reach]");
	await search.fill("Page max width");
	for (const width of [1040, 1440]) {
		await panel.locator(`[data-style-lab-option="${width}"]:has([data-style-lab-specimen="pageWidth"])`).click();
		for (const [selector, share] of [
			[".form-content", 8 / 13],
			[".settings-content", 9 / 13],
		] as const) {
			await expect
				.poll(() => probes.locator(selector).evaluate((node) => Number.parseFloat(getComputedStyle(node).maxWidth)))
				.toBeCloseTo(width * share, 1);
		}
	}
	await search.fill("Heading weight");
	for (const [value, weight] of [
		["medium", "500"],
		["semibold", "600"],
		["bold", "700"],
	]) {
		await option(panel, "headingWeight", value).click();
		for (const selector of ["label", "button", "th"]) {
			await expect(probes.locator(selector)).toHaveCSS("font-weight", weight);
		}
	}
});

test("motion, theme, and border choices reach shared controls", async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "light" });
	await page.goto("/auth/login?locale=en-US");
	await page.getByRole("button", { name: "Style lab", exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Style lab" });
	const card = page.locator("[data-auth-card]");
	const search = panel.getByRole("searchbox");
	const root = page.locator("html");

	await search.fill("Motion");
	const fullMotion = option(panel, "motion", "full");
	await fullMotion.click();
	await fullMotion.hover();
	const running = () =>
		fullMotion.locator("[data-style-specimen-motion]").evaluate((node) => node.getAnimations({ subtree: true }).length);
	await expect.poll(running).toBeGreaterThan(0);
	for (const value of ["reduced", "none"]) {
		await option(panel, "motion", value).click();
		await expect(root).toHaveAttribute("data-style-motion", value);
	}
	await expect
		.poll(() =>
			option(panel, "motion", "none")
				.locator("[data-style-specimen-motion] > i")
				.evaluate((node) => node.getAnimations().length),
		)
		.toBe(0);

	await search.fill("Appearance");
	await option(panel, "appearance", "dark").click();
	await expect(root).toHaveClass(/\bdark\b/);
	const ink = await root.evaluate((node) => {
		const sample = document.createElement("span");
		sample.style.color = "var(--ink)";
		node.append(sample);
		const color = getComputedStyle(sample).color;
		sample.remove();
		return color;
	});
	await expect(card).toHaveCSS("color", ink);
	await search.fill("Focus ring");
	await option(panel, "focusRing", "thin").click();
	const email = page.getByRole("textbox", { name: "Email address", exact: true });
	await email.focus();
	await email.press("ArrowRight");
	await expect(email).toHaveCSS("outline-width", "1px");

	await page.getByRole("link", { name: "Create an account", exact: true }).click();
	const consent = page.getByRole("main").getByRole("checkbox");
	await search.fill("Border strength");
	await option(panel, "border", "subtle").click();
	await expect(consent).toHaveCSS("border-top-width", "1px");
	await option(panel, "border", "strong").click();
	await expect(consent).toHaveCSS("border-top-width", "2px");
});
