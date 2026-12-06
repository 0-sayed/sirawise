import { expect, it } from "vite-plus/test";
import { accentPalette, colorReadability } from "./accent";
import { neutralColors, palettes } from "./palettes";

function tint(text: string, background: string) {
	const channels = [1, 3, 5].map((offset) => {
		const ink = Number.parseInt(text.slice(offset, offset + 2), 16);
		const paper = Number.parseInt(background.slice(offset, offset + 2), 16);
		return Math.round(ink * 0.12 + paper * 0.88)
			.toString(16)
			.padStart(2, "0");
	});
	return "#" + channels.join("");
}

it.each(Object.entries(palettes))("%s keeps its displayed colors readable in light and dark", (_, palette) => {
	for (const dark of [false, true]) {
		const index = dark ? 1 : 0;
		const [page, surface, raised, chrome, , , , border, text, muted, quiet] = neutralColors(palette.neutral, dark);
		for (const background of [page, surface, raised, chrome]) {
			for (const foreground of [text, muted, quiet])
				expect(colorReadability(foreground, background)).toBeGreaterThanOrEqual(4.5);
			expect(colorReadability(border, background)).toBeGreaterThanOrEqual(3);
		}
		for (const seed of [palette.accent[index], palette.secondary[index]]) {
			const primary = accentPalette(seed, dark);
			expect(colorReadability(primary.foreground, primary.accent)).toBeGreaterThanOrEqual(4.5);
			expect(colorReadability(primary.foreground, primary.hover)).toBeGreaterThanOrEqual(4.5);
			expect(colorReadability(primary.text, tint(primary.accent, surface))).toBeGreaterThanOrEqual(4.5);
		}
		for (const status of palette.status) {
			expect(colorReadability(status[index], tint(status[index], surface))).toBeGreaterThanOrEqual(4.5);
		}
	}
});
