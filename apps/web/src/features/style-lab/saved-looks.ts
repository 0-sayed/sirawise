import type { StylePreferences } from "./choices";
import { decodeStylePreferences } from "./preferences";
import { browserStorage, storageKey } from "@/libs/browser-storage";

const key = storageKey("styleLabLooks");
export const lookLimit = 5;
export const lookNameLimit = 48;
export type SavedLook = { name: string; preferences: StylePreferences };

export function readSavedLooks(): SavedLook[] {
	try {
		const saved: unknown = JSON.parse(browserStorage.local.getItem(key) ?? "[]");
		if (!Array.isArray(saved)) return [];
		const looks: SavedLook[] = [];
		for (const look of saved.slice(0, lookLimit)) {
			if (!look || typeof look.name !== "string") continue;
			const name = look.name.trim();
			if (!name || name.length > lookNameLimit || looks.some((look) => look.name === name)) continue;
			const preferences = decodeStylePreferences(look.preferences);
			if (preferences) looks.push({ name, preferences });
		}
		return looks;
	} catch {
		return [];
	}
}

export function storeSavedLooks(looks: SavedLook[]) {
	try {
		browserStorage.local.setItem(key, JSON.stringify(looks));
		return true;
	} catch {
		return false;
	}
}
