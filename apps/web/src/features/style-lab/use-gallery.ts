import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export function useGallery(workspace: Element | null) {
	const [gallery, setGallery] = useState(false);
	const [pageName, setPageName] = useState("");
	const focus = useRef<HTMLElement>(null);

	useEffect(() => {
		const page = workspace?.querySelector<HTMLElement>("[data-style-lab-page]");
		if (!page) return;
		function remember(event: FocusEvent) {
			if (event.target instanceof HTMLElement) focus.current = event.target;
		}
		if (document.activeElement instanceof HTMLElement && page.contains(document.activeElement))
			focus.current = document.activeElement;
		page.addEventListener("focusin", remember);
		return () => page.removeEventListener("focusin", remember);
	}, [workspace]);

	const show = useCallback(() => {
		const title = document.title.split(" — ")[0]?.trim();
		setPageName(title ?? "");
		setGallery(true);
	}, []);

	const back = useCallback(() => setGallery(false), []);

	useLayoutEffect(() => {
		const page = workspace?.querySelector<HTMLElement>("[data-style-lab-page]");
		if (!gallery || !page || !workspace) return;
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
			if (page.contains(focus.current)) focus.current?.focus({ preventScroll: true });
		};
	}, [gallery, workspace]);
	return { gallery, pageName, show, back };
}
