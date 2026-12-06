import type { DashboardWidth } from "./dashboard-width";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@reactive-resume/utils/style";

type DashboardPageProps = {
	density?: "default" | "compact";
	children: ReactNode;
	/** Phone application workspaces start at their own header, without a shell bar. */
	fullScreenOnMobile?: boolean;
	width?: DashboardWidth;
	/** Pages without a sidebar centre their column instead of aligning it with the shell start edge. */
	centered?: boolean;
	/** Desktop pages with fixed controls give their body the remaining viewport height. */
	bounded?: boolean;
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
			data-style-part="header"
			data-width={width}
			className="shell-toolbar relative z-20 shrink-0 [scrollbar-gutter:stable_both-edges] overflow-hidden border-b border-line dashboard-inline [view-transition-name:app-header] dashboard-canvas max-lg:[scrollbar-width:none]"
		>
			<div
				data-slot="dashboard-header-content"
				data-style-part="page-width"
				className="dashboard-band dashboard-header-layout h-full w-full items-center"
			>
				<div data-slot="dashboard-header-start" className="min-w-0 max-sm:me-auto">
					{start}
				</div>
				<div data-slot="dashboard-header-search" className="min-w-0 max-sm:shrink-0">
					{search}
				</div>
				<div data-slot="dashboard-header-controls" className="flex items-center justify-end gap-1.5 max-sm:shrink-0">
					{children}
				</div>
			</div>
		</header>
	);
}

/** Center one canvas in the shell; narrower content stays at its inline start. */
export function DashboardPage({
	bounded,
	centered,
	children,
	density = "default",
	fullScreenOnMobile,
	width = "default",
}: DashboardPageProps) {
	return (
		<div
			data-slot="dashboard-page"
			data-width={width}
			className={cn(
				"dashboard-width w-full dashboard-inline type-body [view-transition-name:dashboard-body] dashboard-canvas",
				bounded && "lg:min-h-0 lg:flex-1",
			)}
		>
			<div
				data-slot="dashboard-content"
				data-style-part="page-width"
				data-width={width}
				data-align={centered ? "center" : undefined}
				className={cn(
					"dashboard-content grid w-full content-start",
					density === "compact"
						? "gap-4 py-5 sm:gap-5 sm:py-6 short-desktop:py-4"
						: "gap-6 py-8 max-sm:gap-4 max-sm:py-5",
					fullScreenOnMobile && "max-sm:pt-0",
					bounded && "lg:flex lg:h-full lg:min-h-0 lg:flex-col",
				)}
			>
				{children}
			</div>
		</div>
	);
}

/** A keyboard-scrollable body within the shared dashboard canvas on desktop. */
export function DashboardBodyPanel({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			role="region"
			data-slot="dashboard-body-panel"
			tabIndex={-1}
			className={cn("min-w-0 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain", className)}
			{...props}
		/>
	);
}

type PageHeaderProps = {
	layout?: "default" | "record" | "workspace";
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
						: cn("flex flex-wrap items-center justify-between gap-3", layout === "workspace" && "items-start")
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
							layout === "workspace" && "max-sm:type-title-s",
							"wrap-anywhere",
						)}
					>
						{title}
					</h1>
					{description && (
						<p className={cn("text-ink-2", layout === "workspace" ? "type-metadata" : "type-body")}>{description}</p>
					)}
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
