type RGB = [number, number, number];
const white: RGB = [255, 255, 255];
const black: RGB = [0, 0, 0];

export function isCustomAccent(value: unknown): value is string {
	return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function mix(from: RGB, to: RGB, ratio: number): RGB {
	const blend = (start: number, end: number) => Math.round(start + (end - start) * ratio);
	return [blend(from[0], to[0]), blend(from[1], to[1]), blend(from[2], to[2])];
}

const linearChannels = Float64Array.from({ length: 256 }, (_, byte) => {
	const channel = byte / 255;
	return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
});

function luminance([red, green, blue]: RGB) {
	const redLight = linearChannels[red] ?? Number.NaN;
	const greenLight = linearChannels[green] ?? Number.NaN;
	const blueLight = linearChannels[blue] ?? Number.NaN;
	return redLight * 0.2126 + greenLight * 0.7152 + blueLight * 0.0722;
}

function contrast(first: RGB, second: RGB) {
	const a = luminance(first);
	const b = luminance(second);
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function hex(rgb: RGB) {
	return "#" + rgb.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function rgb(source: string) {
	return [1, 3, 5].map((index) => Number.parseInt(source.slice(index, index + 2), 16)) as RGB;
}

export function colorReadability(color: string, surface: string) {
	return contrast(rgb(color), rgb(surface));
}

const accentCache = new Map<string, ReturnType<typeof computeAccentPalette>>();
const accentCacheLimit = 256;

export function accentPalette(source: string, dark: boolean, exact = false) {
	const key = `${dark}/${exact}/${source.toLowerCase()}`;
	const cached = accentCache.get(key);
	if (cached) return cached;
	const palette = computeAccentPalette(source, dark, exact);
	if (accentCache.size >= accentCacheLimit) {
		const oldest = accentCache.keys().next();
		if (!oldest.done) accentCache.delete(oldest.value);
	}
	accentCache.set(key, palette);
	return palette;
}

function computeAccentPalette(source: string, dark: boolean, exact: boolean) {
	const seed = rgb(source);
	const toward = dark ? white : black;
	const foreground = dark ? black : white;
	// Bound the light and dark interface surfaces where the accent acts as text or an outline.
	const surface: RGB = dark ? [58, 58, 58] : [226, 226, 226];
	const passes = (color: RGB) =>
		contrast(color, foreground) >= 4.5 && contrast(color, mix(surface, color, 0.17)) >= 4.5;
	let accent = seed;
	for (let step = 1; !exact && step <= 100 && !passes(accent); step++) {
		accent = mix(seed, toward, step / 100);
	}
	return {
		accent: hex(accent),
		hover: hex(mix(accent, toward, 0.12)),
		text: hex(mix(accent, toward, 0.2)),
		foreground: hex(foreground),
		adjusted: !passes(seed),
		readability: Math.min(contrast(seed, foreground), contrast(seed, mix(surface, seed, 0.17))),
	};
}
