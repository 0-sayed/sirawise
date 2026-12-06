import type * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Button } from "@reactive-resume/ui/components/button";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { useUiLabels } from "@reactive-resume/ui/components/ui-labels";
import { cn } from "@reactive-resume/utils/style";

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
	return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
	return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
	return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
	return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
	return (
		<DialogPrimitive.Backdrop
			data-slot="dialog-overlay"
			className={cn(
				"fixed inset-0 isolate z-50 bg-scrim transition-opacity duration-standard ease-enter data-ending-style:opacity-0 data-ending-style:duration-[calc(var(--d2)*0.7)] data-starting-style:opacity-0",
				className,
			)}
			{...props}
		/>
	);
}

type DialogContentProps = DialogPrimitive.Popup.Props & {
	/** Place a search dialog just below its trigger, sharing its horizontal bounds. */
	anchor?: { x: number; bottom: number; width: number } | null;
	showCloseButton?: boolean;
	size?: "default" | "wide";
	mobile?: "dialog" | "full-screen";
	/** Accessible name of the close button; pass a translated string. */
	closeLabel?: string;
	/** Skip the open/close transition, for dialogs toggled many times a day (e.g. the command bar). */
	instant?: boolean;
};

/** A centered decision panel that fades and scales in from 98% over 200ms. */
function DialogContent({
	className,
	children,
	showCloseButton = true,
	size = "default",
	mobile = "dialog",
	closeLabel,
	instant = false,
	anchor,
	style,
	...props
}: DialogContentProps) {
	const labels = useUiLabels();
	return (
		<DialogPortal>
			<DialogOverlay className={cn(instant && "transition-none")} />
			<DialogPrimitive.Popup
				data-slot="dialog-content"
				className={cn(
					"fixed inset-s-1/2 top-1/2 z-50 grid max-h-[calc(100svh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-raised p-6 type-body text-ink transition-[opacity,scale] duration-standard ease-enter outline-none data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:duration-[calc(var(--d2)*0.7)] data-starting-style:scale-[0.98] data-starting-style:opacity-0 sm:max-w-[480px] rtl:translate-x-1/2",
					instant && "transition-none",
					size === "wide" && "sm:max-w-2xl",
					mobile === "full-screen" && "dialog-fullscreen",
					className,
				)}
				style={{
					...style,
					...(anchor && {
						insetInlineStart: "auto",
						left: anchor.x + anchor.width / 2,
						right: "auto",
						top: `calc(${anchor.bottom}px + var(--space-8))`,
						translate: "-50% 0",
						width: anchor.width,
						maxWidth: "calc(100% - var(--space-32))",
						maxHeight: `calc(100svh - ${anchor.bottom}px - var(--space-24))`,
					}),
				}}
				{...props}
			>
				{children}
				{showCloseButton && (
					<DialogPrimitive.Close
						data-slot="dialog-close"
						aria-label={closeLabel ?? labels.close}
						render={
							<IconButton icon="x" label={closeLabel ?? labels.close} className="absolute inset-e-3 top-3 text-ink-2" />
						}
					/>
				)}
			</DialogPrimitive.Popup>
		</DialogPortal>
	);
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
	return <div data-slot="dialog-header" className={cn("flex flex-col gap-1.5 pe-8", className)} {...props} />;
}

function DialogFooter({
	className,
	showCloseButton = false,
	closeLabel,
	children,
	...props
}: React.ComponentProps<"div"> & {
	showCloseButton?: boolean;
	closeLabel?: string;
}) {
	const labels = useUiLabels();
	return (
		<div
			data-slot="dialog-footer"
			className={cn("flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end", className)}
			{...props}
		>
			{children}
			{showCloseButton && (
				<DialogPrimitive.Close render={<Button variant="secondary" />}>
					{closeLabel ?? labels.close}
				</DialogPrimitive.Close>
			)}
		</div>
	);
}

/** Use the shared small title role for task dialogs. */
function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
	return (
		<DialogPrimitive.Title data-slot="dialog-title" className={cn("type-title-s text-ink", className)} {...props} />
	);
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
	return (
		<DialogPrimitive.Description
			data-slot="dialog-description"
			className={cn("type-body text-ink-2 *:[a]:text-accent-text *:[a]:underline *:[a]:underline-offset-3", className)}
			{...props}
		/>
	);
}

export {
	Dialog,
	DialogClose,
	DialogContent,
	type DialogContentProps,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogOverlay,
	DialogPortal,
	DialogTitle,
	DialogTrigger,
};

/** Setup content shares the title inset; each logical step has the same internal rhythm. */
export function DialogSteps(props: React.ComponentProps<"ol">) {
	return <ol data-slot="dialog-steps" className="grid list-none gap-6 [&>li]:grid [&>li]:gap-3" {...props} />;
}
