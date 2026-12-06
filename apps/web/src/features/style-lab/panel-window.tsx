import type { PanelMode, PanelWindowLayout } from "./window-storage";
import type { CSSProperties, KeyboardEvent, PointerEvent, RefObject } from "react";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import StyleLab from "./panel";
import { maxDockWidth, minDockWidth, savePanelWindow } from "./window-storage";
import { useTheme } from "@/features/theme/provider";

type FloatingBounds = NonNullable<PanelWindowLayout["floating"]>;
type PointerAction = "dock-width" | "float-move" | "float-size";
type PanelWindowProps = {
	id: string;
	title: string;
	layout: PanelWindowLayout;
	mode: PanelMode;
	minimizeButton: RefObject<HTMLButtonElement | null>;
	minimize: () => void;
	changeLayout: (layout: PanelWindowLayout) => void;
};

const gutter = 8;
const keyboardStep = 16;
const floatingMinHeight = 240;
const floatingDefaultWidth = 400;
const floatingDefaultHeight = 756;

function clamp(value: number, min: number, max: number) {
	return Math.max(Math.min(min, max), Math.min(value, max));
}

function viewportSize() {
	return { width: document.documentElement.clientWidth, height: window.innerHeight };
}

function containFloating(bounds: FloatingBounds, viewport: ReturnType<typeof viewportSize>) {
	const width = clamp(bounds.width, minDockWidth, viewport.width - 2 * gutter);
	const height = clamp(bounds.height, floatingMinHeight, viewport.height - 2 * gutter);
	return {
		width,
		height,
		x: clamp(bounds.x, gutter, viewport.width - width - gutter),
		y: clamp(bounds.y, gutter, viewport.height - height - gutter),
	};
}

