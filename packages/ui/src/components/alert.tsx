import type { VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cva } from "class-variance-authority";
import { createContext, useContext } from "react";
import { cn } from "@reactive-resume/utils/style";
import { ActionGroup } from "./action-group";

/** Inline notices use shared type, spacing and a text-column action footer. Errors are announced (`role="alert"`); the rest are static. */
const alertVariants = cva(
	"group/alert relative grid w-full grid-cols-[minmax(0,1fr)] gap-1 rounded-lg text-start type-body has-[>[data-slot=icon]]:grid-cols-[auto_minmax(0,1fr)] has-[>[data-slot=icon]]:gap-x-3 has-[>svg]:grid-cols-[auto_minmax(0,1fr)] has-[>svg]:gap-x-3 [&:has(>svg,>[data-slot=icon])>:not(svg,[data-slot=icon])]:col-start-2 [&>[data-slot=icon]]:row-start-1 [&>[data-slot=icon]]:self-start [&>svg]:row-start-1 [&>svg]:self-start [&>svg]:text-current [&>svg:not([class*='size-'])]:size-5",
	{
		variants: {
			density: { default: "p-4", compact: "gap-2 p-3" },
			variant: {
				default: "bg-sunken text-ink-2",
				info: "bg-info-soft text-info-text",
				success: "bg-accent-soft text-accent-text",
				warn: "bg-warn-soft text-warn-text",
				error: "bg-danger-soft text-danger-text",
			},
		},
		defaultVariants: {
			density: "default",
			variant: "default",
		},
	},
);

const AlertToneContext = createContext<NonNullable<VariantProps<typeof alertVariants>["variant"]>>("default");

function Alert({
	className,
	variant = "default",
	density,
	...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
	return (
		<AlertToneContext.Provider value={variant ?? "default"}>
			<div
				data-slot="alert"
				data-style-part="status"
				data-variant={variant}
				role={variant === "error" ? "alert" : undefined}
				className={cn(alertVariants({ variant, density }), className)}
				{...props}
			/>
		</AlertToneContext.Provider>
	);
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
	return <div data-slot="alert-title" className={cn("min-w-0 font-semibold wrap-anywhere", className)} {...props} />;
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="alert-description"
			className={cn("min-w-0 text-pretty wrap-anywhere [&_p:not(:last-child)]:mb-2", className)}
			{...props}
		/>
	);
}

function AlertActions({ className, ...props }: React.ComponentProps<"div">) {
	const tone = useContext(AlertToneContext);
	return (
		<ActionGroup data-slot="alert-actions" tone={tone} className={cn("mt-2 empty:hidden", className)} {...props} />
	);
}

export { AlertActions, Alert, AlertDescription, AlertTitle, alertVariants };
