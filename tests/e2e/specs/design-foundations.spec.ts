import { test, expect } from "@playwright/test";

for (const locale of ["ar-SA", "en-US"] as const) {
	for (const dark of [false, true]) {
		test(`${locale} ${dark ? "dark" : "light"} foundations`, async ({ page }) => {
			await page.goto(`/?locale=${locale}`);
			await expect(page.locator("html")).toHaveAttribute("lang", locale);
			const tokens = await page.evaluate(async (dark) => {
				document.documentElement.classList.toggle("dark", dark);
				await document.fonts.ready;
				const styles = getComputedStyle(document.documentElement);
				return Object.fromEntries(
					[
						"bg",
						"surface",
						"stage",
						"chrome",
						"line",
						"line-1",
						"line-2",
						"ink",
						"ink-2",
						"ink-3",
						"accent",
						"accent-hover",
						"on-accent",
						"accent-soft",
						"secondary-hover",
						"accent-text",
						"danger",
						"danger-text",
						"paper",
						"paper-ink",
					].map((name) => {
						const value = styles.getPropertyValue(`--${name}`).trim().toUpperCase();
						return [
							name,
							value.length === 4
								? `#${value
										.slice(1)
										.split("")
										.map((digit) => digit + digit)
										.join("")}`
								: value,
						];
					}),
				);
			}, dark);
			expect(tokens).toEqual(
				dark
					? {
							bg: "#100F0C",
							surface: "#1A1915",
							stage: "#21241E",
							chrome: "#191B16",
							line: "#33322C",
							"line-1": "#393B32",
							ink: "#EFEEEB",
							"ink-2": "#BCBAB5",
							"ink-3": "#A9ACA0",
							accent: "#6FC082",
							"accent-hover": "#83D494",
							"on-accent": "#07150A",
							"accent-soft": "#1A3520",
							"secondary-hover": "#25442B",
							"accent-text": "#8FD89E",
							danger: "#D9544B",
							"danger-text": "#FDA297",
							"line-2": "#848279",
							paper: "#FFFFFF",
							"paper-ink": "#20231F",
						}
					: {
							bg: "#F1F0EB",
							surface: "#FFFFFF",
							stage: "#E9ECE4",
							chrome: "#FAF9F5",
							line: "#D9DBD2",
							"line-1": "#E6E4DE",
							ink: "#20231D",
							"ink-2": "#62665B",
							"ink-3": "#6A6C63",
							accent: "#2E6B46",
							"accent-hover": "#2C6140",
							"on-accent": "#F7FEF8",
							"accent-soft": "#E4F0E4",
							"secondary-hover": "#DCEDE0",
							"accent-text": "#1D5A2E",
							danger: "#BA3630",
							"danger-text": "#A62D32",
							"line-2": "#8A8982",
							paper: "#FFFFFF",
							"paper-ink": "#20231F",
						},
			);
			const family = locale === "ar-SA" ? "IBM Plex Sans Arabic" : "IBM Plex Sans";
			for (const weight of [400, 500, 600, 700]) {
				expect(
					await page.evaluate(
						async ({ family, weight }) =>
							(
								await document.fonts.load(
									`${weight} 16px "${family}"`,
									family === "IBM Plex Sans Arabic" ? "سيرة" : "Resume",
								)
							).length,
						{ family, weight },
					),
				).toBeGreaterThan(0);
			}
			expect(
				await page
					.locator("body")
					.evaluate((element) => getComputedStyle(element).fontFamily.split(",")[0]?.replaceAll('"', "")),
			).toBe(family);
			const contrast = await page.evaluate(() => {
				const style = getComputedStyle(document.documentElement);
				const luminance = (name: string) => {
					const raw = style.getPropertyValue(`--${name}`).trim().slice(1);
					const hex =
						raw.length === 3
							? raw
									.split("")
									.map((digit) => digit + digit)
									.join("")
							: raw;
					const channel = (offset: number) => {
						const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
						return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
					};
					return channel(0) * 0.2126 + channel(2) * 0.7152 + channel(4) * 0.0722;
				};
				return [
					["ink", "surface", 4.5],
					["ink-2", "surface", 4.5],
					["ink-3", "surface", 4.5],
					["on-accent", "accent", 4.5],
					["on-accent", "accent-hover", 4.5],
					["accent-text", "accent-soft", 4.5],
					["accent-text", "secondary-hover", 4.5],
					["danger-text", "surface", 4.5],
					["accent", "chrome", 3],
					["accent", "stage", 3],
					["on-danger", "danger", 4.5],
					["line-2", "raised", 3],
					["line-2", "bg", 3],
				].map(([first, second, minimum]) => {
					const values = [luminance(String(first)), luminance(String(second))];
					return {
						pair: `${first}/${second}`,
						ratio: (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05),
						minimum: Number(minimum),
					};
				});
			});
			for (const pair of contrast) expect(pair.ratio, pair.pair).toBeGreaterThanOrEqual(pair.minimum);
		});
	}
}

test("a failed Arabic font stays operable and cannot qualify as a loaded required face", async ({ page }) => {
	await page.route(/ibm-plex-sans-arabic-arabic-400-normal[^/]*\.woff2?$/u, (route) => route.abort());
	await page.goto("/auth/login?locale=ar-SA");
	await expect(page.locator("html")).toHaveAttribute("lang", "ar-SA");
	const input = page.getByRole("textbox").first();
	await input.fill("synthetic@example.test");
	await expect(input).toHaveValue("synthetic@example.test");
	const requiredFace = await page.evaluate(async () => {
		try {
			return (await document.fonts.load('400 16px "IBM Plex Sans Arabic"', "سيرة")).length > 0;
		} catch {
			return false;
		}
	});
	expect(requiredFace).toBe(false);
});
