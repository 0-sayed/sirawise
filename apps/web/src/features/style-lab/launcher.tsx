import type { styleLab } from "./load";
import type { PropsWithChildren } from "react";
import { useLingui } from "@lingui/react/macro";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { StyleLabHeaderContext, type HeaderSlot } from "./header-slot";
import { readPanelWindow, savePanelWindow } from "./window-storage";
import { ThemeToggleButton } from "@/features/theme/toggle-button";

type LauncherProps = PropsWithChildren<{ load: typeof styleLab }>;
type Panel = Awaited<ReturnType<NonNullable<LauncherProps["load"]>>>["StyleLabWindow"];

export function StyleLabLauncher({ load, children }: LauncherProps) {
	return load ? <EnabledLauncher load={load}>{children}</EnabledLauncher> : children;
}

function EnabledLauncher({ load, children }: PropsWithChildren<{ load: NonNullable<LauncherProps["load"]> }>) {
	const { t } = useLingui();
	const [Panel, setPanel] = useState<Panel | null>(null);
	const [layout, setLayout] = useState(readPanelWindow);
	const [failed, setFailed] = useState(false);
	const [headers, setHeaders] = useState<HeaderSlot[]>([]);
	const header = headers.at(-1);
	const register = useCallback((slot: NonNullable<typeof header>, present: boolean) => {
		setHeaders((current) => (present ? [...current, slot] : current.filter(({ node }) => node !== slot.node)));
	}, []);
	const id = useId();
	const trigger = useRef<HTMLButtonElement>(null);
	const minimizeButton = useRef<HTMLButtonElement>(null);
	const focusOnOpen = useRef(false);
	const returnFocus = useRef(false);
	const open = layout.mode !== "minimized" && Panel !== null;
	const title = t({ message: "Style lab", context: "styleLab" });

	useEffect(() => {
		if (open && focusOnOpen.current) {
			minimizeButton.current?.focus();
			focusOnOpen.current = false;
		} else if (!open && returnFocus.current) {
			trigger.current?.focus();
			returnFocus.current = false;
		}
	}, [open]);

	useEffect(() => {
		if (layout.mode === "minimized" || Panel || failed) return;
		let active = true;
		load().then(
			({ StyleLabWindow }) => {
				if (active) setPanel(() => StyleLabWindow);
			},
			() => {
				if (active) setFailed(true);
			},
		);
		return () => {
			active = false;
		};
	}, [layout.mode, Panel, failed, load]);

	function show() {
		if (layout.mode !== "minimized" && !failed) return;
		focusOnOpen.current = true;
		const next = { ...layout, mode: layout.restore, seen: true };
		setLayout(next);
		savePanelWindow(next);
		setFailed(false);
	}

	function minimize() {
		returnFocus.current = document.querySelector("[data-style-lab-gallery]") === null;
		const next = { ...layout, mode: "minimized" } as const;
		setLayout(next);
		savePanelWindow(next);
	}

	const hint = t({ message: "Try different looks here", context: "styleLab" });
	const showLabel = header && !header.compact;
	const launcher = (
		<div
			data-style-lab-trigger
			data-first-visit={!layout.seen || undefined}
			className={
				header
					? "relative flex shrink-0 items-center gap-1 print:hidden"
					: "fixed start-2 top-[calc(env(safe-area-inset-top)+var(--space-64))] z-40 print:hidden"
			}
		>
			<Button
				ref={trigger}
				size={showLabel ? "header-adaptive" : "header-icon"}
				variant="control"
				aria-label={title}
				title={layout.seen ? title : hint}
				aria-expanded={open}
				aria-pressed={open}
				aria-controls={open ? id : undefined}
				onClick={() => (layout.mode !== "minimized" && !failed ? minimize() : show())}
			>
				<Icon name="sliders-horizontal" />
				{showLabel && <span className="hidden sm:inline">{title}</span>}
				{!layout.seen && (
					<span
						aria-hidden="true"
						className="pointer-events-none absolute end-1 top-1 size-2 rounded-full bg-accent motion-safe:animate-pulse"
					/>
				)}
			</Button>
			{header?.withTheme && <ThemeToggleButton size="header-icon" />}
			{layout.mode !== "minimized" && !Panel && !failed && (
				<p role="status" className="sr-only">
					{t({ message: "Loading Style lab…", context: "styleLab" })}
				</p>
			)}
			{failed && (
				<p role="status" className="absolute end-0 top-full z-10 rounded-md bg-raised px-2 py-1 type-metadata">
					{t({ message: "Style lab could not load. Try again.", context: "styleLab" })}
				</p>
			)}
		</div>
	);
	return (
		<StyleLabHeaderContext value={register}>
			{children}
			{header ? createPortal(launcher, header.node) : launcher}
			{Panel && layout.mode !== "minimized" && (
				<Panel
					id={id}
					title={title}
					layout={layout}
					mode={layout.mode}
					minimizeButton={minimizeButton}
					minimize={minimize}
					changeLayout={setLayout}
				/>
			)}
		</StyleLabHeaderContext>
	);
}
