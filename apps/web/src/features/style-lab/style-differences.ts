import type { LabSetting, StylePreferences } from "./choices";
import { msg } from "@lingui/core/macro";
import { defaults, groups } from "./choices";

const settings = [
	["preset", msg({ message: "Preset", context: "styleLab" })],
	...groups.flatMap((group) => group.settings),
] as const;

export const comparableSettingsCount = settings.length;

export function currentDifferences(preferences: StylePreferences) {
	return settings.flatMap(([name, label]) => {
		const value = preferences[name];
		return value === undefined || value === currentValue(name) ? [] : [{ name, label, value }];
	});
}

function currentValue(name: LabSetting) {
	return Object.hasOwn(defaults, name) ? defaults[name as keyof typeof defaults] : undefined;
}

export function resetSetting(preferences: StylePreferences, name: LabSetting): StylePreferences {
	return { ...preferences, [name]: currentValue(name) };
}
