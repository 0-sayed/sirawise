import type { ComponentProps, ReactNode } from "react";
import { cn } from "@reactive-resume/utils/style";

/** A concise action with supporting copy, including file-drop entry points. */
export function ActionChoice({
	title,
	description,
	details,
	icon,
	appearance = "default",
	dropzone = false,
	dragging = false,
	className,
	...props
}: Omit<ComponentProps<"button">, "title"> & {
	title: ReactNode;
	description: ReactNode;
	details?: ReactNode;
	icon: ReactNode;
	appearance?: "default" | "card";
	dropzone?: boolean;
	dragging?: boolean;
}) {
	return (
		<button
			type="button"
			data-slot="action-choice"
			data-appearance={appearance}
			data-dragging={dragging ? "true" : undefined}
			className={cn(
				"flex items-start gap-3 rounded-xl border border-line p-4 text-start transition-colors duration-quick hover:border-line-2 hover:bg-hover disabled:opacity-60",
				appearance === "card"
					? "grid h-full min-w-0 cursor-pointer content-start gap-2 bg-chrome focus-visible:focus-outline active:bg-press disabled:cursor-default"
					: details && "grid grid-cols-[auto_minmax(0,1fr)]",
				appearance !== "card" && dropzone && "border-2 border-dashed py-6 hover:border-accent hover:bg-accent-soft",
				appearance === "card" && dropzone && "border-dashed hover:border-accent hover:bg-accent-soft",
				dragging && "border-accent bg-accent-soft",
				className,
			)}
			{...props}
		>
			<span
				aria-hidden="true"
				className={
					appearance === "card"
						? "grid size-10 place-items-center rounded-lg bg-accent-soft text-accent-text"
						: "mt-0.5 shrink-0 text-ink-2"
				}
			>
				{icon}
			</span>
			<span className="grid min-w-0 gap-1">
				<span data-slot="action-choice-title" className="type-label">
					{title}
				</span>
				<span className={appearance === "card" ? "type-metadata text-ink-2" : "type-body text-ink-2"}>
					{description}
				</span>
			</span>
			{details && <span className={appearance === "card" ? undefined : "col-span-2"}>{details}</span>}
		</button>
	);
}
