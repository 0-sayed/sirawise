import type { RefObject } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatPageTitle } from "@/libs/route-titles";

export function useGallery(workspace: Element | null, fallback: RefObject<HTMLElement | null>) {
	const [gallery, setGallery] = useState(false);
	const [pageName, setPageName] = useState("");
	const pageFocus = useRef<HTMLElement>(null);
	const openingFocus = useRef<HTMLElement>(null);
	const returning = useRef(false);

	useEffect(() => {
		const page = workspace?.querySelector<HTMLElement>("[data-style-lab-page]");
		if (!page) return;
		function rememberPageControl(target: EventTarget | null) {
			if (target instanceof HTMLElement && !target.closest("[data-style-lab-trigger]")) pageFocus.current = target;
		}
		function remember(event: FocusEvent) {
			rememberPageControl(event.target);
		}
		if (page.contains(document.activeElement)) rememberPageControl(document.activeElement);
		page.addEventListener("focusin", remember);
		return () => page.removeEventListener("focusin", remember);
	}, [workspace]);

	const show = useCallback(() => {
		const active = document.activeElement;
		openingFocus.current = active instanceof HTMLElement && active !== document.body ? active : null;
		const title = document.title;
		const suffix = formatPageTitle("");
		setPageName((title.endsWith(suffix) ? title.slice(0, -suffix.length) : title).trim());
		setGallery(true);
	}, []);

	const back = useCallback(() => {
		returning.current = true;
		setGallery(false);
	}, []);

	useLayoutEffect(() => {
		const page = workspace?.querySelector<HTMLElement>("[data-style-lab-page]");
		if (!gallery || !page || !workspace) return;
		const panelFallback = fallback.current;
		const position = { left: window.scrollX, top: window.scrollY };
		const scrolls = [workspace, ...page.querySelectorAll("*")].flatMap((node) => {
			const { scrollLeft, scrollTop } = node;
			return scrollLeft || scrollTop ? [{ node, scrollLeft, scrollTop }] : [];
		});
		page.inert = true;
		page.hidden = true;
		window.scrollTo({ top: 0, left: 0, behavior: "instant" });
		workspace.scrollTo({ top: 0, left: 0, behavior: "instant" });
		return () => {
			page.inert = false;
			page.hidden = false;
			for (const { node, scrollLeft, scrollTop } of scrolls)
				node.scrollTo({ left: scrollLeft, top: scrollTop, behavior: "instant" });
			window.scrollTo({ ...position, behavior: "instant" });
			if (!returning.current) return;
			returning.current = false;
			const previousPageFocus = page.contains(pageFocus.current) ? pageFocus.current : null;
			for (const target of [previousPageFocus, openingFocus.current, panelFallback]) {
				if (!target?.isConnected) continue;
				target.focus({ preventScroll: true });
				if (document.activeElement === target) break;
			}
		};
	}, [fallback, gallery, workspace]);
	return { gallery, pageName, show, back };
}
