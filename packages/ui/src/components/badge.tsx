import type { VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import { isValidElement } from "react";
import { cn } from "@reactive-resume/utils/style";

/** Status pills. Color always pairs with text; never use a badge as the only signal. */
const badgeVariants = cva(
	"group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 font-medium whitespace-nowrap [&>[data-slot=icon]]:text-[15px]! [&>svg]:pointer-events-none [&>svg]:size-3!",
	{
		variants: {
			shape: {
				pill: "type-metadata",
				tag: "h-auto min-h-5 max-w-full shrink type-metadata wrap-anywhere whitespace-normal",
				circle: "grid size-6 place-items-center gap-0 border-2 p-0 type-count tabular-nums",
				dot: "size-1.5 min-w-0 border-0 p-0",
			},
			variant: {
				neutral: "bg-sunken text-ink-2",
				accent: "bg-accent-soft text-accent-text",
				solid: "bg-accent text-on-accent",
				warn: "bg-warn-soft text-warn-text",
				"warn-solid": "border-paper bg-warn text-paper-ink shadow-e1",
				danger: "bg-danger-soft text-danger-text",
				info: "bg-info-soft text-info-text",
				outline: "border-line-2 text-ink-2",
				inverse: "bg-ink text-bg",
			},
		},
		defaultVariants: {
			shape: "pill",
			variant: "neutral",
		},
	},
);

function CountBadge(props: React.ComponentProps<typeof Badge>) {
	const digits = countDigits(props.children);
	return (
		<Badge
			variant="accent"
			{...props}
			data-count-digits={digits}
			className={cn(
				"h-6 min-w-6 font-semibold tabular-nums",
				digits === "single" ? "w-6 px-0" : "px-2",
				props.className,
			)}
		/>
	);
}

function countDigits(children: ReactNode): "single" | "multiple" {
	if (isValidElement<{ children?: ReactNode }>(children)) return countDigits(children.props.children);
	return (typeof children === "number" || typeof children === "string") && /^\d$/u.test(String(children))
		? "single"
		: "multiple";
}

type SidebarCountBadgeProps = { variant?: "accent" | "neutral"; count: number; current?: boolean; rail?: boolean };

/** Sidebar totals share one compact size; the full count lives in the navigation link's name. */
function SidebarCountBadge({ count, current = false, rail = false, variant = "accent" }: SidebarCountBadgeProps) {
	if (count <= 0) return null;
	return (
		<Badge
			variant={variant}
			shape={rail ? "dot" : "pill"}
			data-slot="sidebar-count-badge"
			data-count-digits={rail ? undefined : count < 10 ? "single" : "multiple"}
			aria-hidden="true"
			className={cn(
				rail ? "sidebar-count-corner" : "sidebar-count-badge",
				variant !== "neutral" && (current ? "bg-accent text-on-accent" : "bg-accent-soft text-accent-text"),
				rail && (variant === "neutral" ? "bg-ink-3" : "bg-accent"),
			)}
		>
			{!rail && <bdi dir="ltr">{count > 99 ? "99+" : String(count)}</bdi>}
		</Badge>
	);
}

function Badge({
	className,
	variant = "neutral",
	shape = "pill",
	render,
	...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
	return useRender({
		defaultTagName: "span",
		props: mergeProps<"span">(
			{
				className: cn(badgeVariants({ variant, shape }), className),
			},
			props,
		),
		render,
		state: {
			slot: "badge",
			shape,
			variant,
			"style-part":
				cn(
					shape === "tag" && (variant === "neutral" || variant === "accent") && "tag",
					(variant === "accent" || variant === "solid") && "accent",
					(variant === "warn" || variant === "danger" || variant === "info") && "status",
					variant === "outline" && "border",
				) || undefined,
		},
	});
}

export { Badge, CountBadge, SidebarCountBadge, badgeVariants };
