import type { EditorSelection } from "../store";
import { scrollEditorSection } from "../section-scroll";
import { useEditorStore } from "../store";
import { D2, REVIEW_HIGHLIGHT_MS } from "@/libs/motion";

/** The id of an entry's card in the Write panel, which the page and Check scroll to. */
export const entryElementId = (entryId: string) => `resume-item-${entryId}`;
export const entryScreenId = (entryId: string) => `${entryElementId(entryId)}-screen`;

/** Smooth scrolling unless the user asked for reduced motion. */
export const getScrollBehavior = (): ScrollBehavior =>
	window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";

const SECTION_ANCHOR = "sidebar-";
const ITEM_ANCHOR = entryElementId("");

/**
 * The block an element in the Write panel edits, read from the section and entry anchors around it, so focusing
 * a field outlines its block on the page. The Basics card (and its photo) edit the header.
 */
export function selectionFromPanelElement(element: Element): EditorSelection | null {
	const sectionId = element.closest(`[id^="${SECTION_ANCHOR}"]`)?.id.slice(SECTION_ANCHOR.length);
	if (!sectionId) return null;
	if (sectionId === "basics" || sectionId === "picture") return { kind: "header" };

	const itemId = element.closest(`[id^="${ITEM_ANCHOR}"]`)?.id.slice(ITEM_ANCHOR.length);
	return itemId ? { kind: "item", sectionId, itemId } : { kind: "section", sectionId };
}

/**
 * Page → panel: opens what was picked (the Basics card for the header; otherwise its section, with Basics
 * collapsed) and scrolls it to the form boundary (re-aimed once the panels have finished opening and
 * closing), instantly with reduced motion.
 */
export function revealSelectionInPanel(
	selection: EditorSelection,
	{ focus = false, field }: { focus?: boolean; field?: "description" } = {},
) {
	const editor = useEditorStore.getState();
	editor.select(selection);
	if (selection.kind === "header") editor.setBasicsOpen(true);
	else {
		editor.setBasicsOpen(false);
		editor.setSectionOpen(selection.sectionId, true);
	}

	const getTarget = () => {
		const section = document.getElementById(
			selection.kind === "header" ? "sidebar-basics" : `sidebar-${selection.sectionId}`,
		);
		const entry = selection.kind === "item" ? document.getElementById(entryElementId(selection.itemId)) : null;
		return entry ?? section;
	};
	const scroll = () => {
		const target = getTarget();
		if (target) scrollEditorSection(target, getScrollBehavior());
	};
	requestAnimationFrame(() => {
		if (focus) {
			const target = getTarget();
			const name =
				selection.kind === "header" ? target?.querySelector<HTMLInputElement>('input[autocomplete="name"]') : null;
			const control = name?.value === "" ? name : target?.querySelector<HTMLElement>("button[aria-expanded]");
			control?.focus({ preventScroll: true });
		}
		if (!field) scroll();
	});
	// Opening the target and folding Basics or another entry away animate for D2, moving the target while the first
	// scroll is under way; aim again once they've settled (a smooth scroll retargets from where it is).
	window.setTimeout(() => {
		const screen = selection.kind === "item" ? document.getElementById(entryScreenId(selection.itemId)) : null;
		const input =
			field &&
			(screen ?? getTarget())?.querySelector<HTMLElement>('[data-entry-field="description"] [contenteditable="true"]');
		if (!input) {
			scroll();
			return;
		}
		input.focus({ preventScroll: true });
		const panel = input.closest<HTMLElement>("[data-editor-section-scroll]");
		const keepFieldVisible = () => {
			if (!panel || document.activeElement !== input) return;
			const bounds = input.getBoundingClientRect();
			const top = panel.getBoundingClientRect().top + panel.clientTop;
			if (bounds.top <= top || bounds.bottom >= top + panel.clientHeight) {
				scrollEditorSection(input, "instant", "center");
			}
		};
		keepFieldVisible();
		const content = screen ? input.parentElement : panel?.firstElementChild;
		if (content) {
			// The entry and the editor toolbar can resize after focus. Keep the field visible until they settle.
			const observer = new ResizeObserver(keepFieldVisible);
			observer.observe(content);
			window.setTimeout(() => observer.disconnect(), D2 * 2000);
		}
		if (getScrollBehavior() === "smooth") {
			input.animate?.([{ backgroundColor: "var(--accent-soft)" }, { backgroundColor: "transparent" }], {
				duration: REVIEW_HIGHLIGHT_MS,
			});
		}
	}, D2 * 1000);
}

/**
 * Opening an entry closes the one that was open. If that one sat above, this card slides up while it folds away;
 * once both have settled, bring the card back to the form boundary if it slid out of view.
 */
export function keepOpenedEntryInView(entryId: string) {
	window.setTimeout(() => {
		const card = document.getElementById(entryElementId(entryId));
		const panel = card?.closest("[data-editor-section-scroll]");
		if (!card || !panel) return;
		if (card.getBoundingClientRect().top < panel.getBoundingClientRect().top) {
			scrollEditorSection(card, getScrollBehavior());
		}
	}, D2 * 1000);
}
