import { afterEach, expect, it, vi } from "vite-plus/test";
import { loadUiFonts } from "./ui-fonts";

afterEach(() => vi.unstubAllGlobals());

it("waits for all real Arabic weights before completing", async () => {
	let release = () => {};
	const pending = new Promise<void>((resolve) => {
		release = resolve;
	});
	const requests: string[] = [];
	vi.stubGlobal("document", {
		fonts: {
			load: (face: string) => {
				requests.push(face);
				return pending;
			},
		},
	});
	let complete = false;
	const loading = loadUiFonts("ar-SA").then(() => {
		complete = true;
	});
	await Promise.resolve();
	expect(complete).toBe(false);
	expect(requests).toEqual([
		'400 16px "IBM Plex Sans Arabic"',
		'500 16px "IBM Plex Sans Arabic"',
		'600 16px "IBM Plex Sans Arabic"',
		'700 16px "IBM Plex Sans Arabic"',
		'400 16px "IBM Plex Sans"',
		'500 16px "IBM Plex Sans"',
		'600 16px "IBM Plex Sans"',
		'700 16px "IBM Plex Sans"',
	]);
	release();
	await loading;
	expect(complete).toBe(true);
});

it("a failed font download preserves account access with the browser fallback", async () => {
	vi.stubGlobal("document", { fonts: { load: () => Promise.reject(new Error("Offline")) } });
	const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
	await expect(loadUiFonts("ar-SA")).resolves.toBeUndefined();
	expect(warning).toHaveBeenCalledWith("UI fonts could not load; using the browser fallback.");
	warning.mockRestore();
});

it("bundles the Arabic and English faces at all four UI weights", async () => {
	const { readFile } = await import("node:fs/promises");
	const css = await readFile("src/index.css", "utf8");
	for (const weight of [400, 500, 600, 700]) {
		expect(css).toContain(`"@fontsource/ibm-plex-sans-arabic/${weight}.css"`);
		expect(css).toContain(`"@fontsource/ibm-plex-sans/${weight}.css"`);
	}
});
