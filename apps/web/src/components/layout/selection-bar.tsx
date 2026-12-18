import type { ComponentProps, ReactNode } from "react";
import { Plural, useLingui } from "@lingui/react/macro";
import { createPortal } from "react-dom";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { cn } from "@reactive-resume/utils/style";

/** Shared viewport toolbar for selected dashboard records, above the mobile navigation. */
export function SelectionBar({
	count,
	label,
	onClear,
	children,
}: {
	count: number;
	label: string;
	onClear: () => void;
	children: ReactNode;
}) {
	const { t } = useLingui();
	return createPortal(
		<div
			role="toolbar"
			aria-label={label}
			aria-hidden={count === 0}
			inert={count === 0}
			className={cn(
				"fixed inset-x-0 bottom-[calc(var(--space-24)+env(safe-area-inset-bottom))] z-30 mx-auto flex w-fit max-w-[calc(100vw-var(--space-32))] flex-wrap items-center justify-center gap-1 rounded-xl border border-line bg-raised p-1.5 shadow-e3 transition-[opacity,translate] duration-standard ease-enter max-sm:bottom-[calc(var(--space-64)+var(--space-16)+env(safe-area-inset-bottom))]",
				count === 0 && "pointer-events-none translate-y-2 opacity-0",
			)}
		>
			<span className="px-2 type-label whitespace-nowrap max-sm:px-0" aria-live="polite">
				<Plural value={count} one="# selected" other="# selected" />
			</span>
			{children}
			<IconButton icon="x" size="icon-sm" label={t`Clear selection`} className="text-ink-2" onClick={onClear} />
		</div>,
		document.body,
	);
}

export function SelectionBarAction({
	icon,
	tone,
	className,
	children,
	...props
}: Omit<ComponentProps<typeof Button>, "size" | "variant"> & {
	icon: ComponentProps<typeof Icon>["name"];
	tone?: "danger";
}) {
	return (
		<Button
			{...props}
			variant="ghost"
			size="sm"
			className={cn(tone === "danger" && "text-danger-text hover:bg-danger-soft", className)}
		>
			<Icon name={icon} />
			<span className="max-sm:sr-only">{children}</span>
		</Button>
	);
}
