import { browserStorage, storageKey } from "@/libs/browser-storage";

export type PanelMode = "docked" | "floating";
export type PanelWindowLayout = {
	mode: PanelMode | "minimized";
	seen?: boolean;
	restore: PanelMode;
	dockWidth: number;
	floating: { x: number; y: number; width: number; height: number } | null;
};

export const minDockWidth = 300;
export const maxDockWidth = 520;

const key = storageKey("styleLabWindow");
const initialLayout: PanelWindowLayout = { mode: "minimized", restore: "docked", dockWidth: 380, floating: null };

export function readPanelWindow(): PanelWindowLayout {
	try {
		const saved: Partial<PanelWindowLayout> | null = JSON.parse(browserStorage.local.getItem(key) ?? "null");
		if (!saved) return initialLayout;
		const mode = saved.mode === "floating" || saved.mode === "docked" ? saved.mode : "minimized";
		const { dockWidth, floating } = saved;
		return {
			mode,
			seen: saved.seen ?? true,
			restore: mode === "minimized" ? (saved.restore === "floating" ? "floating" : "docked") : mode,
			dockWidth:
				typeof dockWidth === "number" && Number.isFinite(dockWidth)
					? Math.max(minDockWidth, Math.min(dockWidth, maxDockWidth))
					: initialLayout.dockWidth,
			floating:
				floating && [floating.x, floating.y, floating.width, floating.height].every(Number.isFinite) ? floating : null,
		};
	} catch {
		return initialLayout;
	}
}

export function savePanelWindow(layout: PanelWindowLayout) {
	try {
		browserStorage.local.setItem(key, JSON.stringify(layout));
	} catch {
		// The window still works if the browser blocks storage.
	}
}
