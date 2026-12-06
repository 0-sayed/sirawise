import type { StylePreferences } from "./choices";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { choices, defaults, groups, isRangeSetting, ranges } from "./choices";
import { accentSwatches } from "./palettes";
import { sharedPresetKeys } from "./preset-code";

const presetLabel = msg({ message: "Preset", context: "styleLab" });

const pageSwatches = {
	white: ["#ffffff", "#161819"],
	warm: ["#f6f0e6", "#201b16"],
	cool: ["#edf2f7", "#171e26"],
	green: ["#edf4ec", "#172019"],
} as const;

export function formatStyleLook(
	preferences: StylePreferences,
	translate: (message: MessageDescriptor) => string,
	currentThemeIsDark = false,
) {
	const { preset, appearance } = preferences;
	const dark = appearance === "dark" || (appearance === "preset" && preset === "current" && currentThemeIsDark);
	const swatch = dark ? 1 : 0;
	const presetFont =
		preset === "warm-paper" ? "alexandria" : preset === "opus-pick" || preset === "neon-pick" ? "readex" : "plex";
	const presetHeading = preset === "neon-pick" ? "alexandria" : presetFont;
	const summary = [`${translate(presetLabel)}: ${translate(choices.preset[preset])}`];
	const code: Partial<Omit<StylePreferences, "preset">> & { preset: string } = { preset: sharedPresetKeys[preset] };

	for (const group of groups) {
		for (const [name, label] of group.settings) {
			const value = preferences[name];
			if (value === undefined || value === defaults[name as keyof typeof defaults]) continue;
			Object.assign(code, { [name]: value });
			if (name === "font" && value === presetFont) continue;
			if (name === "headingFont" && value === presetHeading) continue;
			if (name === "appearance" && preset !== "current" && value === "light") continue;

			let display: string;
			if (name === "customAccent" || name === "customSecondary") display = preferences[name]?.toUpperCase() ?? "";
			else if (isRangeSetting(name)) display = value + ranges[name].unit;
			else {
				const options: Record<string, MessageDescriptor> = choices[name];
				const option = options[value];
				if (!option) continue;
				display = translate(option);
				const hex =
					name === "accent" && preferences.accent !== "preset"
						? accentSwatches[preferences.accent][swatch]
						: name === "pageTint" && preferences.pageTint !== "preset"
							? pageSwatches[preferences.pageTint][swatch]
							: undefined;
				if (hex) display += ` (${hex})`;
			}
			summary.push(`- ${translate(label)}: ${display}`);
		}
	}

	return `${summary.join("\n")}\n\n${JSON.stringify(code)}`;
}
