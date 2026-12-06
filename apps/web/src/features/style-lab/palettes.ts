import type { StylePreferences } from "./choices";

export const accentSwatches = {
	brand: ["#2e6b46", "#82cd9c"],
	forest: ["#28583e", "#91c9a4"],
	teal: ["#255e59", "#83cec5"],
	navy: ["#304f70", "#a2c4ea"],
	indigo: ["#514b7b", "#bfb6f1"],
	charcoal: ["#414a48", "#b9cac4"],
} as const;

// Tailwind CSS v3.4.17, shades 100, 300, 500, 600, 700, and 900.
const extraPaletteHues = {
	rose: ["#ffe4e6", "#fda4af", "#f43f5e", "#e11d48", "#be123c", "#881337"],
	pink: ["#fce7f3", "#f9a8d4", "#ec4899", "#db2777", "#be185d", "#831843"],
	green: ["#dcfce7", "#86efac", "#22c55e", "#16a34a", "#15803d", "#14532d"],
} as const;

export const hueSwatches = {
	red: ["#fee2e2", "#fca5a5", "#ef4444", "#dc2626", "#b91c1c", "#7f1d1d"],
	orange: ["#ffedd5", "#fdba74", "#f97316", "#ea580c", "#c2410c", "#7c2d12"],
	amber: ["#fef3c7", "#fcd34d", "#f59e0b", "#d97706", "#b45309", "#78350f"],
	lime: ["#ecfccb", "#bef264", "#84cc16", "#65a30d", "#4d7c0f", "#365314"],
	emerald: ["#d1fae5", "#6ee7b7", "#10b981", "#059669", "#047857", "#064e3b"],
	teal: ["#ccfbf1", "#5eead4", "#14b8a6", "#0d9488", "#0f766e", "#134e4a"],
	sky: ["#e0f2fe", "#7dd3fc", "#0ea5e9", "#0284c7", "#0369a1", "#0c4a6e"],
	blue: ["#dbeafe", "#93c5fd", "#3b82f6", "#2563eb", "#1d4ed8", "#1e3a8a"],
	indigo: ["#e0e7ff", "#a5b4fc", "#6366f1", "#4f46e5", "#4338ca", "#312e81"],
	purple: ["#f3e8ff", "#d8b4fe", "#a855f7", "#9333ea", "#7e22ce", "#581c87"],
} as const;

const paletteHues = { ...hueSwatches, ...extraPaletteHues };

type Tone = [light: string, dark: string];
type Hue = keyof typeof paletteHues;
function tone(hue: Hue, deep = false): Tone {
	return [paletteHues[hue][deep ? 5 : 4], paletteHues[hue][1]];
}

export const secondaryColors = { sand: tone("amber"), teal: tone("teal"), indigo: tone("indigo") };
const neutralRamps = {
	warm: [
		"#fff7ed",
		"#f7eee4",
		"#e9ddce",
		"#cbbba8",
		"#ad9075",
		"#84705e",
		"#695443",
		"#514033",
		"#30241c",
		"#251c16",
		"#170f0a",
	],
	neutral: [
		"#fdfdfd",
		"#f4f4f4",
		"#e5e5e5",
		"#c3c3c3",
		"#999999",
		"#747474",
		"#595959",
		"#414141",
		"#252525",
		"#1a1a1a",
		"#111111",
	],
	cool: [
		"#eef5ff",
		"#e9f1fa",
		"#dbe7f5",
		"#b4c4d7",
		"#8ca4c0",
		"#607691",
		"#475d78",
		"#354c67",
		"#1c2a3c",
		"#131e2c",
		"#0a121f",
	],
} as const;
type Neutral = keyof typeof neutralRamps;
type Palette = { accent: readonly [string, string]; secondary: Tone; neutral: Neutral; status: readonly Tone[] };

function palette(
	accent: Palette["accent"],
	secondary: Tone,
	neutral: Neutral,
	statuses: [Hue, Hue, Hue, Hue],
): Palette {
	return { accent, secondary, neutral, status: statuses.map((hue) => tone(hue, true)) };
}

export const palettes = {
	"saudi-green": palette(accentSwatches.brand, secondaryColors.sand, "neutral", ["emerald", "amber", "red", "blue"]),
	"desert-sand": palette(tone("amber", true), secondaryColors.teal, "warm", ["teal", "orange", "red", "sky"]),
	"royal-navy": palette(tone("blue", true), secondaryColors.indigo, "cool", ["emerald", "amber", "red", "indigo"]),
	"teal-gulf": palette(tone("teal", true), secondaryColors.sand, "cool", ["teal", "amber", "red", "sky"]),
	"charcoal-gold": palette(["#3f3f46", "#d4d4d8"], secondaryColors.sand, "neutral", [
		"emerald",
		"orange",
		"red",
		"blue",
	]),
	olive: palette(tone("lime", true), secondaryColors.sand, "warm", ["lime", "amber", "red", "sky"]),
	burgundy: palette(tone("rose", true), tone("pink"), "neutral", ["emerald", "amber", "red", "purple"]),
	"najdi-terracotta": palette(tone("orange", true), tone("teal"), "warm", ["green", "amber", "rose", "teal"]),
	"red-sea-coral": palette(tone("rose"), tone("sky"), "cool", ["emerald", "amber", "red", "sky"]),
	"alula-sandstone": palette(tone("amber"), tone("purple"), "warm", ["lime", "orange", "red", "purple"]),
	oasis: palette(tone("green", true), tone("amber", true), "warm", ["emerald", "orange", "red", "teal"]),
	"midnight-blue": palette(tone("indigo", true), tone("sky"), "cool", ["teal", "amber", "rose", "blue"]),
} satisfies Record<Exclude<StylePreferences["palette"], "preset">, Palette>;

export function neutralColors(toneName: Neutral, dark: boolean) {
	const [shade50, shade100, shade200, shade300, shade400, shade500, shade600, shade700, shade800, shade900, shade950] =
		neutralRamps[toneName];
	return dark
		? ([
				shade900,
				shade800,
				shade700,
				shade900,
				shade950,
				shade700,
				shade600,
				shade400,
				shade50,
				shade200,
				shade300,
			] as const)
		: ([
				shade100,
				shade50,
				shade50,
				shade200,
				shade200,
				shade200,
				shade300,
				shade500,
				shade900,
				shade700,
				shade600,
			] as const);
}
