// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from "vite-plus/test";
import { defaults } from "./choices";
import { readSavedLooks, storeSavedLooks } from "./saved-looks";
import { browserStorage, storageKey } from "@/libs/browser-storage";

const key = storageKey("styleLabLooks");
afterEach(() => browserStorage.local.removeItem(key));

describe("saved Style lab looks", () => {
	it("persists named preferences independently from the active preview", () => {
		const looks = [{ name: "Forest", preferences: { ...defaults, accent: "forest" as const, controlHeight: 40 } }];
		expect(storeSavedLooks(looks)).toBe(true);
		expect(readSavedLooks()).toEqual(looks);
		expect(browserStorage.local.getItem(storageKey("styleLab"))).toBeNull();
	});

	it("loads at most five valid entries and rejects duplicate names or invalid values", () => {
		browserStorage.local.setItem(
			key,
			JSON.stringify([
				{ name: "Paper", preferences: { preset: "warm-paper" } },
				{ name: "Paper", preferences: { accent: "forest" } },
				{ name: "Bad", preferences: { controlHeight: 39 } },
				{ name: "Night", preferences: { appearance: "dark" } },
				{ name: "Print", preferences: { preset: "clean-white" } },
				{ name: "Extra", preferences: { preset: "clean-white" } },
			]),
		);
		expect(readSavedLooks()).toEqual([
			{ name: "Paper", preferences: { ...defaults, preset: "warm-paper" } },
			{ name: "Night", preferences: { ...defaults, appearance: "dark" } },
			{ name: "Print", preferences: { ...defaults, preset: "clean-white" } },
		]);
	});
});
