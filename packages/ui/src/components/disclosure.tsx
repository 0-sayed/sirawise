import type { ComponentProps, ReactNode } from "react";
import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { cn } from "@reactive-resume/utils/style";
import { Icon } from "./icon";

const HasActions = createContext(false);
function Disclosure({ className, actions, ...props }: ComponentProps<"details"> & { actions?: ReactNode }) {
	const row = useRef<HTMLDivElement>(null);
	const hasActions = Boolean(actions);
	useLayoutEffect(() => {
		if (!hasActions || !row.current) return;
		const container = row.current;
		const summary = container.querySelector("summary");
		if (!summary) return;
		const title = summary.querySelector('[data-slot="disclosure-title"]') ?? summary;
		const align = () => {
			const { top, height } = title.getBoundingClientRect();
			container.style.setProperty(
				"--disclosure-center",
				`${top - container.getBoundingClientRect().top + height / 2}px`,
			);
		};
		align();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(align);
		observer.observe(summary);
		if (title !== summary) observer.observe(title);
		return () => observer.disconnect();
	}, [hasActions]);
	return (
		<div ref={row} className="relative border-b border-line last:border-b-0">
			<HasActions.Provider value={Boolean(actions)}>
				<details
					data-slot="disclosure"
					className={cn(
						"group/disclosure relative open:outline open:outline-accent has-[>summary:focus-visible]:focus-outline",
						className,
					)}
					{...props}
				/>
				{actions && (
					<div data-slot="disclosure-actions" className="absolute end-4 top-(--disclosure-center) -translate-y-1/2">
						{actions}
					</div>
				)}
			</HasActions.Provider>
		</div>
	);
}

function DisclosureSummary({
	className,
	description,
	children,
	...props
}: ComponentProps<"summary"> & { description?: ReactNode }) {
	const actions = useContext(HasActions);
	return (
		<>
			<summary
				data-slot="disclosure-summary"
				className={cn(
					"touch-target relative grid cursor-pointer list-none grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 type-body text-ink focus-visible:outline-none pointer-coarse:min-h-12 [&::-webkit-details-marker]:hidden",
					actions && "pe-14",
					className,
				)}
				{...props}
			>
				<span data-slot="disclosure-title" className="flex min-w-0 flex-wrap items-center gap-2 type-label">
					{children}
				</span>
				<Icon
					name="caret-down"
					className="size-4 text-ink-3 transition-transform duration-quick group-open/disclosure:rotate-180 motion-reduce:transition-none"
					aria-hidden
				/>
				{description && (
					<span className="col-start-1 line-clamp-1 min-w-0 type-body text-ink-2 group-open/disclosure:line-clamp-none">
						{description}
					</span>
				)}
			</summary>
		</>
	);
}

function DisclosureContent({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			data-slot="disclosure-content"
			className={cn("grid gap-4 px-4 pb-4 type-body text-ink-2", className)}
			{...props}
		/>
	);
}

export { Disclosure, DisclosureSummary, DisclosureContent };
