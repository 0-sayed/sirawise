import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

describe("Style lab build setting", () => {
	it.each([false, true])("enables Style lab by default with DEV=%s", async (development) => {
		vi.stubEnv("DEV", development);
		vi.stubEnv("PROD", !development);
		vi.stubEnv("VITE_ENABLE_STYLE_LAB", undefined);
		const { styleLab } = await import("./load");
		expect(styleLab).toBeTypeOf("function");
	});

	it.each([false, true])("disables Style lab when set to false with DEV=%s", async (development) => {
		vi.stubEnv("DEV", development);
		vi.stubEnv("PROD", !development);
		vi.stubEnv("VITE_ENABLE_STYLE_LAB", "false");
		const { styleLab } = await import("./load");
		expect(styleLab).toBeUndefined();
	});
});
