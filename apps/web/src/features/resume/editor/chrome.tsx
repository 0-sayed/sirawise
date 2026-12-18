import type { IconName } from "@reactive-resume/ui/components/icon";
import type { ComponentProps, ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useHotkey } from "@tanstack/react-hotkeys";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BackNavigation } from "@reactive-resume/ui/components/back-navigation";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@reactive-resume/ui/components/tooltip";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { displayDocumentName } from "@reactive-resume/utils/string";
import { cn } from "@reactive-resume/utils/style";
import { useEditorStore, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "./store";

// The editor chrome resumes and letters share: the back link and drawer controls in the bar, the canvas width
// and the zoom bar.

const LANDSCAPE_QUERY = "(orientation: landscape)";

function subscribeToOrientation(onChange: () => void) {
	const list = window.matchMedia(LANDSCAPE_QUERY);
	list.addEventListener("change", onChange);
	return () => list.removeEventListener("change", onChange);
}

/** Tablets in landscape can pin the panel beside the page. */
export const useIsLandscape = () =>
	useSyncExternalStore(
		subscribeToOrientation,
		() => window.matchMedia(LANDSCAPE_QUERY).matches,
		() => false,
	);

// Page widths in PDF points; 1pt renders as 1 CSS px at 100%.
const PAGE_WIDTH = { a4: 595.28, letter: 612, "free-form": 595.28 } as const;
// Horizontal room the canvas keeps around the page: 40px each side, 16px on phones.
const CANVAS_GUTTER = { wide: 80, narrow: 32 } as const;

function useCanvasSize() {
	const ref = useRef<HTMLDivElement>(null);
	const [size, setSize] = useState<{ width: number; height: number }>();

	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return;
			const { width, height } = entry.contentRect;
			setSize((previous) => (previous?.width === width && previous.height === height ? previous : { width, height }));
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	return [ref, size] as const;
}

/** The canvas ref, the fit scale for the page format, and the scale the page is drawn at (zoom, or fit). */
export function usePageScale(
	format: keyof typeof PAGE_WIDTH,
	{ fitHeight = false, gutter }: { fitHeight?: boolean; gutter?: number } = {},
) {
	const zoom = useEditorStore((state) => state.zoom);
	const isPhone = useBreakpoint() === "mobile";
	const [canvasRef, canvas] = useCanvasSize();
	const horizontalGutter = gutter ?? (isPhone ? CANVAS_GUTTER.narrow : CANVAS_GUTTER.wide);
	const pageHeight = format === "a4" ? 841.89 : format === "letter" ? 792 : undefined;
	const fitScale = canvas?.width
		? Math.min(
				ZOOM_MAX,
				(canvas.width - horizontalGutter) / PAGE_WIDTH[format],
				fitHeight && pageHeight ? Math.floor(canvas.height) / pageHeight : Infinity,
			)
		: 1;
	const pageScale = zoom === "fit" ? Math.max(0.25, fitScale) : zoom;

	return { canvasRef, fitScale, pageScale };
}

type CanvasStatusPillProps = { icon: IconName; children: ReactNode };

/** The dark pill above the first page while a version or template is previewed instead of the live document. */
export function CanvasStatusPill({ icon, children }: CanvasStatusPillProps) {
	return (
		<span
			role="status"
			className="flex items-center gap-2 rounded-lg border border-line bg-chrome px-3 py-1 type-metadata text-ink"
		>
			<Icon name={icon} size={18} />
			{children}
		</span>
	);
}

// Base UI's trigger hands its ref, handlers and aria state to the element it renders.
type DocumentMenuTriggerProps = ComponentProps<"button"> & { name: string; isLocked: boolean };

/** The document name in the editor bar, as the button that opens the document menu. */
export function DocumentMenuTrigger({ name: savedName, isLocked, ...props }: DocumentMenuTriggerProps) {
	const name = displayDocumentName(savedName);
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						{...props}
						variant="ghost"
						size="document-switcher"
						aria-label={t`Document menu: ${name}`}
						className="max-w-full justify-start text-start"
					/>
				}
			>
				<span dir="auto" className="min-w-0 truncate font-semibold">
					{name}
				</span>
				{isLocked && <Icon name="lock" className="text-ink-3" />}
				<Icon name="caret-down" className="text-ink-3" />
			</TooltipTrigger>
			<TooltipContent dir="auto">{name}</TooltipContent>
		</Tooltip>
	);
}

/** Leaving the editor is navigation, so it's a link styled as an icon button. */
export function BackLink() {
	const label = t`Back to documents`;

	return (
		<BackNavigation iconOnly render={<Link to="/dashboard" />}>
			{label}
		</BackNavigation>
	);
}

/** Tablet: show or hide the panel drawer and, in landscape, pin it beside the page. */
export function DrawerControls({ pinnable }: { pinnable: boolean }) {
	const open = useEditorStore((state) => state.drawerOpen);
	const pinned = useEditorStore((state) => state.drawerPinned) && pinnable;
	const setOpen = useEditorStore((state) => state.setDrawerOpen);
	const setPinned = useEditorStore((state) => state.setDrawerPinned);

	return (
		<>
			{!pinned && (
				<IconButton
					icon={open ? "sidebar-simple" : "sidebar-simple"}
					label={open ? t`Hide panel` : t`Show panel`}
					aria-expanded={open}
					className="text-ink-2"
					onClick={() => setOpen(!open)}
				/>
			)}
			{pinnable && (open || pinned) && (
				<IconButton
					icon="square-split-horizontal"
					label={t`Keep the panel beside the page`}
					aria-pressed={pinned}
					className={cn("text-ink-2", pinned && "bg-accent-soft text-accent-text")}
					onClick={() => {
						// Unpinning leaves the drawer open over the page.
						setPinned(!pinned);
						setOpen(true);
					}}
				/>
			)}
		</>
	);
}

type ZoomBarProps = {
	fitScale: number;
	pageCount: number;
};

/** − · Fit · + and the page count, floating 18px above the bottom of the canvas. Zoom runs from 60% to 150%. */
export function ZoomBar({ fitScale, pageCount }: ZoomBarProps) {
	const zoom = useEditorStore((state) => state.zoom);
	const setZoom = useEditorStore((state) => state.setZoom);
	const current = zoom === "fit" ? fitScale : zoom;

	useHotkey("Mod+0", () => setZoom("fit"));

	return (
		<div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-line bg-chrome p-1">
			<IconButton
				type="button"
				label={t`Zoom out`}
				disabled={current <= ZOOM_MIN}
				size="icon-sm"
				onClick={() => setZoom(current - ZOOM_STEP)}
				icon="minus"
			/>
			<Button variant="ghost" size="sm" type="button" aria-label={t`Fit page to width`} onClick={() => setZoom("fit")}>
				{zoom === "fit" ? <Trans>Fit</Trans> : `${Math.round(current * 100)}%`}
			</Button>
			<IconButton
				type="button"
				label={t`Zoom in`}
				disabled={current >= ZOOM_MAX}
				size="icon-sm"
				onClick={() => setZoom(current + ZOOM_STEP)}
				icon="plus"
			/>
			<span className="px-2 font-sans text-xs whitespace-nowrap text-ink-3">
				<Plural value={pageCount} one="# page" other="# pages" />
			</span>
		</div>
	);
}
