import type { IconName } from "./icon";
import type { PhosphorStyle } from "./phosphor-map";
import { setIconPreview } from "./icon-preview";
import { phosphorGlyphs } from "./phosphor-map";

const loadStyle = {
	thin: () => import("@phosphor-icons/web/thin/style.css?inline"),
	light: () => import("@phosphor-icons/web/light/style.css?inline"),
	regular: () => import("../styles/phosphor-regular.css?inline"),
	bold: () => import("@phosphor-icons/web/bold/style.css?inline"),
	fill: () => import("@phosphor-icons/web/fill/style.css?inline"),
	duotone: () => import("@phosphor-icons/web/duotone/style.css?inline"),
};

let requested: PhosphorStyle | undefined;
const sheets = new Map<PhosphorStyle, Promise<string>>();

function loadSheet(style: PhosphorStyle) {
	const sheet = sheets.get(style);
	if (sheet) return sheet;
	const pending = loadStyle[style]()
		.then(({ default: css }) => css)
		.catch((error: unknown) => {
			sheets.delete(style);
			throw error;
		});
	sheets.set(style, pending);
	return pending;
}

function applySheet(css?: string) {
	const existing = document.head.querySelector<HTMLStyleElement>("style[data-phosphor-preview]");
	if (css === undefined) {
		existing?.remove();
		return;
	}
	const sheet = existing ?? document.createElement("style");
	sheet.textContent = css;
	if (!existing) {
		sheet.setAttribute("data-phosphor-preview", "");
		document.head.append(sheet);
	}
}

function phosphorPreviewClass(style: PhosphorStyle, name: IconName) {
	return `${style === "regular" ? "ph" : `ph-${style}`} ph-${phosphorGlyphs[name]}`;
}

export async function previewIcons(style: PhosphorStyle | "hugeicons" | "preset") {
	const current = style === "hugeicons" || style === "preset" ? undefined : style;
	requested = current;
	if (!current) {
		applySheet();
		setIconPreview(undefined);
		return;
	}

	try {
		const css = await loadSheet(current);
		if (requested === current) {
			applySheet(css);
			setIconPreview((name) => phosphorPreviewClass(current, name));
		}
	} catch {
		if (requested === current) {
			applySheet();
			setIconPreview(undefined);
		}
	}
}
