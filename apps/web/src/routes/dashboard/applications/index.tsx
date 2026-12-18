import type { Application } from "@/features/applications/types";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, stripSearchParams, useNavigate, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import z from "zod";
import { Alert, AlertActions, AlertDescription, AlertTitle } from "@reactive-resume/ui/components/alert";
import { Button } from "@reactive-resume/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@reactive-resume/ui/components/dropdown-menu";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@reactive-resume/ui/components/input-group";
import { Label } from "@reactive-resume/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@reactive-resume/ui/components/popover";
import { useSkeletonLoading } from "@reactive-resume/ui/components/skeleton";
import { Skeleton } from "@reactive-resume/ui/components/skeleton";
import { SkeletonContent } from "@reactive-resume/ui/components/skeleton-content";
import { Switch } from "@reactive-resume/ui/components/switch";
import { Tabs, TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { cn } from "@reactive-resume/utils/style";
import { PageFailureCard } from "@/components/layout/error-screen";
import { DashboardBodyPanel, PageHeader } from "@/components/layout/page-header";
import { QuerySkeleton } from "@/components/query-skeleton";
import { AddApplicationDialog } from "@/features/applications/components/add-application-dialog";
import { ApplicationBoard } from "@/features/applications/components/board";
import { ApplicationCalendar, ApplicationCalendarSkeleton } from "@/features/applications/components/calendar-view";
import { ExportApplicationsSheet } from "@/features/applications/components/export-applications-sheet";
import { ImportApplicationsSheet } from "@/features/applications/components/import-applications-sheet";
import { ApplicationInsights, InsightsSkeleton } from "@/features/applications/components/insights-view";
import {
	ApplicationGroupToggle,
	useApplicationGroupCollapse,
} from "@/features/applications/components/list-group-collapse";
import { ApplicationList } from "@/features/applications/components/list-view";
import { getNextStep } from "@/features/applications/next-step";
import { applicationsListQueryOptions } from "@/features/applications/queries";
import { isPersonalToolAvailable } from "@/features/personal-tools/availability";
import { storageKey as registeredStorageKey, browserStorage } from "@/libs/browser-storage";
import { PAGE_ENTER_CLASS } from "@/libs/motion";
import { ENTER_CLASS } from "@/libs/motion";

const VIEWS = ["list", "board", "insights", "calendar"] as const;
type View = (typeof VIEWS)[number];

const searchSchema = z.object({
	q: z.string().default("").catch(""),
	view: z.enum(VIEWS).default("list").catch("list"),
	closed: z.boolean().default(false).catch(false),
	// Deep links: open Add, or one application.
	create: z.boolean().default(false).catch(false),
	applicationId: z.string().optional().catch(undefined),
});
type Search = z.output<typeof searchSchema>;
const defaultSearch: Search = { q: "", view: "list", closed: false, create: false };

export const Route = createFileRoute("/dashboard/applications/")({
	beforeLoad: ({ context, search }) => {
		if (!isPersonalToolAvailable(context.flags.personalToolsAvailability, "applications"))
			throw redirect({ to: "/dashboard", replace: true });
		if (search.applicationId)
			throw redirect({
				to: "/dashboard/applications/$applicationId/{-$tab}",
				params: { applicationId: search.applicationId },
				replace: true,
			});
	},
	component: RouteComponent,
	validateSearch: searchSchema,
	search: { middlewares: [stripSearchParams(defaultSearch)] },
});

/** Search reads role, company, location, contacts and tags. */
function matches(application: Application, query: string) {
	if (!query) return true;
	const haystack = [
		application.role,
		application.company,
		application.location ?? "",
		...application.contacts.map((contact) => contact.name),
		...application.tags,
	]
		.join(" ")
		.toLowerCase();
	return haystack.includes(query);
}

function RouteComponent() {
	const groupCollapse = useApplicationGroupCollapse();
	const { q, view, closed, create } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	// Typing filters at once; the URL only seeds the search.
	const [query, setQuery] = useState(q);
	const [adding, setAdding] = useState(false);
	const [importing, setImporting] = useState(false);
	const [exporting, setExporting] = useState(false);
	// Views animate in only after a switch, never on the page's first render.
	const [viewSwitched, setViewSwitched] = useState(false);

	const { data: applications, isPending, isError, isFetching, refetch } = useQuery(applicationsListQueryOptions());
	const setSearch = (patch: Partial<Search>) =>
		void navigate({ resetScroll: false, search: (prev: Search) => ({ ...prev, ...patch }) });
	const openApplication = (id: string) =>
		void navigate({ to: "/dashboard/applications/$applicationId/{-$tab}", params: { applicationId: id } });

	useEffect(() => {
		if (!create) return;
		// oxlint-disable-next-line react/set-state-in-effect -- takes the one-shot ?create flag from the address, then clears it
		setAdding(true);
		void navigate({ replace: true, resetScroll: false, search: (prev: Search) => ({ ...prev, create: false }) });
	}, [create, navigate]);

	const text = query.trim().toLowerCase();
	const filtered = (applications ?? []).filter((application) => matches(application, text));
	// The board needs room to drag: phones get the list instead.
	const shown: View = view;
	const compactToolbar = shown === "list" || shown === "calendar";
	const loading = useSkeletonLoading(isPending);
	const empty = !loading.pending && !!applications && applications.length === 0;
	const noMatches = shown !== "insights" && !!applications && !empty && text && filtered.length === 0;

	const visibleGroupStatuses =
		compactToolbar && !loading.pending && !isError
			? filtered.filter(({ status }) => closed || status !== "closed").map(({ status }) => status)
			: [];

	const viewTabs = (
		<Tabs
			className="max-w-full min-w-0 overflow-x-auto"
			value={shown}
			onValueChange={(value) => {
				setViewSwitched(true);
				setSearch({ view: value as View });
			}}
		>
			<TabsList variant="track" size="toolbar" aria-label={t`View`}>
				<TabsTrigger value="list">
					<Icon name="rows" size={18} />
					<Trans>List</Trans>
				</TabsTrigger>
				<TabsTrigger value="board">
					<Icon name="kanban" size={18} />
					<Trans>Board</Trans>
				</TabsTrigger>
				<TabsTrigger value="insights">
					<Icon name="chart-line-up" size={18} />
					<Trans>Insights</Trans>
				</TabsTrigger>
				<TabsTrigger value="calendar">
					<Icon name="calendar-dots" size={18} />
					<Trans>Calendar</Trans>
				</TabsTrigger>
			</TabsList>
		</Tabs>
	);
	return (
		<div className="contents">
			<PageHeader
				collectionState={empty ? "empty" : "populated"}
				stickyToolbar={compactToolbar && "all"}
				mobileToolbarNavigation={compactToolbar ? viewTabs : undefined}
				title={<Trans>Applications</Trans>}
				actions={
					<>
						<DropdownMenu>
							<DropdownMenuTrigger
								render={<Button size="compact" variant="ghost" aria-label={t`Import or export CSV`} />}
							>
								CSV <Icon name="caret-down" />
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem onClick={() => setImporting(true)}>
									<Trans>Import from CSV</Trans>
								</DropdownMenuItem>
								<DropdownMenuItem disabled={empty || !applications} onClick={() => setExporting(true)}>
									<Trans>Export to CSV</Trans>
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
						<Button size="toolbar" onClick={() => setAdding(true)}>
							<Icon name="plus" />
							<Trans>Save job</Trans>
						</Button>
					</>
				}
			>
				{!(isError && !applications) && !empty && (
					<>
						<div className={cn("min-w-0", compactToolbar && "max-sm:hidden")}>{viewTabs}</div>

						<InputGroup
							className={cn(
								"flex-1",
								compactToolbar ? "min-w-0 sm:min-w-40" : "min-w-40 max-sm:order-last max-sm:basis-full",
							)}
						>
							<InputGroupAddon>
								<Icon name="magnifying-glass" size={18} />
							</InputGroupAddon>
							<InputGroupInput
								type="search"
								aria-label={t`Search applications`}
								placeholder={t`Search applications`}
								value={query}
								onChange={(event) => setQuery(event.target.value)}
							/>
						</InputGroup>

						<div className={cn("contents", compactToolbar && "max-sm:hidden")}>
							{shown !== "insights" && (
								<Label className="flex items-center gap-2 type-body">
									<Switch checked={closed} onCheckedChange={(closed) => setSearch({ closed })} />
									<Trans>Show closed</Trans>
								</Label>
							)}
							{compactToolbar && (
								<div inert={shown !== "list"} className={shown !== "list" ? "invisible max-sm:hidden" : undefined}>
									<ApplicationGroupToggle state={groupCollapse} statuses={visibleGroupStatuses} />
								</div>
							)}
						</div>
						{compactToolbar && (
							<Popover>
								<PopoverTrigger
									render={
										<Button variant="secondary" size="toolbar-icon" aria-label={t`Filters`} className="sm:hidden" />
									}
								>
									<Icon name="funnel" />
								</PopoverTrigger>
								<PopoverContent align="end" className="grid gap-3">
									<Label className="flex items-center gap-2 type-body">
										<Switch checked={closed} onCheckedChange={(closed) => setSearch({ closed })} />
										<Trans>Show closed</Trans>
									</Label>
									{shown === "list" && <ApplicationGroupToggle state={groupCollapse} statuses={visibleGroupStatuses} />}
								</PopoverContent>
							</Popover>
						)}
					</>
				)}
			</PageHeader>

			<DashboardBodyPanel aria-label={t`Applications`} className="grid content-start gap-6 max-sm:gap-4">
				{applications && <FollowUpNudge applications={applications} onOpen={openApplication} />}

				{isError && !applications && (
					<PageFailureCard
						title={<Trans>Couldn’t load applications</Trans>}
						description={<Trans>Please try again.</Trans>}
					>
						<Button loading={isFetching} onClick={() => void refetch()}>
							<Trans>Try again</Trans>
						</Button>
						<Button variant="secondary" nativeButton={false} render={<Link to="/dashboard" />}>
							<Trans>Back to my documents</Trans>
						</Button>
					</PageFailureCard>
				)}
				{isError && applications && (
					<Alert role="alert" variant={applications ? "warn" : "error"}>
						<Icon name="warning" />
						<AlertTitle>
							<Trans>Couldn't load applications. Try again.</Trans>
						</AlertTitle>
						<AlertDescription>
							<Trans>Check your connection and try again.</Trans>
						</AlertDescription>
						<AlertActions>
							<Button variant="secondary" disabled={isFetching} onClick={() => void refetch()}>
								<Trans>Retry</Trans>
							</Button>
						</AlertActions>
					</Alert>
				)}

				{isError && !applications ? null : empty && shown !== "insights" ? (
					<FirstApplication onAdd={() => setAdding(true)} onImport={() => setImporting(true)} />
				) : (
					<>
						{loading.pending ? (
							<QuerySkeleton fallback={<ViewSkeleton view={shown} />} />
						) : noMatches ? (
							<EmptyState
								icon="magnifying-glass"
								title={<Trans>No applications match “{query.trim()}”.</Trans>}
								actions={
									<Button variant="secondary" onClick={() => setQuery("")}>
										<Trans>Clear search</Trans>
									</Button>
								}
							/>
						) : (
							<div
								key={shown}
								className={cn(
									viewSwitched
										? PAGE_ENTER_CLASS
										: // The list fades in on its first appearance, after its skeleton.
											shown === "list" && "transition-opacity duration-standard ease-enter starting:opacity-0",
								)}
							>
								{shown === "list" && (
									<ApplicationList
										collapseState={groupCollapse}
										applications={filtered}
										showClosed={closed}
										onOpen={(application) => openApplication(application.id)}
									/>
								)}
								{shown === "board" && (
									<div className="min-w-0">
										<ApplicationBoard
											applications={filtered}
											showClosed={closed}
											onOpen={(application) => openApplication(application.id)}
										/>
									</div>
								)}
								{shown === "insights" && (
									<ApplicationInsights
										applications={applications ?? []}
										firstActions={
											<FirstApplicationActions onAdd={() => setAdding(true)} onImport={() => setImporting(true)} />
										}
									/>
								)}
								{shown === "calendar" && (
									<ApplicationCalendar
										applications={filtered.filter((application) => closed || application.status !== "closed")}
										allApplications={applications ?? []}
										onOpen={(application) => openApplication(application.id)}
									/>
								)}
							</div>
						)}
					</>
				)}
			</DashboardBodyPanel>

			<AddApplicationDialog open={adding} onOpenChange={setAdding} onAdded={openApplication} />
			<ImportApplicationsSheet open={importing} onOpenChange={setImporting} />
			<ExportApplicationsSheet
				open={exporting}
				onOpenChange={setExporting}
				applications={applications ?? []}
				filtered={filtered.filter((application) => closed || application.status !== "closed")}
			/>
		</div>
	);
}

const NUDGE_STORAGE_KEY = registeredStorageKey("followUpDismissed");

function readDismissed(): string[] {
	try {
		return JSON.parse(browserStorage.local.getItem(NUDGE_STORAGE_KEY) ?? "[]") as string[];
	} catch {
		return [];
	}
}

/**
 * The follow-up nudge: the application waiting longest without a reply (10+ days since applying). Dismissing it is
 * remembered on this device; it doesn't come back for that application.
 */
function FollowUpNudge({ applications, onOpen }: { applications: Application[]; onOpen: (id: string) => void }) {
	const [dismissed, setDismissed] = useState(readDismissed);

	const dismissedIds = new Set(dismissed);
	const waiting = applications
		.filter((application) => !dismissedIds.has(application.id))
		.flatMap((application) => {
			const step = getNextStep(application);
			return step.kind === "no-reply" ? [{ application, days: step.days }] : [];
		})
		.sort((a, b) => b.days - a.days)[0];
	if (!waiting) return null;

	const dismiss = () => {
		const next = [...dismissed, waiting.application.id].slice(-200);
		setDismissed(next);
		try {
			browserStorage.local.setItem(NUDGE_STORAGE_KEY, JSON.stringify(next));
		} catch {
			// Without storage the nudge is dismissed for this visit only.
		}
	};

	const { company } = waiting.application;
	const { days } = waiting;

	return (
		<div
			key={waiting.application.id}
			role="status"
			className={cn(
				ENTER_CLASS,
				"flex flex-wrap items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 type-body text-warn-text",
			)}
		>
			<Icon name="clock" size={20} />
			<span className="min-w-0 flex-1">
				<Trans>
					{company}: no reply for {days} days. A short follow-up is usually fine now.
				</Trans>
			</span>
			<Button size="sm" variant="secondary" onClick={() => onOpen(waiting.application.id)}>
				<Trans>Open</Trans>
			</Button>
			<IconButton
				size="icon-sm"
				label={t`Dismiss`}
				onClick={dismiss}
				className="text-warn-text"
				icon="x"
				iconSize={18}
			/>
		</div>
	);
}

function FirstApplication({ onAdd, onImport }: { onAdd: () => void; onImport: () => void }) {
	return (
		<EmptyState
			className={PAGE_ENTER_CLASS}
			icon="briefcase"
			title={<Trans>Track your first job</Trans>}
			description={
				<Trans>Paste a job link. We'll save the posting so Check, the assistant and your letter can use it.</Trans>
			}
			actions={<FirstApplicationActions onAdd={onAdd} onImport={onImport} />}
		/>
	);
}

function FirstApplicationActions({ onAdd, onImport }: { onAdd: () => void; onImport: () => void }) {
	return (
		<>
			<Button onClick={onAdd}>
				<Icon name="plus" />
				<Trans>Save job</Trans>
			</Button>
			<Button variant="secondary" onClick={onImport}>
				<Trans>Import from CSV</Trans>
			</Button>
		</>
	);
}

/** Each view's shape while applications load, so the first rows land where the placeholders were. */
function ViewSkeleton({ view }: { view: View }) {
	if (view === "insights") return <InsightsSkeleton />;
	if (view === "calendar") return <ApplicationCalendarSkeleton />;
	if (view === "list")
		return (
			<div className="grid gap-2 pt-10">
				{Array.from({ length: 6 }, (_, index) => (
					<Skeleton key={index} className="h-13" />
				))}
			</div>
		);
	return <SkeletonContent shape="board" count={5} />;
}
