import type { StylePreferences } from "./choices";
import { previewIcons } from "@reactive-resume/ui/components/phosphor-preview";
import { accentPalette, isCustomAccent } from "./accent";
import {
	choices,
	defaults,
	isRangeSetting,
	isRangeValue,
	isStyleChoice,
	rangeKeys,
	ranges,
	settingKeys,
} from "./choices";
import { supportedHeadingWeight } from "./fonts";
import { sameLook } from "./history";
import { neutralColors, palettes, secondaryColors } from "./palettes";
import { readPresetKey } from "./preset-code";
import { readStoredStylePreferences, stylePreferencesKey, stylePreviewEvent } from "./storage";
import { browserStorage } from "@/libs/browser-storage";

export function decodeStylePreferences(saved: unknown): StylePreferences | null {
	if (!saved || typeof saved !== "object" || Array.isArray(saved)) return null;
	const entries = Object.entries(saved).map(
		([name, value]) => [name, name === "preset" ? readPresetKey(value) : value] as const,
	);
	if (!entries.length) return null;
	for (const [name, value] of entries) {
		if ((name === "customAccent" || name === "customSecondary") && isCustomAccent(value)) continue;
		if (isRangeSetting(name) && isRangeValue(name, value)) continue;
		if (Object.hasOwn(choices, name) && isStyleChoice(name as keyof typeof choices, value)) continue;
		return null;
	}
	return { ...defaults, ...Object.fromEntries(entries) };
}

export function parseStylePreferences(raw: string): StylePreferences | null {
	try {
		const text = raw.trim();
		// Shared looks end with a compact JSON paragraph. Standalone JSON remains valid.
		const code = text.startsWith("{") ? text : text.split(/\r?\n\r?\n/u).at(-1);
		const value: unknown = JSON.parse(code ?? "");
		// Older stored looks allowed 1.35 and 1.4. Preserve their other choices.
		if (
			value &&
			typeof value === "object" &&
			"lineHeight" in value &&
			(value.lineHeight === 1.35 || value.lineHeight === 1.4)
		)
			value.lineHeight = 1.45;
		return decodeStylePreferences(value);
	} catch {
		return null;
	}
}

export function readStylePreferences(): StylePreferences | null {
	const raw = readStoredStylePreferences();
	return raw ? parseStylePreferences(raw) : null;
}

type PreviewApplied = (icons: Promise<void> | undefined) => void;
let previewFrame = 0;
let pendingPreview: (() => void) | undefined;

function schedulePreview(apply: () => void) {
	pendingPreview = apply;
	if (previewFrame) return;
	previewFrame = requestAnimationFrame(() => {
		previewFrame = 0;
		const pending = pendingPreview;
		pendingPreview = undefined;
		pending?.();
	});
}

function writeToken(style: CSSStyleDeclaration, name: string, value: string | undefined) {
	if (style.getPropertyValue(name) === (value ?? "")) return;
	if (value === undefined) style.removeProperty(name);
	else style.setProperty(name, value);
}

function writeRange(root: HTMLElement, name: (typeof rangeKeys)[number], preferences: StylePreferences) {
	const value = preferences[name];
	const suffix = name.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
	root.toggleAttribute(`data-style-fine-${suffix}`, value !== undefined);
	writeToken(root.style, `--lab-${suffix}`, value === undefined ? undefined : value + ranges[name].unit);
}

type ScrubSetting = (typeof rangeKeys)[number] | "customAccent" | "customSecondary";
let applied: { preferences: StylePreferences; exact: ScrubSetting | undefined } | undefined;

export function scheduleStyleScrub(
	preferences: StylePreferences,
	name: ScrubSetting,
	onApplied: PreviewApplied,
	updateReadout?: () => void,
) {
	schedulePreview(() => {
		updateReadout?.();
		const root = document.documentElement;
		const previous = applied?.preferences;
		if (
			!previous ||
			applied?.exact ||
			Object.keys(preferences).some((key) => {
				const setting = key as keyof StylePreferences;
				return setting !== name && preferences[setting] !== previous[setting];
			})
		) {
			applyStylePreferences(preferences, undefined, onApplied);
			return;
		}
		if (isRangeSetting(name)) {
			writeRange(root, name, preferences);
		} else {
			const color = preferences[name];
			root.toggleAttribute(
				name === "customAccent" ? "data-style-custom-accent" : "data-style-secondary-colors",
				Boolean(color),
			);
			if (color) {
				for (const mode of ["light", "dark"] as const) {
					const roles = accentPalette(color, mode === "dark");
					if (name === "customSecondary") writeToken(root.style, `--lab-secondary-${mode}`, roles.accent);
					else {
						for (const role of ["accent", "hover", "text", "foreground"] as const) {
							writeToken(root.style, `--lab-custom-${mode}-${role}`, roles[role]);
						}
					}
				}
			}
		}
		applied = { preferences, exact: undefined };
	});
}