export function StyleLabWindow({ id, title, layout, mode, minimizeButton, minimize, changeLayout }: PanelWindowProps) {
	const { t, i18n } = useLingui();
	const { resolvedTheme } = useTheme();
	const [viewport, setViewport] = useState(viewportSize);
	const [compareSlot, setCompareSlot] = useState<HTMLSpanElement | null>(null);
	const interaction = useRef<{
		action: PointerAction;
		pointer: number;
		x: number;
		y: number;
		dockWidth: number;
		floating: FloatingBounds;
		latest: PanelWindowLayout;
	} | null>(null);
	const docked = mode === "docked";
	const rtl = i18n.locale === "ar-SA";
	const dockStyle = { "--lab-dock-width": `${layout.dockWidth}px` } as CSSProperties;
	const floating = containFloating(
		layout.floating ?? {
			width: floatingDefaultWidth,
			height: floatingDefaultHeight,
			x: viewport.width - floatingDefaultWidth - 48,
			y: 80,
		},
		viewport,
	);

	useEffect(() => {
		const resize = () => setViewport(viewportSize());
		window.addEventListener("resize", resize);
		return () => window.removeEventListener("resize", resize);
	}, []);

	function commit(next: PanelWindowLayout) {
		changeLayout(next);
		savePanelWindow(next);
	}

	function setMode(next: PanelMode) {
		commit({ ...layout, mode: next, restore: next });
	}

	function start(event: PointerEvent<HTMLElement>, action: PointerAction) {
		if (event.button !== 0 || !event.isPrimary) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		interaction.current = {
			action,
			pointer: event.pointerId,
			x: event.clientX,
			y: event.clientY,
			dockWidth: layout.dockWidth,
			floating,
			latest: layout,
		};
	}

	function resizeFloating(bounds: FloatingBounds, deltaX: number, deltaY: number) {
		return {
			...bounds,
			width: clamp(bounds.width + deltaX, Math.min(minDockWidth, bounds.width), viewport.width - bounds.x - gutter),
			height: clamp(
				bounds.height + deltaY,
				Math.min(floatingMinHeight, bounds.height),
				viewport.height - bounds.y - gutter,
			),
		};
	}

	function move(event: PointerEvent<HTMLElement>) {
		const active = interaction.current;
		if (active?.pointer !== event.pointerId) return;
		const deltaX = event.clientX - active.x;
		const deltaY = event.clientY - active.y;
		const bounds = active.floating;
		let next: PanelWindowLayout;
		if (active.action === "dock-width") {
			next = { ...layout, dockWidth: clamp(active.dockWidth - deltaX, minDockWidth, maxDockWidth) };
		} else {
			const resized =
				active.action === "float-size"
					? resizeFloating(bounds, deltaX, deltaY)
					: containFloating({ ...bounds, x: bounds.x + deltaX, y: bounds.y + deltaY }, viewport);
			next = { ...layout, floating: resized };
		}
		active.latest = next;
		changeLayout(next);
	}

	function finish(event: PointerEvent<HTMLElement>) {
		const active = interaction.current;
		if (active?.pointer !== event.pointerId) return;
		interaction.current = null;
		savePanelWindow(active.latest);
	}

	function resizeDockWithKeys(event: KeyboardEvent<HTMLElement>) {
		const widths: Record<string, number> = {
			ArrowLeft: layout.dockWidth + keyboardStep,
			ArrowRight: layout.dockWidth - keyboardStep,
			Home: minDockWidth,
			End: maxDockWidth,
		};
		const width = widths[event.key];
		if (width === undefined) return;
		event.preventDefault();
		commit({ ...layout, dockWidth: clamp(width, minDockWidth, maxDockWidth) });
	}

	function resizeFloatWithKeys(event: KeyboardEvent<HTMLElement>) {
		const deltas: Record<string, [number, number]> = {
			ArrowLeft: [-keyboardStep, 0],
			ArrowRight: [keyboardStep, 0],
			ArrowUp: [0, -keyboardStep],
			ArrowDown: [0, keyboardStep],
		};
		const delta = deltas[event.key];
		if (!delta) return;
		event.preventDefault();
		commit({ ...layout, floating: resizeFloating(floating, ...delta) });
	}

	const pointerHandlers = { onPointerMove: move, onLostPointerCapture: finish };

	return (
		<aside
			id={id}
			aria-labelledby={`${id}-title`}
			data-style-lab-panel={mode}
			data-style-lab-mode={resolvedTheme}
			data-style-lab-compact={docked ? viewport.width < 1200 : floating.height < 530}
			dir={rtl ? "rtl" : "ltr"}
			style={docked ? dockStyle : { left: floating.x, top: floating.y, width: floating.width, height: floating.height }}
			onKeyDown={(event) => {
				if (
					event.key === "Escape" &&
					!event.defaultPrevented &&
					event.target instanceof Node &&
					event.currentTarget.contains(event.target)
				) {
					event.stopPropagation();
					minimize();
				}
			}}
		>
			{docked && (
				<div
					data-style-lab-dock-resize
					role="separator"
					tabIndex={0}
					aria-label={t({ message: "Resize docked Style lab", context: "styleLab" })}
					aria-orientation="vertical"
					aria-controls={id}
					aria-valuemin={minDockWidth}
					aria-valuemax={maxDockWidth}
					aria-valuenow={layout.dockWidth}
					onKeyDown={resizeDockWithKeys}
					onPointerDown={(event) => start(event, "dock-width")}
					{...pointerHandlers}
				/>
			)}
			<div
				data-style-lab-header
				className="flex shrink-0 items-center gap-3"
				onPointerDown={(event) => {
					if (!docked && !(event.target instanceof Element && event.target.closest("button")))
						start(event, "float-move");
				}}
				{...pointerHandlers}
			>
				<div className="min-w-0 flex-1">
					<h2 id={`${id}-title`} className="type-section">
						{title}
					</h2>
					<p className="type-metadata text-ink-2">{t({ message: "Make the interface yours.", context: "styleLab" })}</p>
				</div>
				<div data-style-lab-window-buttons className="flex shrink-0 items-center">
					<span ref={setCompareSlot} className="contents" />
					<IconButton
						icon="sidebar-simple"
						label={t({ message: "Dock Style lab", context: "styleLab" })}
						variant="quiet"
						size="icon-sm"
						aria-pressed={docked}
						onClick={() => setMode("docked")}
					/>
					<IconButton
						icon="square"
						label={t({ message: "Float Style lab", context: "styleLab" })}
						variant="quiet"
						size="icon-sm"
						aria-pressed={!docked}
						onClick={() => setMode("floating")}
					/>
					<IconButton
						ref={minimizeButton}
						icon="x"
						label={t({ message: "Close Style lab", context: "styleLab" })}
						variant="quiet"
						size="icon-sm"
						onClick={minimize}
					/>
				</div>
			</div>
			<StyleLab compareSlot={compareSlot} minimizeButton={minimizeButton} />
			{!docked && (
				<IconButton
					data-style-lab-float-resize
					icon="arrows-out-simple"
					label={t({ message: "Resize floating Style lab", context: "styleLab" })}
					tooltipSide="top"
					variant="quiet"
					onKeyDown={resizeFloatWithKeys}
					onPointerDown={(event) => start(event, "float-size")}
					{...pointerHandlers}
				/>
			)}
		</aside>
	);
}
