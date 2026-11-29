import type { DashboardWidth } from "./dashboard-width";
import type { ReactNode } from "react";
import { cn } from "@reactive-resume/utils/style";

type DashboardPageProps = {
	children: ReactNode;
	/** Phone application workspaces start at their own header, without a shell bar. */
	fullScreenOnMobile?: boolean;
	width?: DashboardWidth;
	/** Pages without a sidebar centre their column instead of aligning it with the shell start edge. */
	centered?: boolean;
};

/** Shell controls share the centered dashboard canvas. */
export function DashboardHeader({
	children,
	start,
	search,
	width = "default",
}: {
	children: ReactNode;
	start?: ReactNode;
	search: ReactNode;
	width?: DashboardWidth;
}) {
	return (
		<header
			data-width={width}
			className="shell-toolbar relative z-20 shrink-0 [scrollbar-gutter:stable_both-edges] overflow-hidden border-b border-line bg-surface dashboard-inline [view-transition-name:app-header] dashboard-canvas max-lg:[scrollbar-width:none]"
		>
			<div
				data-slot="dashboard-header-content"
				className="dashboard-band dashboard-header-layout h-full w-full items-center"
			>
				<div data-slot="dashboard-header-start" className="min-w-0 max-sm:me-auto">
					{start}
				</div>
				<div data-slot="dashboard-header-search" className="min-w-0">
					{search}
				</div>
				<div data-slot="dashboard-header-controls" className="flex items-center justify-end gap-1.5">
					{children}
				</div>
			</div>
		</header>
	);
}

/** Center one canvas in the shell; narrower content stays at its inline start. */
export function DashboardPage({ centered, children, fullScreenOnMobile, width = "default" }: DashboardPageProps) {
	return (
		<div
			data-slot="dashboard-page"
			data-width={width}
			className="dashboard-width w-full dashboard-inline type-body [view-transition-name:dashboard-body] dashboard-canvas"
		>
			<div
				data-slot="dashboard-content"
				data-width={width}
				data-align={centered ? "center" : undefined}
				className={cn(
					"dashboard-content grid w-full content-start gap-6 py-8 max-sm:gap-4 max-sm:py-5",
					fullScreenOnMobile && "max-sm:pt-0",
				)}
			>
				{children}
			</div>
		</div>
	);
}

type PageHeaderProps = {
	layout?: "default" | "record";
	titleVariant?: "display" | "functional";
	/** Empty collections put their actions in the empty state, without an idle toolbar. */
	collectionState?: "empty" | "populated";
	title: ReactNode;
	/** One line under the title. */
	description?: ReactNode;
	/** A small back link above the title. */
	back?: ReactNode;
	/** Keep phone-only back navigation from adding empty space on desktop. */
	backOnlyOnMobile?: boolean;
	/** Buttons on the right of the title row. */
	actions?: ReactNode;
	/** Give a group of record actions its own row on phones. */
	actionsFullWidthOnMobile?: boolean;
	/** The mobile shell already displays this page's title. */
	mobileTitleInShell?: boolean;
	/** The toolbar row under the title: navigation or view tabs first, then search, filters and sort. */
	children?: ReactNode;
};

/** The one header every dashboard page uses. Renders as siblings, so the page's own gap spaces the rows. */
export function PageHeader({
	layout = "default",
	titleVariant = "display",
	collectionState,
	title,
	description,
	back,
	backOnlyOnMobile,
	actions,
	actionsFullWidthOnMobile,
	children,
	mobileTitleInShell,
}: PageHeaderProps) {
	return (
		<>
			<header
				className={
					layout === "record"
						? "record-header grid items-start gap-3"
						: "flex flex-wrap items-center justify-between gap-3"
				}
			>
				{layout === "record" && back && (
					<div className={cn("col-span-full", backOnlyOnMobile && "sm:hidden")}>{back}</div>
				)}
				<div className={mobileTitleInShell ? "grid min-w-0 gap-1 max-sm:sr-only" : "grid min-w-0 gap-1"}>
					{layout !== "record" && back && <div className={cn("mb-2", backOnlyOnMobile && "sm:hidden")}>{back}</div>}
					<h1
						className={cn(
							titleVariant === "functional" ? "type-title-functional max-sm:type-title-functional-s" : "type-title",
							"wrap-anywhere",
						)}
					>
						{title}
					</h1>
					{description && <p className="type-body text-ink-2">{description}</p>}
				</div>
				{collectionState !== "empty" && actions && (
					<div
						className={cn(
							"flex items-center gap-2",
							mobileTitleInShell && "max-sm:w-full",
							actionsFullWidthOnMobile && "max-sm:col-span-full",
						)}
					>
						{actions}
					</div>
				)}
			</header>
			{collectionState !== "empty" && children && (
				<div data-slot="page-toolbar" className="flex flex-wrap items-center gap-3">
					{children}
				</div>
			)}
		</>
	);
}
