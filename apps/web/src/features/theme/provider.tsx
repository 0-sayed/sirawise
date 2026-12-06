import type { ResolvedTheme, Theme } from "@/libs/theme";
import type { PropsWithChildren } from "react";
import { useRouter } from "@tanstack/react-router";
import { createContext, use, useEffect, useSyncExternalStore } from "react";
import { styleLab } from "@/features/style-lab/load";
import { stylePreviewEvent } from "@/features/style-lab/storage";
import { resolveTheme, setThemeCookie, systemDarkQuery } from "@/libs/theme";

type ThemeContextValue = {
	/** The chosen appearance, including "system". */
	theme: Theme;
	/** What's on screen right now. */
	resolvedTheme: ResolvedTheme;
	setTheme: (value: Theme, options?: { playSound?: boolean }) => void;
	toggleTheme: (options?: { playSound?: boolean }) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const subscribeToSystemTheme = (onChange: () => void) => {
	const query = window.matchMedia(systemDarkQuery);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
};
const systemPrefersDark = () => window.matchMedia(systemDarkQuery).matches;

const subscribeToStylePreview = (onChange: () => void) => {
	if (!styleLab) return () => {};
	window.addEventListener(stylePreviewEvent, onChange);
	return () => window.removeEventListener(stylePreviewEvent, onChange);
};

function getPreviewTheme(): ResolvedTheme | undefined {
	if (!styleLab) return undefined;
	const { styleAppearance, stylePreset } = document.documentElement.dataset;
	if (styleAppearance === "dark") return "dark";
	if (styleAppearance === "light" || stylePreset) return "light";
	return undefined;
}

// Swap the theme class with transitions suppressed until the new colors can paint.
function applyThemeClass(theme: ResolvedTheme) {
	const root = document.documentElement;
	const isDark = theme === "dark";
	if (root.classList.contains("dark") === isDark) return;
	if (root.hasAttribute("data-style-lab-active")) {
		root.classList.toggle("dark", isDark);
		return;
	}

	const style = document.createElement("style");
	style.textContent = "*,*::before,*::after{transition:none!important}";
	document.head.append(style);

	root.classList.toggle("dark", isDark);
	const timeout = setTimeout(() => style.remove(), 100);
	requestAnimationFrame(() =>
		requestAnimationFrame(() => {
			clearTimeout(timeout);
			style.remove();
		}),
	);
}

type Props = PropsWithChildren<{ theme: Theme }>;

export function ThemeProvider({ children, theme }: Props) {
	const router = useRouter();
	const prefersDark = useSyncExternalStore(subscribeToSystemTheme, systemPrefersDark, () => false);
	const appTheme = resolveTheme(theme, prefersDark);

	useEffect(() => {
		const syncTheme = () => applyThemeClass(getPreviewTheme() ?? appTheme);
		syncTheme();
		return subscribeToStylePreview(syncTheme);
	}, [appTheme]);

	async function setTheme(value: Theme, options: { playSound?: boolean } = {}) {
		const { playSound = true } = options;
		const next = resolveTheme(value, systemPrefersDark());

		applyThemeClass(getPreviewTheme() ?? next);
		setThemeCookie(value);
		void router.invalidate();

		if (!playSound) return;

		const soundClip = next === "dark" ? "/sounds/switch-off.mp3" : "/sounds/switch-on.mp3";
		try {
			const audio = new Audio(soundClip);
			await audio.play();
		} catch {
			// ignore errors
		}
	}

	function toggleTheme(options: { playSound?: boolean } = {}) {
		void setTheme(appTheme === "dark" ? "light" : "dark", options);
	}

	return <ThemeContext value={{ theme, resolvedTheme: appTheme, setTheme, toggleTheme }}>{children}</ThemeContext>;
}

export function useTheme() {
	const value = use(ThemeContext);
	const previewTheme = useSyncExternalStore(subscribeToStylePreview, getPreviewTheme, () => undefined);

	if (!value) throw new Error("useTheme must be used within a ThemeProvider");

	return { ...value, resolvedTheme: previewTheme ?? value.resolvedTheme };
}
