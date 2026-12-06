import { browserStorage, storageKey } from "@/libs/browser-storage";

export const stylePreviewEvent = "sirawise:style-preview";
export const stylePreferencesKey = storageKey("styleLab");

export function readStoredStylePreferences() {
	try {
		return browserStorage.local.getItem(stylePreferencesKey);
	} catch {
		return null;
	}
}

export const lookFragmentPrefix = "#style-lab=";
