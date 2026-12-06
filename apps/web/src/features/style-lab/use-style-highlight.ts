import type { LabSetting } from "./choices";
import { useCallback, useEffect, useRef } from "react";
import { motionSampleTarget, targetSelector } from "./control-targets";

export type PreviewOption = { name: LabSetting; value?: string | number | undefined; group?: string | undefined };
const marker = "data-style-lab-highlight";
const excluded = "[inert], [hidden], .sr-only, [data-style-lab-trigger]";
const preferredTargets: Partial<Record<LabSetting, string>> = {
	corners: '[data-style-part~="card"]',
	radius: '[data-style-part~="card"]',
	focusRing: "[data-style-gallery-focus-target]",
	motion: motionSampleTarget,
};

function firstVisible(scope: Element | undefined | null, selector: string) {
	if (!scope) return;
	if (scope.matches(selector) && !scope.closest(excluded)) return scope;
	for (const node of scope.querySelectorAll(selector)) {
		if (!node.closest(excluded) && node.checkVisibility()) return node;
	}
}

export function useStyleHighlight(workspace: Element | null, reportMissing: (option?: PreviewOption) => void) {
	const active = useRef<Element>(null);
	const pending = useRef(0);
	const expiry = useRef(0);

	const clearHighlight = useCallback(() => {
		cancelAnimationFrame(pending.current);
		window.clearTimeout(expiry.current);
		active.current?.removeAttribute(marker);
		active.current = null;
	}, []);
	useEffect(() => clearHighlight, [clearHighlight]);

	const highlight = useCallback(
		(option: PreviewOption, scroll = false) => {
			cancelAnimationFrame(pending.current);
			window.clearTimeout(expiry.current);
			// Let the preview paint before checking targets or scrolling the gallery.
			pending.current = requestAnimationFrame(() => {
				pending.current = requestAnimationFrame(() => {
					const gallery = workspace?.querySelector<HTMLElement>("[data-style-lab-gallery]");
					const scope = gallery ?? workspace?.querySelector("[data-style-lab-page]");
					const selector = targetSelector(option.name);
					const preferred = preferredTargets[option.name];
					const target = (preferred && firstVisible(scope, preferred)) || firstVisible(scope, selector);
					reportMissing(target || gallery ? undefined : option);
					if (active.current !== target) active.current?.removeAttribute(marker);
					active.current = target ?? null;
					if (!target) return;

					target.toggleAttribute(marker, true);
					expiry.current = window.setTimeout(clearHighlight, 1600);
					if (gallery && scroll) {
						if (target === gallery) {
							gallery.scrollTop = 0;
							return;
						}
						const bar = gallery.querySelector("[data-style-gallery-back]");
						const box = target.getBoundingClientRect();
						const top = bar?.getBoundingClientRect().bottom ?? gallery.getBoundingClientRect().top;
						if (box.top < top || box.bottom > gallery.getBoundingClientRect().bottom)
							gallery.scrollTop += box.top - top - 12;
					}
				});
			});
		},
		[clearHighlight, reportMissing, workspace],
	);

	return { highlight, clearHighlight };
}
