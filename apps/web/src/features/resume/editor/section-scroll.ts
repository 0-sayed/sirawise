import { useEffect, useRef, useState } from "react";

type SectionScrollOptions = {
	scroll: HTMLElement;
	content: HTMLElement;
	selector: string;
	selected: { current: string | null };
	getInset?: () => number;
	onActive: (id: string | undefined) => void;
};

const scrollKeys = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

export function observeSectionScroll({
	scroll,
	content,
	selector,
	selected,
	getInset,
	onActive,
}: SectionScrollOptions) {
	const update = () => {
		if (!scroll.clientHeight) return;
		const sections = Array.from(content.querySelectorAll<HTMLElement>(selector));
		if (sections.some((section) => section.id === selected.current)) return;
		const position = scroll.scrollTop;
		const end = scroll.scrollHeight - scroll.clientHeight;
		if (end > 0 && position >= end - 1) {
			onActive(sections.at(-1)?.id);
			return;
		}
		const edge = scroll.getBoundingClientRect().top + scroll.clientTop + (getInset?.() ?? 0);
		const starts = sections.map((section) => position + section.getBoundingClientRect().top - edge);
		let trackedPosition = position;
		const last = starts.at(-1);
		if (end > 0 && last !== undefined && last > end) {
			// Spread sections that cannot reach the top over the remaining scroll range.
			const anchor = Math.max(0, starts.findLast((start) => start < end - 1) ?? 0);
			if (position >= anchor) trackedPosition = anchor + ((position - anchor) / (end - anchor)) * (last - anchor);
		}
		// Scroll positions can be integer pixels even when a heading boundary is fractional.
		const index = starts.findLastIndex((start) => start < trackedPosition + 1);
		onActive(sections[Math.max(index, 0)]?.id);
	};
	const follow = () => {
		if (selected.current === null) return;
		selected.current = null;
		update();
	};
	const wheel = (event: WheelEvent) => {
		if (Math.abs(event.deltaY) > Math.abs(event.deltaX) && !event.ctrlKey) follow();
	};
	let firstTouch: Touch | null = null;
	const touchstart = (event: TouchEvent) => {
		firstTouch = event.touches.length === 1 ? (event.touches[0] ?? null) : null;
	};
	const touchmove = (event: TouchEvent) => {
		const touch = event.touches[0];
		if (!firstTouch || !touch || event.touches.length !== 1) return;
		if (Math.abs(touch.clientY - firstTouch.clientY) > Math.abs(touch.clientX - firstTouch.clientX)) follow();
	};
	const keydown = (event: KeyboardEvent) => {
		if (event.defaultPrevented || !scrollKeys.has(event.key) || !(event.target instanceof Element)) return;
		if (event.target.closest("input, textarea, select, [contenteditable], [role=tablist]")) return;
		if (event.key === " " && event.target.closest("button, a, [role=button]")) return;
		follow();
	};
	const pointerdown = (event: PointerEvent) => {
		if (event.target !== scroll || scroll.scrollHeight <= scroll.clientHeight) return;
		const start = scroll.getBoundingClientRect().left + scroll.clientLeft;
		if (event.clientX < start || event.clientX >= start + scroll.clientWidth) follow();
	};
	const observer = new ResizeObserver(update);
	observer.observe(scroll);
	if (content !== scroll) observer.observe(content);
	scroll.addEventListener("scroll", update, { passive: true });
	scroll.addEventListener("wheel", wheel, { passive: true });
	scroll.addEventListener("touchstart", touchstart, { passive: true });
	scroll.addEventListener("touchmove", touchmove, { passive: true });
	scroll.addEventListener("keydown", keydown);
	scroll.addEventListener("pointerdown", pointerdown);
	update();
	return () => {
		observer.disconnect();
		scroll.removeEventListener("scroll", update);
		scroll.removeEventListener("wheel", wheel);
		scroll.removeEventListener("touchstart", touchstart);
		scroll.removeEventListener("touchmove", touchmove);
		scroll.removeEventListener("keydown", keydown);
		scroll.removeEventListener("pointerdown", pointerdown);
	};
}

export function useEditorSectionScroll(initialSection: string, selector = "[data-editor-section]") {
	const scrollRef = useRef<HTMLDivElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	const [active, updateActive] = useState(initialSection);
	const selected = useRef<string | null>(null);
	const setActive = (section: string) => {
		selected.current = section;
		updateActive(section);
	};

	useEffect(() => {
		const scroll = scrollRef.current;
		const content = contentRef.current;
		if (!scroll || !content) return;
		return observeSectionScroll({
			scroll,
			content,
			selector,
			selected,
			onActive: (id) => updateActive(id ?? initialSection),
		});
	}, [initialSection, selector]);

	return { scrollRef, contentRef, active, setActive };
}

/** Scroll only the form that owns the section, leaving the preview and shell where they are. */
export function scrollEditorSection(
	target: HTMLElement,
	behavior: ScrollBehavior,
	block: "start" | "center" = "start",
) {
	const scroll = target.closest<HTMLElement>("[data-editor-section-scroll]");
	if (!scroll) return;
	const bounds = target.getBoundingClientRect();
	const inset = block === "center" ? Math.max(0, (scroll.clientHeight - bounds.height) / 2) : 0;
	scroll.scrollTo({
		top: scroll.scrollTop + bounds.top - scroll.getBoundingClientRect().top - scroll.clientTop - inset,
		behavior,
	});
}
