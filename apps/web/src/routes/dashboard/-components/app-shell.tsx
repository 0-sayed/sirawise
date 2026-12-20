import type { DashboardScrollMode } from "@/components/layout/page-header";
import type { IconName } from "@reactive-resume/ui/components/icon";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { Link, useMatchRoute, useRouteContext, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { careerCompleteness } from "@reactive-resume/schema/career-completeness";
import { SidebarCountBadge } from "@reactive-resume/ui/components/badge";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { ProgressRing } from "@reactive-resume/ui/components/progress-ring";
import { useSkeletonLoading } from "@reactive-resume/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@reactive-resume/ui/components/tooltip";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { cn } from "@reactive-resume/utils/style";
import { dashboardWidth } from "@/components/layout/dashboard-width";
import { MobileTabIndicator } from "@/components/layout/mobile-tab-indicator";
import { DashboardHeader, DashboardPage } from "@/components/layout/page-header";
import { SidebarFrame, SidebarLabel, sidebarItemProps } from "@/components/layout/sidebar";
import { QuerySkeleton } from "@/components/query-skeleton";
import { BrandIcon } from "@/components/ui/brand-icon";
import { useDialogStore } from "@/dialogs/store";
import { applicationsListQueryOptions } from "@/features/applications/queries";
import { GuestBanner } from "@/features/auth/components/guest-banner";
import { CommandPaletteTrigger } from "@/features/command-palette/trigger";
import { useUiLocale } from "@/features/locale/provider";
import { LocaleSwitch } from "@/features/locale/switch";
import { dashboardNavigation, trashNavigation, usersNavigation } from "@/features/navigation";
import { usePersonalToolAvailable } from "@/features/personal-tools/availability";
import { isEditableElementFocused } from "@/features/resume/builder/draft";
import { ThemeToggleButton } from "@/features/theme/toggle-button";
import { useUserInsightsAccess } from "@/features/user-insights/access";
import { HeaderAccountMenu } from "@/features/user/dropdown-menu";
import { useSidebarPreference } from "@/hooks/use-sidebar-preference";
import { orpc } from "@/libs/orpc/client";

type NavItem = {
	to:
		| "/dashboard"
		| "/dashboard/applications"
		| "/dashboard/career/information"
		| "/dashboard/trash"
		| "/dashboard/users"
		| "/dashboard/settings";
	icon: IconName;
	label: string;
	count?: number;
	completeness?: number;
	countLoading?: boolean;
};

function useNavItems() {
	const { i18n } = useLingui();
	const canSeeUsers = useUserInsightsAccess();
	const { data: master } = useQuery({ ...orpc.career.master.read.queryOptions({ input: {} }), staleTime: 60_000 });
	const { data: counts } = useQuery(orpc.documents.counts.queryOptions());
	const applicationsEnabled = usePersonalToolAvailable("applications");
	const { data: applications } = useQuery({ ...applicationsListQueryOptions(), enabled: applicationsEnabled });
	const item = (destination: (typeof dashboardNavigation)[number]): NavItem => ({
		to: destination.to,
		icon: destination.icon,
		label: i18n._(destination.label),
		...(destination.key === "career" && master ? { completeness: careerCompleteness(master).percentage } : {}),
		...(destination.key === "documents"
			? counts
				? { count: counts.resume + counts.letter }
				: { countLoading: true }
			: {}),
		...(destination.key === "applications"
			? applications
				? { count: applications.filter((application) => application.status !== "closed").length }
				: { countLoading: true }
			: {}),
		...(destination.key === "trash" && counts?.trash ? { count: counts.trash } : {}),
	});
	return {
		items: dashboardNavigation
			.filter(
				(destination) => destination.key !== "trash" && (destination.key !== "applications" || applicationsEnabled),
			)
			.map(item)
			.concat(
				canSeeUsers
					? [{ to: usersNavigation.to, icon: usersNavigation.icon, label: i18n._(usersNavigation.label) }]
					: [],
			),
		trash: item(trashNavigation),
	};
}

function useIsCurrent() {
	const matchRoute = useMatchRoute();
	const reviewingImport = Boolean(matchRoute({ to: "/dashboard/import/$flowId" }));
	return (to: NavItem["to"]) =>
		Boolean(matchRoute({ to, fuzzy: to !== "/dashboard" })) || (to === "/dashboard" && reviewingImport);
}

/**
 * The app shell for Documents, Trash, Applications and Settings: a collapsible 236px sidebar at ≥1024, an icon rail at
 * 640–1023 and a bottom tab bar below 640. An application's tabbed workspace is full screen on phones, with its own back
 * link and action bar. The default detail page retains the shared header and tab bar. N opens New anywhere outside a field.
 */
type AppShellProps = { children: ReactNode; contentLabel?: string | undefined };

export function AppShell({ children, contentLabel }: AppShellProps) {
	const breakpoint = useBreakpoint();
	const applicationsEnabled = usePersonalToolAvailable("applications");
	const { session } = useRouteContext({ from: "__root__" });
	if (!session) throw new Error("AppShell requires an authenticated session");
	const { collapsed, toggle } = useSidebarPreference(session.user.id);
	const desktop = breakpoint === "desktop" || breakpoint === "wide";
	const rail = breakpoint === "tablet" || (desktop && collapsed);
	const openDialog = useDialogStore((state) => state.openDialog);
	const matchRoute = useMatchRoute();
	const accountCurrent = Boolean(
		matchRoute({ to: "/dashboard/settings", fuzzy: true }) ||
		matchRoute({ to: "/help" }) ||
		(breakpoint === "mobile" && matchRoute({ to: "/dashboard/users" })),
	);
	const welcome = Boolean(matchRoute({ to: "/dashboard/welcome" }));
	const careerInformation = Boolean(matchRoute({ to: "/dashboard/career/information" }));
	// Pending navigation changes the URL before the currently rendered shell unmounts.
	const { pageWidth, scrollMode } = useRouterState({
		select: (state) => {
			const match = state.matches.at(-1);
			const pathname = (match?.pathname ?? state.location.pathname).replace(/\/$/u, "");
			const view = match?.search?.view;
			const importReview = pathname.startsWith("/dashboard/import/");
			const workspace =
				(pathname === "/dashboard/applications" && view === "board") ||
				pathname === "/dashboard/career/coach" ||
				pathname.startsWith("/dashboard/career/coach/");
			return {
				pageWidth: pathname === "/help" ? ("wide" as const) : dashboardWidth(pathname),
				scrollMode: importReview ? ("viewport" as const) : workspace ? ("workspace" as const) : ("reading" as const),
			};
		},
	});
	const documents = Boolean(matchRoute({ to: "/dashboard", fuzzy: false }));
	const applicationMatch = matchRoute({ to: "/dashboard/applications/$applicationId/{-$tab}", fuzzy: true });
	const mobileWorkspace = breakpoint === "mobile" && Boolean(applicationMatch && applicationMatch.tab);
	const tabs = breakpoint === "mobile" && !mobileWorkspace;

	useHotkey("N", () => {
		if (isEditableElementFocused() || useDialogStore.getState().open) return;
		openDialog("document.new", undefined);
	});
	useHotkey("Mod+B", () => {
		if (!desktop || isEditableElementFocused() || useDialogStore.getState().open) return;
		toggle();
	});
	if (welcome)
		return (
			<div className="flex h-[var(--lab-app-svh,100svh)] min-h-0 flex-col overflow-hidden bg-bg">
				<header
					data-style-part="header"
					className="flex h-16 shrink-0 items-center justify-between border-b border-line previewable-header dashboard-inline lg:h-18"
				>
					<BrandIcon variant="logo" />
					<div className="flex items-center gap-2">
						<LocaleSwitch />
						<ThemeToggleButton size="header-icon" />
						<HeaderAccountMenu />
					</div>
				</header>
				<DashboardScrollPanel contentLabel={contentLabel}>
					<DashboardPage centered width="form">
						{children}
					</DashboardPage>
				</DashboardScrollPanel>
			</div>
		);

	return (
		<div
			data-style-part="page"
			style={{ "--app-mobile-nav-columns": applicationsEnabled ? 4 : 3 } as CSSProperties}
			className={cn(
				"dashboard-shell grid h-[var(--lab-app-svh,100svh)] min-h-0 overflow-hidden bg-bg",
				breakpoint === "mobile"
					? tabs
						? "grid-rows-[minmax(0,1fr)_auto]"
						: ""
					: rail
						? "grid-cols-[var(--app-rail)_minmax(0,1fr)]"
						: "grid-cols-[var(--lab-sidebar-width,var(--app-sidebar))_minmax(0,1fr)]",
			)}
		>
			<a
				href="#main-content"
				className="sr-only rounded-md bg-raised px-4 py-2 type-body focus:not-sr-only focus:absolute focus:inset-s-2 focus:top-2 focus:z-[100]"
			>
				<Trans>Skip to main content</Trans>
			</a>
			{breakpoint !== "mobile" && (rail ? <Rail toggle={desktop ? toggle : undefined} /> : <Sidebar toggle={toggle} />)}
			<div className="flex min-h-0 min-w-0 flex-col">
				{!mobileWorkspace && (
					<DashboardHeader
						width={pageWidth}
						search={<CommandPaletteTrigger compact={breakpoint === "mobile"} />}
						start={
							breakpoint === "mobile" && documents ? (
								<Link to="/" className="inline-flex min-h-11 items-center">
									<BrandIcon variant="logo" />
								</Link>
							) : breakpoint === "mobile" && careerInformation ? (
								<span className="mobile-brand-slot">
									<BrandIcon variant="icon" alt="" />
								</span>
							) : null
						}
					>
						<LocaleSwitch />
						<div
							className={
								breakpoint === "mobile" && (documents || careerInformation) ? "hidden" : "contents sm:max-md:hidden"
							}
						>
							<ThemeToggleButton size="header-icon" />
						</div>
						<HeaderAccountMenu current={accountCurrent} showUsers={breakpoint === "mobile"} />
					</DashboardHeader>
				)}
				<DashboardScrollPanel contentLabel={contentLabel} scrollMode={scrollMode}>
					<GuestBanner />
					<DashboardPage
						width={pageWidth}
						scrollMode={scrollMode}
						fullScreenOnMobile={mobileWorkspace}
						density={documents ? "compact" : "default"}
					>
						{children}
					</DashboardPage>
				</DashboardScrollPanel>
			</div>
			{tabs && <MobileTabs />}
		</div>
	);
}

function DashboardScrollPanel({
	children,
	contentLabel,
	scrollMode = "reading",
}: AppShellProps & { scrollMode?: DashboardScrollMode }) {
	return (
		<main
			id="main-content"
			data-slot="dashboard-scroll-panel"
			data-scroll-mode={scrollMode}
			aria-label={contentLabel}
			tabIndex={-1}
			className={cn(
				"min-h-0 min-w-0 flex-1 overscroll-contain max-lg:[scrollbar-width:none]",
				scrollMode === "viewport"
					? "flex flex-col overflow-hidden"
					: "[scrollbar-gutter:stable_both-edges] overflow-y-auto",
				// Keep browser focus jumps clear of a sticky toolbar, including when its controls wrap.
				"lg:has-data-sticky-toolbar:scroll-pt-32 xl:has-data-sticky-toolbar:scroll-pt-20",
				scrollMode === "workspace" && "lg:flex lg:flex-col",
			)}
		>
			{children}
		</main>
	);
}

function SidebarToggle({ collapsed, toggle }: { collapsed: boolean; toggle: () => void }) {
	const { t } = useLingui();
	const label = collapsed ? t`Expand sidebar` : t`Collapse sidebar`;
	return (
		<IconButton
			data-slot="sidebar-toggle"
			icon={collapsed ? "sidebar-simple" : "sidebar"}
			label={label}
			shortcut="Mod+B"
			size="icon-lg"
			variant="quiet"
			className="app-sidebar-toggle"
			aria-expanded={!collapsed}
			onClick={toggle}
		/>
	);
}

function NewCvAction({ rail = false }: { rail?: boolean }) {
	const { t } = useLingui();
	const { locale } = useUiLocale();
	const label = t({ message: "New CV", context: "editor.navigation.newCv" });
	const action = (
		<Link
			to="/cv/start"
			search={{ locale, cvIntent: "create" }}
			aria-label={label}
			className={buttonVariants({
				size: rail ? "icon-lg" : "toolbar",
				variant: "control",
				className: rail ? undefined : "w-full",
			})}
		>
			<Icon name="file-plus" />
			{!rail && label}
		</Link>
	);
	return rail ? (
		<Tooltip>
			<TooltipTrigger render={action} />
			<TooltipContent side="inline-end">{label}</TooltipContent>
		</Tooltip>
	) : (
		action
	);
}

function Sidebar({ toggle }: { toggle: () => void }) {
	const { t } = useLingui();
	const { items, trash } = useNavItems();
	const isCurrent = useIsCurrent();
	return (
		<SidebarFrame label={t`App navigation`}>
			<div className="shell-brand-row justify-between gap-2">
				<Link to="/" className="flex min-w-0 items-center">
					<BrandIcon variant="logo" />
				</Link>
				<SidebarToggle collapsed={false} toggle={toggle} />
			</div>
			<div className="py-3">
				<NewCvAction />
			</div>
			<nav aria-label={t`App`} className="grid gap-0.5">
				{items.map((item) => (
					<NavLink key={item.to} item={item} current={isCurrent(item.to)} />
				))}
				<div className="my-2 border-t border-line" />
				<NavLink item={trash} current={isCurrent(trash.to)} />
			</nav>
		</SidebarFrame>
	);
}

function NavLink({ item, current, rail = false }: { item: NavItem; current: boolean; rail?: boolean }) {
	const { t } = useLingui();
	const loading = useSkeletonLoading(Boolean(item.countLoading));
	const count = item.count ?? 0;
	const label = item.label;
	const total = String(count);
	const accessibleName =
		item.completeness !== undefined
			? `${label} (${item.completeness}%)`
			: count > 0 && !item.countLoading
				? t`${label}, ${plural(count, { one: `${total} item`, other: `${total} items` })}`
				: label;
	const link = (
		<Link
			to={item.to}
			activeOptions={{ exact: item.to === "/dashboard", includeSearch: false }}
			aria-label={accessibleName}
			aria-current={current ? "page" : undefined}
			{...sidebarItemProps(rail)}
		>
			{item.completeness !== undefined ? (
				<ProgressRing value={item.completeness} label={t`Career record completeness`} compact>
					{rail ? <Icon name={item.icon} className="size-(--app-nav-icon)" /> : null}
				</ProgressRing>
			) : (
				<Icon name={item.icon} className="size-(--app-nav-icon)" />
			)}
			{!rail && <SidebarLabel>{label}</SidebarLabel>}
			{loading.pending || item.countLoading ? (
				!rail && <QuerySkeleton shape="badge" label={<Trans>Loading the total</Trans>} />
			) : (
				<SidebarCountBadge
					variant={item.to === "/dashboard/trash" ? "neutral" : "accent"}
					count={count}
					current={current}
					rail={rail}
				/>
			)}
		</Link>
	);
	return rail ? (
		<Tooltip>
			<TooltipTrigger render={link} />
			<TooltipContent side="inline-end">{accessibleName}</TooltipContent>
		</Tooltip>
	) : (
		link
	);
}

/** Tablets and collapsed desktops share the same destinations, sizes and label tooltips. */
function Rail({ toggle }: { toggle?: (() => void) | undefined }) {
	const { t } = useLingui();
	const { items, trash } = useNavItems();
	const isCurrent = useIsCurrent();
	return (
		<SidebarFrame rail label={t`App navigation`}>
			<div className="relative shell-brand-row w-full justify-center">
				<Link
					to="/"
					aria-label={t({ message: "Sirawise", context: "common.brand.name" })}
					className="grid size-11 place-items-center"
				>
					<BrandIcon variant="icon" alt="" className="size-6" />
				</Link>
				{toggle && (
					<div className="absolute inset-y-0 inset-s-full z-30 ms-2 flex items-center">
						<SidebarToggle collapsed toggle={toggle} />
					</div>
				)}
			</div>
			<div className="py-3">
				<NewCvAction rail />
			</div>
			<nav aria-label={t`App`} className="grid gap-0.5">
				{items.map((item) => (
					<NavLink rail key={item.to} item={item} current={isCurrent(item.to)} />
				))}
				<div className="my-2 border-t border-line" />
				<NavLink rail item={trash} current={isCurrent(trash.to)} />
			</nav>
		</SidebarFrame>
	);
}

/** Phones keep the bottom-tab pattern, including Trash. */
function MobileTabs() {
	const { data: master } = useQuery({ ...orpc.career.master.read.queryOptions({ input: {} }), staleTime: 60_000 });
	const applicationsEnabled = usePersonalToolAvailable("applications");
	const { t, i18n } = useLingui();
	const ref = useRef<HTMLElement>(null);
	useEffect(() => {
		const nav = ref.current;
		if (!nav) return;
		const update = () =>
			document.documentElement.style.setProperty("--app-bottom-inset", `${nav.getBoundingClientRect().height}px`);
		update();
		const observer = new ResizeObserver(update);
		observer.observe(nav);
		return () => {
			observer.disconnect();
			document.documentElement.style.removeProperty("--app-bottom-inset");
		};
	}, []);
	const isCurrent = useIsCurrent();

	const tab = (icon: IconName, label: string, current: boolean, career = false) => (
		<>
			<span className="relative flex h-7 w-14 items-center justify-center">
				{current && <MobileTabIndicator pill />}
				{career && master ? (
					<ProgressRing value={careerCompleteness(master).percentage} label={t`Career record completeness`} compact />
				) : (
					<Icon name={icon} size={24} className={cn("relative", current && "text-accent-text")} />
				)}
			</span>
			<span
				className={cn("mobile-nav-label type-mobile-nav", current ? "font-semibold text-accent-text" : "text-ink-2")}
			>
				{label}
			</span>
		</>
	);

	return (
		<nav
			aria-label={t`App`}
			ref={ref}
			data-slot="app-bottom-nav"
			className="sticky bottom-0 z-30 grid grid-cols-[repeat(var(--app-mobile-nav-columns),minmax(0,1fr))] border-t border-line bg-chrome pb-[env(safe-area-inset-bottom)] mobile-nav-outline [view-transition-name:app-nav]"
		>
			{dashboardNavigation
				.filter((item) => item.key !== "applications" || applicationsEnabled)
				.map((item) => (
					<Link
						key={item.key}
						to={item.to}
						activeOptions={{ exact: item.to === "/dashboard", includeSearch: false }}
						aria-current={isCurrent(item.to) ? "page" : undefined}
						viewTransition={false}
						className={cn(
							"relative flex min-h-16 flex-col items-center justify-start gap-0.5 py-2",
							item.key !== "trash" && "transition-[scale] duration-quick ease-enter active:scale-[0.97]",
						)}
					>
						{tab(item.icon, i18n._(item.mobileLabel), isCurrent(item.to), item.key === "career")}
					</Link>
				))}
		</nav>
	);
}
