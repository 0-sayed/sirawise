import type { IconName } from "./icon";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@reactive-resume/utils/style";
import { Icon } from "./icon";

function PropertyList({
	className,
	layout = "columns",
	...props
}: ComponentProps<"dl"> & { layout?: "columns" | "aligned" | "centered" | "stacked" }) {
	return (
		<dl
			data-slot="property-list"
			data-layout={layout}
			className={cn("grid", layout === "columns" ? "divide-y divide-line-1" : "gap-3", className)}
			{...props}
		/>
	);
}

/** Logical columns keep record labels aligned without changing the direction of saved content. */
function PropertyRow({
	icon,
	label,
	action,
	layout,
	children,
}: {
	icon: IconName;
	label: ReactNode;
	action?: ReactNode;
	layout?: "compact" | "stacked" | undefined;
	children: ReactNode;
}) {
	return (
		<div data-slot="property-row" data-layout={layout} className="property-row">
			<dt className="flex items-center gap-2 type-label whitespace-nowrap text-ink-3">
				<Icon name={icon} />
				<span data-slot="property-label">{label}</span>
			</dt>
			<dd className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 type-body wrap-anywhere">
				<div data-slot="property-value" className="min-w-0">
					{children}
				</div>
				{action && (
					<div data-slot="property-action" className="flex items-center self-start">
						{action}
					</div>
				)}
			</dd>
		</div>
	);
}

export { PropertyList, PropertyRow };
