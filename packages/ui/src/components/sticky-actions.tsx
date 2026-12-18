import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { cn } from "@reactive-resume/utils/style";
import { ActionGroup } from "./action-group";

export function StickyActions({
	children,
	actions,
	hint,
	header,
	docked = false,
}: {
	children: ReactNode;
	actions: ReactNode;
	hint?: ReactNode;
	header?: ReactNode;
	docked?: boolean;
}) {
	const container = useRef<HTMLDivElement>(null);
	const bar = useRef<HTMLElement>(null);
	useEffect(() => {
		const element = bar.current;
		if (docked || !element || !container.current || typeof ResizeObserver === "undefined") return;
		const layout = container.current;
		const measure = () => layout.style.setProperty("--sticky-actions-size", `${element.offsetHeight}px`);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [docked]);
	return (
		<div
			ref={container}
			className={cn(
				"grid min-w-0 gap-4",
				docked && "min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto]",
				docked && header && "grid-rows-[auto_minmax(0,1fr)_auto]",
				!docked && header && "lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start",
			)}
		>
			{header && <div className="min-w-0">{header}</div>}
			<div
				data-slot="sticky-actions-content"
				onFocusCapture={(event) => {
					const content = event.currentTarget;
					const field = event.target;
					if (!(field instanceof HTMLElement)) return;
					requestAnimationFrame(() => {
						if (field !== document.activeElement) return;
						const target = field.getBoundingClientRect();
						if (docked) {
							const viewport = content.getBoundingClientRect();
							if (target.bottom > viewport.bottom || target.top < viewport.top) {
								field.scrollIntoView({ block: "nearest", inline: "nearest" });
							}
							return;
						}
						if (!bar.current) return;
						const footer = bar.current.getBoundingClientRect();
						const overlapsFooter =
							target.bottom > footer.top &&
							target.top < footer.bottom &&
							target.left < footer.right &&
							target.right > footer.left;
						if (overlapsFooter || target.bottom > window.innerHeight || target.top < 0) {
							field.scrollIntoView({ block: "nearest", inline: "nearest" });
						}
					});
				}}
				className={cn(
					"grid min-w-0 gap-4",
					docked
						? "min-h-0 content-start overflow-y-auto overscroll-contain"
						: "pb-(--sticky-actions-size) [&_:focus]:scroll-mb-(--sticky-actions-size)",
					!docked && header && "lg:col-span-full lg:pb-0",
				)}
			>
				{children}
			</div>
			<footer
				ref={bar}
				data-slot="sticky-actions"
				className={cn(
					"grid gap-2 rounded-2xl border border-line bg-surface p-3 shadow-none",
					!docked && "sticky bottom-0 z-10",
					!docked && header && "lg:static lg:col-start-2 lg:row-start-1",
				)}
			>
				{hint}
				<ActionGroup>{actions}</ActionGroup>
			</footer>
		</div>
	);
}
