import type { RangeSetting, StylePreferences, StyleSetting } from "./choices";
import { msg } from "@lingui/core/macro";

export const typeScales = {
	compact: { baseSize: 14, lineHeight: 1.5, arabicLeading: "standard", titleScale: "subtle" },
	standard: { baseSize: 16, lineHeight: 1.65, arabicLeading: "more", titleScale: "balanced" },
	large: { baseSize: 19, lineHeight: 1.8, arabicLeading: "most", titleScale: "pronounced" },
} as const satisfies Record<string, Partial<StylePreferences>>;

export const typeScaleLabels = {
	compact: msg({ message: "Compact text", context: "styleLab" }),
	standard: msg({ message: "Standard text", context: "styleLab" }),
	large: msg({ message: "Larger text", context: "styleLab" }),
};

export function chooseStyle<Key extends StyleSetting>(look: StylePreferences, name: Key, value: StylePreferences[Key]) {
	return {
		...look,
		...(name === "accent" && { customAccent: undefined }),
		...(name === "secondaryAccent" && { customSecondary: undefined }),
		...(name === "palette" && {
			accent: "preset" as const,
			customAccent: undefined,
			secondaryAccent: "preset" as const,
			customSecondary: undefined,
			neutralTone: "preset" as const,
			statusColors: look.statusColors === "accessible" ? ("accessible" as const) : ("preset" as const),
			pageTint: "preset" as const,
		}),
		...(name === "corners" && { radius: undefined }),
		...(name === "border" && { borderStrength: undefined }),
		...(name === "rows" && { applicationRows: "preset" as const }),
		...(name === "iconWeight" && value !== "preset" && { iconSet: "hugeicons" as const }),
		...(name === "textSize" && { baseSize: undefined }),
		...(name === "density" && {
			cardPadding: "preset" as const,
			applicationSpacing: "preset" as const,
			headerHeight: "preset" as const,
			controlHeight: undefined,
		}),
		[name]: value,
	};
}

export function chooseRange(look: StylePreferences, name: RangeSetting, value: number | undefined): StylePreferences {
	return {
		...look,
		...(name === "lineHeight" && value !== undefined && { arabicLeading: "preset" as const }),
		[name]: value,
	};
}

export function chooseSurface(look: StylePreferences, surface: StylePreferences["surfaces"]): StylePreferences {
	const border = { preset: "preset", flat: "subtle", bordered: "strong", shadow: "normal" } as const;
	return {
		...look,
		surfaces: surface,
		border: border[surface],
		borderStrength: undefined,
		shadow: undefined,
	};
}

export function chooseTypeScale(look: StylePreferences, scale: keyof typeof typeScales | "preset"): StylePreferences {
	return {
		...look,
		textSize: "preset",
		...(scale === "preset"
			? { baseSize: undefined, lineHeight: undefined, arabicLeading: "preset", titleScale: "preset" }
			: typeScales[scale]),
	};
}

export function chooseReading(look: StylePreferences, easier: boolean): StylePreferences {
	return {
		...look,
		baseSize: easier ? 19 : undefined,
		textSize: easier ? "larger" : "preset",
		contrast: easier ? "high" : "preset",
		motion: easier ? "reduced" : "preset",
	};
}
