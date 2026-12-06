import type { StylePreferences } from "./choices";
import { defaults, isRangeSetting } from "./choices";
import { decodeStylePreferences } from "./preferences";
import { sharedPresetKeys } from "./preset-code";
import { lookFragmentPrefix } from "./storage";

export function formatLookFragment(preferences: StylePreferences) {
	const settings = Object.fromEntries(
		Object.entries(preferences).filter(
			([name, value]) => value !== undefined && value !== defaults[name as keyof typeof defaults],
		),
	);
	return (
		lookFragmentPrefix +
		encodeURIComponent(JSON.stringify({ ...settings, preset: sharedPresetKeys[preferences.preset] }))
	);
}

export function parseLookFragment(fragment: string) {
	if (!fragment.startsWith(lookFragmentPrefix) || fragment.length > 8192) return null;
	try {
		const value: unknown = JSON.parse(decodeURIComponent(fragment.slice(lookFragmentPrefix.length)));
		if (!value || typeof value !== "object" || Array.isArray(value)) return null;
		const known = Object.entries(value).filter(
			([name]) =>
				Object.hasOwn(defaults, name) || isRangeSetting(name) || name === "customAccent" || name === "customSecondary",
		);
		return decodeStylePreferences(Object.fromEntries(known));
	} catch {
		return null;
	}
}
