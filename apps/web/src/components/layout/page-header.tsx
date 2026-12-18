import type { DashboardWidth } from "./dashboard-width";
import type { ComponentProps, ReactNode } from "react";
import { createContext, use } from "react";
import { cn } from "@reactive-resume/utils/style";

export type DashboardScrollMode = "reading" | "workspace" | "viewport";

const DashboardScrollModeContext = createContext<DashboardScrollMode>("reading");

type DashboardPageProps = {
	density?: "default" | "compact";
	children: ReactNode;
	/** Phone application workspaces start at their own header, without a shell bar. */
	fullScreenOnMobile?: boolean;
	width?: DashboardWidth;
	/** Pages without a sidebar centre their column instead of aligning it with the shell start edge. */
	centered?: boolean;
	/** Desktop pages with fixed controls give their body the remaining viewport height. */
	scrollMode?: DashboardScrollMode;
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
	scrollMode = "reading",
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
				scrollMode === "workspace" && "lg:min-h-0 lg:flex-1",
				scrollMode === "viewport" && "flex min-h-0 flex-1 flex-col",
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
					scrollMode === "workspace" && "lg:flex lg:h-full lg:min-h-0 lg:flex-col",
					scrollMode === "viewport" && "flex min-h-0 flex-1 flex-col",
				)}
			>
				<DashboardScrollModeContext value={scrollMode}>{children}</DashboardScrollModeContext>
			</div>
		</div>
	);
}

/** A keyboard-scrollable body within the shared dashboard canvas on desktop. */
export function DashboardBodyPanel({ className, ...props }: ComponentProps<"div">) {
	const workspace = use(DashboardScrollModeContext) === "workspace";
	return (
		<div
			role="region"
			data-slot="dashboard-body-panel"
			tabIndex={workspace ? -1 : undefined}
			className={cn("min-w-0", workspace && "lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain", className)}
			{...props}
		/>
	);
}

type PageHeaderProps = {
	layout?: "default" | "record" | "workspace" | "inline";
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
	/** Keep the toolbar available while a desktop reading page scrolls. */
	stickyToolbar?: boolean | "all";
	mobileToolbarNavigation?: ReactNode;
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
	stickyToolbar,
	mobileToolbarNavigation,
	children,
}: PageHeaderProps) {
	return (
		<>
			<header
				className={
					layout === "inline"
						? "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1"
						: layout === "record"
							? "record-header grid items-start gap-3"
							: cn("flex flex-wrap items-center justify-between gap-3", layout === "workspace" && "items-start")
				}
			>
				{(layout === "record" || layout === "inline") && back && (
					<div className={cn("col-span-full", backOnlyOnMobile && "sm:hidden")}>{back}</div>
				)}
				<div
					className={cn(
						"grid min-w-0 gap-1",
						layout === "inline" && "max-sm:contents sm:flex sm:items-baseline sm:gap-3",
					)}
				>
					{layout !== "record" && layout !== "inline" && back && (
						<div className={cn("mb-2", backOnlyOnMobile && "sm:hidden")}>{back}</div>
					)}
					<h1
						className={cn(
							titleVariant === "functional" ? "type-title-functional max-sm:type-title-functional-s" : "type-title",
							(layout === "workspace" || layout === "inline") && "max-sm:type-title-s",
							layout === "inline" && "max-sm:self-center",
							"wrap-anywhere",
						)}
					>
						{title}
					</h1>
					{description && (
						<p
							className={cn("text-ink-2", "type-body", layout === "inline" && "max-sm:order-last max-sm:col-span-full")}
						>
							{description}
						</p>
					)}
				</div>
				{collectionState !== "empty" && actions && (
					<div className={cn("flex items-center gap-2", actionsFullWidthOnMobile && "max-sm:col-span-full")}>
						{actions}
					</div>
				)}
			</header>
			{collectionState !== "empty" && mobileToolbarNavigation && (
				<div className="sm:hidden">{mobileToolbarNavigation}</div>
			)}
			{collectionState !== "empty" && children && (
				<div
					data-slot="page-toolbar"
					data-sticky-toolbar={stickyToolbar || undefined}
					className={cn(
						"flex flex-wrap items-center gap-3",
						stickyToolbar === "all" && "sticky top-0 z-20 bg-bg py-2 max-sm:flex-nowrap max-sm:gap-2",
						stickyToolbar === true && "lg:sticky lg:top-0 lg:z-20 lg:bg-bg lg:py-2",
					)}
				>
					{children}
				</div>
			)}
		</>
	);
}