export function applyStylePreferences(
	preferences: StylePreferences,
	exact?: "customAccent" | "customSecondary",
	onApplied?: PreviewApplied,
) {
	cancelAnimationFrame(previewFrame);
	previewFrame = 0;
	pendingPreview = undefined;
	applied = { preferences, exact };
	const { dataset, style } = document.documentElement;
	const previousAppearance = dataset.styleAppearance;
	const previousPreset = dataset.stylePreset;
	const previousMotion = dataset.styleMotion;
	const previousIconSet = dataset.styleIconSet;
	for (const name of settingKeys) {
		const value = name === "headingWeight" ? supportedHeadingWeight(preferences) : preferences[name];
		const attribute = `style${name.charAt(0).toUpperCase()}${name.slice(1)}`;
		const next = value === defaults[name] ? undefined : value;
		if (dataset[attribute] === next) continue;
		if (next === undefined) delete dataset[attribute];
		else dataset[attribute] = next;
	}
	const token = (name: string, value: string | undefined) => writeToken(style, name, value);
	for (const name of rangeKeys) writeRange(document.documentElement, name, preferences);
	const palette = preferences.palette === "preset" ? undefined : palettes[preferences.palette];
	const neutral = preferences.neutralTone === "preset" ? palette?.neutral : preferences.neutralTone;
	const secondary =
		preferences.secondaryAccent === "preset"
			? palette?.secondary
			: preferences.secondaryAccent === "none"
				? undefined
				: secondaryColors[preferences.secondaryAccent];
	const root = document.documentElement;
	root.toggleAttribute("data-style-custom-accent", Boolean(preferences.customAccent));
	root.toggleAttribute("data-style-neutral-colors", Boolean(neutral));
	root.toggleAttribute("data-style-secondary-colors", Boolean(preferences.customSecondary ?? secondary));
	for (const [index, mode] of (["light", "dark"] as const).entries()) {
		const dark = mode === "dark";
		const accent = preferences.customAccent ?? (preferences.accent === "preset" ? palette?.accent[index] : undefined);
		const accentRoles = accent ? accentPalette(accent, dark, exact === "customAccent") : undefined;
		for (const role of ["accent", "hover", "text", "foreground"] as const) {
			token(`--lab-custom-${mode}-${role}`, accentRoles?.[role]);
		}
		const secondaryColor = preferences.customSecondary ?? secondary?.[index];
		token(
			`--lab-secondary-${mode}`,
			secondaryColor ? accentPalette(secondaryColor, dark, exact === "customSecondary").accent : undefined,
		);
		const neutrals = neutral ? neutralColors(neutral, dark) : undefined;
		for (const [slot, role] of [
			"bg",
			"surface",
			"raised",
			"chrome",
			"sunken",
			"line-1",
			"line",
			"line-2",
			"ink",
			"ink-2",
			"ink-3",
		].entries()) {
			token(`--lab-neutral-${mode}-${role}`, neutrals?.[slot]);
		}
		for (const [slot, role] of ["success", "warn", "danger", "info"].entries()) {
			token(`--lab-palette-${mode}-${role}`, palette?.status[slot]?.[index]);
		}
	}
	if (
		dataset.styleAppearance !== previousAppearance ||
		Boolean(dataset.stylePreset) !== Boolean(previousPreset) ||
		dataset.styleMotion !== previousMotion
	) {
		window.dispatchEvent(new Event(stylePreviewEvent));
	}
	const icons = dataset.styleIconSet !== previousIconSet ? previewIcons(preferences.iconSet) : undefined;
	onApplied?.(icons);
}

export function commitStylePreview(preferences: StylePreferences, onApplied: PreviewApplied) {
	if (!previewFrame && applied && !applied.exact && sameLook(applied.preferences, preferences)) {
		onApplied(undefined);
		return;
	}
	applyStylePreferences(preferences, undefined, onApplied);
}

export function restoreStylePreferences() {
	const preferences = readStylePreferences();
	if (preferences) applyStylePreferences(preferences);
}

export function saveStylePreferences(preferences: StylePreferences) {
	applyStylePreferences(preferences);
	storeStylePreferences(preferences);
}

export function storeStylePreferences(preferences: StylePreferences) {
	try {
		if (
			settingKeys.every((name) => preferences[name] === defaults[name]) &&
			rangeKeys.every((name) => preferences[name] === undefined) &&
			preferences.customAccent === undefined &&
			preferences.customSecondary === undefined
		) {
			browserStorage.local.removeItem(stylePreferencesKey);
		} else browserStorage.local.setItem(stylePreferencesKey, JSON.stringify(preferences));
	} catch {
		// Preview still works when this browser blocks storage.
	}
}
