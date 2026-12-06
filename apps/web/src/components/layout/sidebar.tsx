import type { ReactNode } from "react";
import { cn } from "@reactive-resume/utils/style";

/** Expanded and rail navigation share their appearance and vertical dimensions. */
export function SidebarFrame({
	rail = false,
	label,
	children,
}: {
	rail?: boolean;
	label: string;
	children: ReactNode;
}) {
	return (
		<aside
			aria-label={label}
			data-slot="app-sidebar"
			data-style-part={rail ? "sidebar" : "sidebar sidebar-width"}
			className={cn(
				"sticky top-0 z-30 flex h-[var(--lab-app-svh,100svh)] flex-col gap-1 border-e app-sidebar-appearance pb-3 [view-transition-name:app-nav]",
				rail ? "items-center" : "px-(--app-sidebar-inset)",
			)}
		>
			{children}
		</aside>
	);
}

export function sidebarItemProps(rail = false) {
	return {
		"data-style-part": "nav-item",
		className: cn(
			"flex min-h-11 items-center rounded-lg app-sidebar-link transition-[background-color,color,scale] duration-quick ease-enter",
			rail ? "relative size-11 justify-center" : "gap-2.5 sidebar-item-inset type-body active:scale-[0.97]",
		),
	};
}

export function SidebarLabel({ children }: { children: ReactNode }) {
	return (
		<span data-slot="sidebar-label" className="flex-1">
			{children}
		</span>
	);
}
