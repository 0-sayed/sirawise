import type { StylePreferences } from "./choices";

type Font = StylePreferences["headingFont"];
type HeadingWeight = StylePreferences["headingWeight"];

export const fontPairs = [
	["preset", "preset"],
	["plex", "plex"],
	["alexandria", "alexandria"],
	["readex", "readex"],
	["readex", "alexandria"],
	["almarai", "almarai"],
	["tajawal", "tajawal"],
	["cairo", "cairo"],
	["noto-kufi-arabic", "noto-kufi-arabic"],
] as const satisfies readonly (readonly [Font, Font])[];

function headingFontOf(look: StylePreferences): Exclude<Font, "preset"> {
	if (look.headingFont !== "preset") return look.headingFont;
	if (look.preset === "warm-paper" || look.preset === "neon-pick") return "alexandria";
	if (look.preset === "opus-pick") return "readex";
	return "plex";
}

const availableWeights: Record<Exclude<Font, "preset">, readonly HeadingWeight[]> = {
	plex: ["medium", "semibold", "bold"],
	alexandria: ["medium", "semibold", "bold"],
	readex: ["medium", "semibold", "bold"],
	almarai: ["bold"],
	tajawal: ["medium", "bold"],
	cairo: ["semibold", "bold"],
	"noto-kufi-arabic": ["semibold", "bold"],
};

const previewFamilies: Record<Exclude<Font, "preset" | "plex">, string> = {
	alexandria: "Alexandria Preview",
	readex: "Readex Pro Preview",
	almarai: "Almarai Preview",
	tajawal: "Tajawal Preview",
	cairo: "Cairo Preview",
	"noto-kufi-arabic": "Noto Kufi Arabic Preview",
};

export function styleFontFamilies(look: StylePreferences) {
	const presetBody =
		look.preset === "warm-paper"
			? "Alexandria"
			: look.preset === "neon-pick" || look.preset === "opus-pick"
				? "Readex Pro"
				: undefined;
	const presetHeading = look.preset === "neon-pick" ? "Alexandria" : presetBody;
	const family = (font: Font, preset: string | undefined) =>
		font === "preset" ? preset : font === "plex" ? undefined : previewFamilies[font];
	return {
		body: family(look.font, presetBody),
		heading: family(look.headingFont, presetHeading),
	};
}

export function headingWeights(look: StylePreferences) {
	return availableWeights[headingFontOf(look)];
}

export function supportedHeadingWeight(look: StylePreferences) {
	const supported = headingWeights(look);
	return look.headingWeight === "preset" || supported.includes(look.headingWeight)
		? look.headingWeight
		: (supported[0] ?? "preset");
}
