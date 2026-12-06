// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from "vite-plus/test";
import { defaults } from "./choices";
import {
	parseStylePreferences,
	readStylePreferences,
	restoreStylePreferences,
	saveStylePreferences,
} from "./preferences";
import { stylePreviewEvent } from "./storage";

afterEach(() => saveStylePreferences(defaults));

describe("Style lab settings", () => {
	it("keeps root changes and preview events scoped to the preferences that changed", () => {
		const root = document.documentElement;
		const preferences = { ...defaults, appearance: "dark", density: "compact" } as const;
		saveStylePreferences(preferences);
		const observer = new MutationObserver(() => {});
		observer.observe(root, { attributes: true });
		let events = 0;
		const onPreview = () => events++;
		window.addEventListener(stylePreviewEvent, onPreview);
		try {
			saveStylePreferences({ ...preferences, density: "roomy" });
			expect(observer.takeRecords().map((record) => record.attributeName)).toEqual(["data-style-density"]);
			expect(events).toBe(0);
			saveStylePreferences({ ...preferences, appearance: "light", motion: "reduced" });
			expect(events).toBe(1);
		} finally {
			observer.disconnect();
			window.removeEventListener(stylePreviewEvent, onPreview);
		}
	});

	it("round-trips all choices and fills missing choices from older settings", () => {
		const settings = {
			...defaults,
			preset: "sol-pick",
			font: "readex",
			headingFont: "alexandria",
			density: "roomy",
		} as const;
		expect(parseStylePreferences(JSON.stringify(settings))).toEqual(settings);
		expect(parseStylePreferences('{"preset":"warm-paper","font":"plex","textSize":"large"}')).toEqual({
			...defaults,
			preset: "warm-paper",
			font: "plex",
			textSize: "large",
		});
	});

	it.each(["almarai", "tajawal", "cairo", "noto-kufi-arabic"])("restores %s from both font controls", (font) => {
		const settings = parseStylePreferences(JSON.stringify({ font, headingFont: font }));
		expect(settings).toEqual({ ...defaults, font, headingFont: font });
		if (!settings) throw new Error("Expected valid font preferences");
		saveStylePreferences(settings);
		delete document.documentElement.dataset.styleFont;
		delete document.documentElement.dataset.styleHeadingFont;
		restoreStylePreferences();
		expect(document.documentElement.dataset.styleFont).toBe(font);
		expect(document.documentElement.dataset.styleHeadingFont).toBe(font);
	});

	it.each([
		"",
		"null",
		"[]",
		"{}",
		'{"density":"huge"}',
		'{"accent":"red","font":"plex"}',
		'{"controlHeight":39}',
		'{"lineHeight":1.57}',
		'{"customAccent":"var(--ink)"}',
		'{"__proto__":{"preset":"opus-pick"}}',
	])("rejects the entire invalid transfer %s", (raw) => expect(parseStylePreferences(raw)).toBeNull());

	it("restores and clears a fine override and its custom accent roles", () => {
		const yellow = "#ffff00";
		const settings = parseStylePreferences(JSON.stringify({ controlHeight: 40, customAccent: yellow }));
		expect(settings).toEqual({ ...defaults, controlHeight: 40, customAccent: yellow });
		if (!settings) throw new Error("Expected valid preferences");
		saveStylePreferences(settings);
		const root = document.documentElement;
		expect(root.style.getPropertyValue("--lab-control-height")).toBe("40px");
		expect(root.style.getPropertyValue("--lab-custom-light-accent")).not.toBe(yellow);
		expect(root.style.getPropertyValue("--lab-custom-dark-accent")).toBe(yellow);
		saveStylePreferences(defaults);
		expect(root.hasAttribute("data-style-fine-control-height")).toBe(false);
		expect(root.style.getPropertyValue("--lab-control-height")).toBe("");
		expect(root.style.getPropertyValue("--lab-custom-light-accent")).toBe("");
	});

	it("replaces root overrides, restores saved choices and clears storage with Reset all", () => {
		const root = document.documentElement;
		const settings = { ...defaults, preset: "opus-pick", accent: "forest", headingFont: "plex" } as const;
		saveStylePreferences(settings);
		expect(root.dataset.styleAccent).toBe("forest");
		expect(root.dataset.styleHeadingFont).toBe("plex");
		expect(readStylePreferences()).toEqual(settings);
		delete root.dataset.styleAccent;
		restoreStylePreferences();
		expect(root.dataset.styleAccent).toBe("forest");

		saveStylePreferences({ ...settings, preset: "neon-pick", accent: "preset" });
		expect(root.dataset.stylePreset).toBe("neon-pick");
		expect(root.dataset.styleAccent).toBeUndefined();
		expect(root.dataset.styleHeadingFont).toBe("plex");

		saveStylePreferences(defaults);
		expect(root.dataset.stylePreset).toBeUndefined();
		expect(root.dataset.styleHeadingFont).toBeUndefined();
		expect(readStylePreferences()).toBeNull();
	});
});
