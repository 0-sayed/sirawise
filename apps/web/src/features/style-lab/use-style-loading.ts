import type { StylePreferences } from "./choices";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { styleFontFamilies } from "./fonts";

export type AssetControl = "preset" | "font" | "headingFont" | "headingWeight" | "fontPair" | "iconSet";

function loadingFontFaces(control: AssetControl, preferences: StylePreferences) {
	const faces = [...document.fonts].filter((face) => face.status === "loading");
	if (!faces.length) return faces;
	const familyName = (face: FontFace) => face.family.replaceAll(/["']/g, "");
	if (control === "iconSet") return faces.filter((face) => familyName(face).startsWith("Phosphor"));

	const { body, heading } = styleFontFamilies(preferences);
	const families =
		control === "font"
			? [body]
			: control === "headingFont" || control === "headingWeight"
				? [heading]
				: [body, heading];
	return faces.filter((face) => {
		const family = familyName(face);
		return families.includes(family) || family === "IBM Plex Sans" || family === "IBM Plex Sans Arabic";
	});
}

function createAssetLoading() {
	let loading: AssetControl | undefined;
	const listeners = new Set<() => void>();
	return {
		read: () => loading,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		set(next: AssetControl | undefined) {
			if (loading === next) return;
			loading = next;
			for (const listener of listeners) listener();
		},
	};
}

export type AssetLoading = ReturnType<typeof createAssetLoading>;

export function useAssetLoading(loading: AssetLoading, name: string) {
	return useSyncExternalStore(loading.subscribe, () => loading.read() === name);
}

export function useStyleLoading() {
	const [loading] = useState(createAssetLoading);
	const request = useRef<{ control: AssetControl; preferences: StylePreferences; started: boolean } | undefined>(
		undefined,
	);
	useEffect(
		() => () => {
			request.current = undefined;
		},
		[],
	);

	const select = useCallback(
		(control: AssetControl | undefined, preferences: StylePreferences) => {
			request.current = control ? { control, preferences, started: false } : undefined;
			loading.set(undefined);
		},
		[loading],
	);

	const afterPreview = useCallback(
		(icons: Promise<void> | undefined) => {
			const current = request.current;
			if (!current || current.started) return;
			current.started = true;
			const { control } = current;
			const trackFonts = () => {
				if (request.current !== current) return;
				const faces = loadingFontFaces(control, current.preferences);
				loading.set(faces.length ? control : undefined);
				void Promise.allSettled(faces.map((face) => face.loaded)).then(() => {
					if (request.current !== current) return;
					request.current = undefined;
					loading.set(undefined);
				});
			};

			if (control !== "iconSet" || !icons) {
				// Font selection follows the preview's style update. Reading the font set before
				// that paint can make the browser resolve the pending styles synchronously.
				requestAnimationFrame(() => requestAnimationFrame(trackFonts));
				return;
			}

			let waiting = true;
			requestAnimationFrame(() => {
				if (waiting && request.current === current) loading.set(control);
			});
			void icons.then(() => {
				waiting = false;
				requestAnimationFrame(trackFonts);
			});
		},
		[loading],
	);

	return { loading, select, afterPreview };
}
