import type { DocumentSort, DocumentSummary, DocumentTypeFilter } from "./filter";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { CollectionGrid } from "@reactive-resume/ui/components/collection-grid";
import { DataTable } from "@reactive-resume/ui/components/data-table";
import { documentCardLayout } from "@reactive-resume/ui/components/document-card-layout";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@reactive-resume/ui/components/dropdown-menu";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@reactive-resume/ui/components/input-group";
import { Kbd } from "@reactive-resume/ui/components/kbd";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { useSkeletonLoading } from "@reactive-resume/ui/components/skeleton";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { cn } from "@reactive-resume/utils/style";
import { useDocumentsCopy } from "./copy.generated";
import { CvEntryActions } from "./cv-entry-actions";
import { LinkApplicationDialog, TagsDialog, useBatchActions } from "./document-actions";
import { DocumentCard, DocumentRow, WorkspaceDocumentCard } from "./document-card";
import { collectTagCounts, collectTags, filterDocuments } from "./filter";
import { LibraryError } from "./library-error";
import { useStartDocument } from "./new-document-dialog";
import { FeatureBetaBadge } from "@/components/feature-beta-badge";
import { PageHeader } from "@/components/layout/page-header";
import { SelectionBar as FloatingSelectionBar } from "@/components/layout/selection-bar";
import { QuerySkeleton } from "@/components/query-skeleton";
import { useDialogStore } from "@/dialogs/store";
import { useUiLocale } from "@/features/locale/provider";
import { usePersonalToolAvailable } from "@/features/personal-tools/availability";
import { isEditableElementFocused } from "@/features/resume/builder/draft";
import { storageKey as registeredStorageKey, browserStorage } from "@/libs/browser-storage";
import { PAGE_ENTER_CLASS } from "@/libs/motion";
import { orpc } from "@/libs/orpc/client";

export type DocumentsSearch = {
	type: DocumentTypeFilter;
	q: string;
	tags: string[];
	/** Only resumes whose public link is on. */
	public?: boolean | undefined;
	sort: DocumentSort;
	view?: "grid" | "list" | undefined;
};

type DocumentsPageProps = {
	accountName?: string;
	search: DocumentsSearch;
	onSearchChange: (patch: Partial<DocumentsSearch>) => void;
};

/**
 * Documents: every resume and letter in one library, with type tabs, search (/), sort, grid or list, and tag
 * chips once tags exist. A file dropped anywhere on the page imports straight away.
 */
export function DocumentsPage({ accountName, search: requestedSearch, onSearchChange }: DocumentsPageProps) {
	const lettersEnabled = usePersonalToolAvailable("coverLetters");
	const search =
		requestedSearch.type === "letter" && !lettersEnabled
			? { ...requestedSearch, type: "all" as const }
			: requestedSearch;
	const copy = useDocumentsCopy();
	const { locale } = useUiLocale();
	const openDialog = useDialogStore((state) => state.openDialog);
	const { newLetter, creating } = useStartDocument();
	const accountFirstName = accountName?.trim().split(/\s+/u, 1)[0];
	const searchRef = useRef<HTMLInputElement>(null);
	const [tagsFor, setTagsFor] = useState<DocumentSummary[] | null>(null);
	const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
	const [linkFor, setLinkFor] = useState<DocumentSummary | null>(null);
	// Grid and list animate in only after a switch, never on the page's first render.
	const [viewSwitched, setViewSwitched] = useState(false);
	const {
		data: documents,
		isPending,
		isError,
		isFetching,
		refetch,
	} = useQuery(orpc.documents.list.queryOptions({ input: { trashed: false } }));
	// The library staggers in on its first appearance only; cards that appear later (filters, a new document) don't.
	const [intro, setIntro] = useState(true);
	useEffect(() => {
		if (isPending) return;
		const timeout = setTimeout(() => setIntro(false), INTRO_MS);
		return () => clearTimeout(timeout);
	}, [isPending]);
	const view = search.view ?? readStoredView();
	const setView = (next: "grid" | "list") => {
		setViewSwitched(true);
		storeView(next);
		onSearchChange({ view: next });
	};
	const viewEnter = viewSwitched && PAGE_ENTER_CLASS;

	useHotkey("/", (event) => {
		if (isEditableElementFocused()) return;
		event.preventDefault();
		searchRef.current?.focus();
	});

	const all = documents ?? [];
	const { data: libraryTags = [] } = useQuery({
		...orpc.documents.tags.queryOptions(),
		enabled: tagsFor !== null,
		placeholderData: () => collectTagCounts(all),
	});
	const failed = isError && !documents;
	const loading = useSkeletonLoading(isPending);
	const filtered = search.q.trim() !== "" || search.tags.length > 0 || search.public === true;
	const firstRun = !failed && !loading.pending && all.length === 0 && search.type === "all" && !filtered;
	const shown = filterDocuments(all, search, locale);
	const workspace = search.type === "all";
	const featured = workspace && !filtered && view === "grid" ? shown.find(({ type }) => type === "resume") : undefined;
	const tags = collectTags(all, locale);
	const counts = {
		all: all.length,
		resume: all.filter((document) => document.type === "resume").length,
		letter: all.filter((document) => document.type === "letter").length,
	};
	const hasPublic = isFeatureAvailable("publicSharing") && all.some((document) => document.isPublic);
	// Actions apply to the selected documents the filters show.
	const selection = shown.filter((document) => selected.has(documentKey(document)));
	const selecting = selection.length > 0;
	const allSelected = selecting && selection.length === shown.length;
	const setSelectedFor = (document: DocumentSummary, on: boolean) =>
		setSelected((current) => {
			const next = new Set(current);
			if (on) next.add(documentKey(document));
			else next.delete(documentKey(document));
			return next;
		});
	const selectAll = (on: boolean) => setSelected(new Set(on ? shown.map(documentKey) : []));
	const itemProps = (document: DocumentSummary) => ({
		onTags: (document: DocumentSummary) => setTagsFor([document]),
		onLink: setLinkFor,
		selected: selected.has(documentKey(document)),
		onSelectedChange: (on: boolean) => setSelectedFor(document, on),
		selecting,
	});

	useHotkey("Escape", () => {
		if (!selecting || tagsFor || linkFor || isEditableElementFocused()) return;
		selectAll(false);
	});

	return (
		<div className="contents">
			<PageHeader
				layout={workspace ? "workspace" : "default"}
				title={workspace ? <Trans>Your workspace</Trans> : copy("editor.navigation.documentsTitle")}
				description={
					workspace
						? accountFirstName && (
								<Trans>
									Hello <bdi>{accountFirstName}</bdi>
								</Trans>
							)
						: copy("editor.documents.subtitle")
				}
				actions={
					workspace ? (
						<CvEntryActions intent="create" primary={firstRun} locale={locale} />
					) : (
						<Button
							size="toolbar"
							aria-keyshortcuts={search.type === "letter" ? undefined : "N"}
							className="max-sm:w-full"
							loading={search.type === "letter" && creating}
							onClick={() => {
								if (search.type === "letter") void newLetter();
								else openDialog("document.new", undefined);
							}}
						>
							<Icon name="plus" />
							<Trans>New</Trans>
						</Button>
					)
				}
			>
				{!failed && !firstRun && (
					<>
						<Tabs value={search.type} onValueChange={(type) => onSearchChange({ type: type as DocumentTypeFilter })}>
							<TabsList size="toolbar" variant="line" layout="wrap" aria-label={t`Document type`}>
								<TabsTrigger value="all">
									{copy("editor.documents.all")}
									<span aria-hidden={loading.pending || undefined}>
										<QuerySkeleton
											inline
											loading={loading.pending}
											shape="badge"
											label={<Trans>Loading the total</Trans>}
										>
											<TabsCount>{counts.all}</TabsCount>
										</QuerySkeleton>
									</span>
								</TabsTrigger>
								<TabsTrigger value="resume">
									{copy("editor.documents.cvsTab")}
									<span aria-hidden={loading.pending || undefined}>
										<QuerySkeleton
											inline
											loading={loading.pending}
											shape="badge"
											label={<Trans>Loading the total</Trans>}
										>
											<TabsCount>{counts.resume}</TabsCount>
										</QuerySkeleton>
									</span>
								</TabsTrigger>
								{lettersEnabled && (
									<TabsTrigger value="letter">
										{copy("editor.navigation.letters")}
										<FeatureBetaBadge />
										<span aria-hidden={loading.pending || undefined}>
											<QuerySkeleton
												inline
												loading={loading.pending}
												shape="badge"
												label={<Trans>Loading the total</Trans>}
											>
												<TabsCount>{counts.letter}</TabsCount>
											</QuerySkeleton>
										</span>
									</TabsTrigger>
								)}
							</TabsList>
						</Tabs>

						<div className="ms-auto flex flex-wrap items-center gap-2 max-sm:ms-0 max-sm:w-full">
							<InputGroup className="w-60 max-sm:w-full">
								<InputGroupAddon>
									<Icon name="magnifying-glass" size={18} />
								</InputGroupAddon>
								<InputGroupInput
									ref={searchRef}
									type="search"
									value={search.q}
									aria-label={copy("editor.documents.search")}
									placeholder={copy("editor.documents.search")}
									onChange={(event) => onSearchChange({ q: event.target.value })}
								/>
								<InputGroupAddon align="inline-end" className="max-sm:hidden pointer-coarse:hidden">
									<Kbd>/</Kbd>
								</InputGroupAddon>
							</InputGroup>
							<div className="max-w-full">
								<NativeSelect
									size="toolbar"
									fit="content"
									aria-label={t`Sort`}
									value={search.sort}
									onChange={(event) => onSearchChange({ sort: event.target.value as DocumentSort })}
								>
									<option value="edited">{t`Last edited`}</option>
									<option value="name">{t`Name`}</option>
									<option value="created">{t`Created`}</option>
								</NativeSelect>
							</div>
							<SegmentedControl
								size="toolbar"
								aria-label={t`View`}
								value={view}
								onValueChange={(next) => setView(next as "grid" | "list")}
							>
								<SegmentedControlItem value="grid" aria-label={t`Grid`}>
									<Icon name="squares-four" size={18} />
								</SegmentedControlItem>
								<SegmentedControlItem value="list" aria-label={t`List`}>
									<Icon name="list-dashes" size={18} />
								</SegmentedControlItem>
							</SegmentedControl>
						</div>
					</>
				)}
			</PageHeader>

			{isError && <LibraryError retrying={isFetching} onRetry={() => void refetch()} />}

			{failed ? null : firstRun ? (
				<section aria-labelledby="workspace-cvs" className={documentCardLayout.section}>
					<h2 id="workspace-cvs" className={documentCardLayout.sectionHeading}>
						<Trans>Your CVs</Trans>
					</h2>
					<FirstRun firstUse />
				</section>
			) : (
				<>
					{(tags.length > 0 || hasPublic) && (
						<TagFilter
							tags={tags}
							active={search.tags}
							onChange={(next) => onSearchChange({ tags: next })}
							showPublic={hasPublic}
							publicOnly={search.public ?? false}
							onPublicChange={(next) => onSearchChange({ public: next })}
						/>
					)}

					{loading.pending ? (
						<QuerySkeleton
							shape={
								view === "list"
									? "document-rows"
									: workspace
										? filtered
											? "document-groups"
											: "workspace-documents"
										: "documents"
							}
							count={6}
						/>
					) : shown.length === 0 && !filtered ? (
						search.type === "letter" ? (
							<FirstLetter />
						) : (
							<FirstRun showNew={search.type === "resume"} />
						)
					) : shown.length === 0 ? (
						<EmptyState
							icon="magnifying-glass"
							title={
								search.q.trim() ? (
									<Trans>Nothing matches “{search.q.trim()}”</Trans>
								) : (
									<Trans>Nothing matches these filters</Trans>
								)
							}
							description={<Trans>Search covers titles, tags and linked applications.</Trans>}
							actions={
								filtered && (
									<Button
										variant="secondary"
										onClick={() => onSearchChange({ q: "", tags: [], type: "all", public: false })}
									>
										<Trans>Clear search and filters</Trans>
									</Button>
								)
							}
						/>
					) : view === "list" ? (
						<DataTable className={cn("w-full table-fixed border-collapse", viewEnter)}>
							<caption className="sr-only">
								<Trans>Documents</Trans>
							</caption>
							<thead>
								<tr className={cn(documentCardLayout.headerRow, "text-start type-metadata font-medium text-ink-3")}>
									<th className="w-10 ps-3">
										<Checkbox
											checked={allSelected}
											indeterminate={selecting && !allSelected}
											onCheckedChange={(on) => selectAll(on)}
											aria-label={t`Select all`}
										/>
									</th>
									<th className="h-10 ps-3 text-start font-medium">
										<Trans>Name</Trans>
									</th>
									{search.type === "all" && (
										<th className={documentCardLayout.typeColumn}>
											<Trans>Type</Trans>
										</th>
									)}
									<th className="w-1/4 px-2 text-start font-medium max-sm:hidden">
										<Trans>Application</Trans>
									</th>
									<th className="w-28 px-2 text-start font-medium max-sm:hidden">
										<Trans>Edited</Trans>
									</th>
									<th className="w-12">
										<span className="sr-only">
											<Trans>Options</Trans>
										</span>
									</th>
								</tr>
							</thead>
							<tbody>
								{shown.map((document, index) => (
									<DocumentRow
										showType={search.type === "all"}
										key={documentKey(document)}
										document={document}
										introIndex={intro ? index : undefined}
										{...itemProps(document)}
									/>
								))}
							</tbody>
						</DataTable>
					) : (
						<div className={cn(documentCardLayout.sections, viewEnter)}>
							{(["resume", "letter"] as const).map((type) => {
								const items = shown.filter((document) => document.type === type);
								if (!items.length) return null;
								return (
									<section
										key={type}
										aria-label={type === "resume" ? t`Your CVs` : copy("editor.navigation.letters")}
										className={documentCardLayout.section}
									>
										{search.type === "all" && (
											<h2 className={documentCardLayout.sectionHeading}>
												<Icon name={type === "resume" ? "file-text" : "envelope-simple"} />
												{type === "resume" ? <Trans>Your CVs</Trans> : copy("editor.navigation.letters")}
												<span className="type-metadata text-ink-3">{items.length}</span>
											</h2>
										)}
										{featured && type === "resume" && (
											<WorkspaceDocumentCard
												key={documentKey(featured)}
												headingLevel={3}
												document={featured}
												introIndex={intro ? 0 : undefined}
												{...itemProps(featured)}
											/>
										)}
										{(items.length > 1 || featured !== items[0]) && (
											<CollectionGrid>
												{items
													.filter((item) => item !== featured)
													.map((document, index) => (
														<DocumentCard
															library
															headingLevel={search.type === "all" ? 3 : 2}
															key={documentKey(document)}
															document={document}
															introIndex={intro ? index : undefined}
															{...itemProps(document)}
														/>
													))}
											</CollectionGrid>
										)}
									</section>
								);
							})}
						</div>
					)}
				</>
			)}

			{workspace && <WorkspaceShortcuts lettersEnabled={lettersEnabled} />}

			<SelectionBar
				selection={selection}
				allSelected={allSelected}
				onSelectAll={() => selectAll(true)}
				onClear={() => selectAll(false)}
				onTags={() => setTagsFor(selection)}
			/>
			<DropToImport />
			<TagsDialog documents={tagsFor} libraryTags={libraryTags} locale={locale} onClose={() => setTagsFor(null)} />
			<LinkApplicationDialog document={linkFor} onClose={() => setLinkFor(null)} />
		</div>
	);
}

const documentKey = (document: DocumentSummary) => `${document.type}:${document.id}`;

const VIEW_KEY = registeredStorageKey("documentsView");
// Longest stagger (150ms) plus the D2 entrance (200ms), with room to spare: then the intro classes come off.
const INTRO_MS = 400;

// The last view picked on this device; storage can be unavailable, and then it's the grid.
function readStoredView(): "grid" | "list" {
	try {
		return browserStorage.local.getItem(VIEW_KEY) === "list" ? "list" : "grid";
	} catch {
		return "grid";
	}
}

function storeView(view: "grid" | "list") {
	try {
		browserStorage.local.setItem(VIEW_KEY, view);
	} catch {
		// A convenience only.
	}
}

/** First use offers writing and import as separate, explicit entry points. */
function FirstLetter() {
	const { newLetter, creating } = useStartDocument();
	return (
		<EmptyState
			icon="file-text"
			title={<Trans context="editor.documents.letters.emptyTitle">No cover letters yet</Trans>}
			description={
				<Trans context="editor.documents.letters.emptyHint">Create a cover letter for your next application.</Trans>
			}
			actions={
				<Button loading={creating} onClick={() => void newLetter()}>
					<Icon name="plus" />
					<Trans context="editor.documents.letters.new">New cover letter</Trans>
				</Button>
			}
		/>
	);
}

function FirstRun({ showNew, firstUse }: { showNew?: boolean; firstUse?: boolean }) {
	const open = useDialogStore((state) => state.openDialog);
	return (
		<EmptyState
			icon="file-text"
			title={<Trans>Build a CV that grows with you</Trans>}
			density={firstUse ? "compact" : "default"}
			description={
				firstUse ? (
					<Trans>Your CV appears here once you start editing.</Trans>
				) : (
					<Trans>Your CVs, tailored copies and cover letters will appear here.</Trans>
				)
			}
			actions={
				firstUse ? (
					<CvEntryActions intent="improve" onSelect={(intent) => open("document.new", { intent })} />
				) : (
					showNew && (
						<Button render={<Link to="/cv/start" />}>
							<Icon name="plus" />
							<Trans>New CV</Trans>
						</Button>
					)
				)
			}
		/>
	);
}

function WorkspaceShortcuts({ lettersEnabled }: { lettersEnabled: boolean }) {
	const applicationsEnabled = usePersonalToolAvailable("applications");
	const copy = useDocumentsCopy();
	const shortcuts = [
		{
			to: "/dashboard/cover-letters",
			label: copy("editor.navigation.letters"),
			description: t`Write a letter for each job.`,
			icon: "envelope-simple",
			available: lettersEnabled,
		},
		{
			to: "/dashboard/applications",
			label: t({ message: "Applications", context: "editor.navigation.applications" }),
			description: t`Track your applications.`,
			icon: "briefcase",
			available: applicationsEnabled,
		},
		{
			to: "/dashboard/career/information",
			label: t({ message: "Career information", context: "editor.navigation.career" }),
			description: t`Keep your career details handy.`,
			icon: "user",
			available: true,
		},
		{
			to: "/dashboard/settings",
			label: t`Settings`,
			description: t`Manage your account and preferences.`,
			icon: "gear",
			available: true,
		},
	] as const;

	return (
		<section aria-labelledby="workspace-tools" className={documentCardLayout.section}>
			<h2 id="workspace-tools" className={documentCardLayout.sectionHeading}>
				<Trans>Workspace tools</Trans>
			</h2>
			<ul data-slot="workspace-shortcuts" className={documentCardLayout.shortcutGrid}>
				{shortcuts
					.filter(({ available }) => available)
					.map(({ to, icon, label, description }) => (
						<li key={to} className="min-w-0">
							<Link to={to} className={documentCardLayout.shortcut}>
								<span className={documentCardLayout.shortcutIcon}>
									<Icon name={icon} />
								</span>
								<span className={documentCardLayout.shortcutTitle}>{label}</span>
								<span className={documentCardLayout.shortcutDescription}>{description}</span>
							</Link>
						</li>
					))}
			</ul>
		</section>
	);
}

type TagFilterProps = {
	tags: string[];
	active: string[];
	onChange: (tags: string[]) => void;
	/** Public appears first once any resume's link is on. */
	showPublic: boolean;
	publicOnly: boolean;
	onPublicChange: (publicOnly: boolean) => void;
};

const chipClassName = (isActive: boolean) =>
	cn(
		"min-h-7 rounded-full border px-3 type-body transition-[background-color,border-color,color,scale] duration-quick ease-enter active:scale-[0.97] pointer-coarse:min-h-11",
		isActive ? "border-accent bg-accent-soft text-accent-text" : "tag-filter-inactive",
	);

function TagFilter({ tags, active, onChange, showPublic, publicOnly, onPublicChange }: TagFilterProps) {
	return (
		<fieldset className="m-0 flex flex-wrap gap-1.5 border-0 p-0">
			<legend className="sr-only">
				<Trans>Filter by tag</Trans>
			</legend>
			{showPublic && (
				<button
					type="button"
					aria-pressed={publicOnly}
					data-style-part={publicOnly ? "accent" : "tag"}
					onClick={() => onPublicChange(!publicOnly)}
					className={cn(chipClassName(publicOnly), "inline-flex items-center gap-1")}
				>
					<Icon name="globe" size={14} />
					<Trans>Public</Trans>
				</button>
			)}
			{tags.map((tag) => {
				const isActive = active.includes(tag);
				return (
					<button
						key={tag}
						type="button"
						data-style-part={isActive ? "accent" : "tag"}
						aria-pressed={isActive}
						onClick={() => onChange(isActive ? active.filter((known) => known !== tag) : [...active, tag])}
						className={chipClassName(isActive)}
					>
						<bdi dir="auto">#{tag}</bdi>
					</button>
				);
			})}
		</fieldset>
	);
}

type SelectionBarProps = {
	selection: DocumentSummary[];
	allSelected: boolean;
	onSelectAll: () => void;
	onClear: () => void;
	onTags: () => void;
};

/** Floats over the library while documents are selected: tags, visibility, locking and Trash for all of them. */
function SelectionBar({ selection, allSelected, onSelectAll, onClear, onTags }: SelectionBarProps) {
	const batch = useBatchActions();
	const [busy, setBusy] = useState(false);
	const count = selection.length;
	const run = async (action: () => Promise<unknown>, { clear = false } = {}) => {
		setBusy(true);
		try {
			await action();
			if (clear) onClear();
		} finally {
			setBusy(false);
		}
	};

	return (
		<FloatingSelectionBar count={count} label={t`Selected documents`}>
			<span className="px-2 type-label whitespace-nowrap" aria-live="polite">
				<Trans>{count} selected</Trans>
			</span>
			{!allSelected && (
				<Button variant="ghost" size="sm" onClick={onSelectAll} className="max-sm:hidden">
					<Trans>Select all</Trans>
				</Button>
			)}
			<Button variant="ghost" size="sm" disabled={busy} onClick={onTags}>
				<Icon name="tag" />
				<span className="max-sm:sr-only">
					<Trans>Tags</Trans>
				</span>
			</Button>
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button variant="ghost" size="sm" disabled={busy}>
							<Icon name="globe" />
							<span className="max-sm:sr-only">
								<Trans>Lock editing</Trans>
							</span>
							<Icon name="caret-down" size={14} />
						</Button>
					}
				/>
				<DropdownMenuContent side="top" align="center" className="w-48">
					{isFeatureAvailable("publicSharing") && (
						<>
							<DropdownMenuItem onClick={() => void run(() => batch.setPublic(selection, true))}>
								<Icon name="globe" />
								<Trans>Make public</Trans>
							</DropdownMenuItem>
							<DropdownMenuItem onClick={() => void run(() => batch.setPublic(selection, false))}>
								<Icon name="eye-slash" />
								<Trans>Make private</Trans>
							</DropdownMenuItem>
							<DropdownMenuSeparator />
						</>
					)}
					<DropdownMenuItem onClick={() => void run(() => batch.setLocked(selection, true))}>
						<Icon name="lock" />
						<Trans>Lock editing</Trans>
					</DropdownMenuItem>
					<DropdownMenuItem onClick={() => void run(() => batch.setLocked(selection, false))}>
						<Icon name="lock-open" />
						<Trans>Unlock</Trans>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<Button
				variant="ghost"
				size="sm"
				disabled={busy}
				className="text-danger-text hover:bg-danger-soft"
				onClick={() => void run(() => batch.trash(selection), { clear: true })}
			>
				<Icon name="trash" />
				<span className="max-sm:sr-only">
					<Trans>Move to Trash</Trans>
				</span>
			</Button>
			<IconButton icon="x" size="icon-sm" label={t`Clear selection`} className="text-ink-2" onClick={onClear} />
		</FloatingSelectionBar>
	);
}

/** A file dragged anywhere over the page shows the drop target, and dropping it starts the import. */
function DropToImport() {
	const openDialog = useDialogStore((state) => state.openDialog);
	const [dragging, setDragging] = useState(false);

	useEffect(() => {
		let depth = 0;
		const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
		const onEnter = (event: DragEvent) => {
			if (!hasFiles(event)) return;
			depth += 1;
			setDragging(true);
		};
		const onLeave = () => {
			depth = Math.max(0, depth - 1);
			if (depth === 0) setDragging(false);
		};
		const onOver = (event: DragEvent) => {
			if (hasFiles(event)) event.preventDefault();
		};
		const onDrop = (event: DragEvent) => {
			depth = 0;
			setDragging(false);
			const file = event.dataTransfer?.files[0];
			if (!file) return;
			event.preventDefault();
			// A drop inside an open dialog is that dialog's to handle.
			if (useDialogStore.getState().open) return;
			openDialog("document.new", { file });
		};

		window.addEventListener("dragenter", onEnter);
		window.addEventListener("dragleave", onLeave);
		window.addEventListener("dragover", onOver);
		window.addEventListener("drop", onDrop);
		return () => {
			window.removeEventListener("dragenter", onEnter);
			window.removeEventListener("dragleave", onLeave);
			window.removeEventListener("dragover", onOver);
			window.removeEventListener("drop", onDrop);
		};
	}, [openDialog]);

	return (
		<div
			aria-hidden={!dragging}
			className={cn(
				"pointer-events-none fixed inset-3 z-40 grid place-items-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft/80 transition-[opacity,visibility] ease-enter",
				dragging ? "visible opacity-100 duration-standard" : "invisible opacity-0 duration-[calc(var(--d2)*0.7)]",
			)}
		>
			<div className="grid justify-items-center gap-2 text-center">
				<Icon name="download-simple" size={32} className="text-accent-text" />
				<p className="type-section">
					<Trans>Drop to import</Trans>
				</p>
				<p className="type-body text-ink-2">
					<Trans>PDF, Word or JSON. We'll build a resume from it.</Trans>
				</p>
			</div>
		</div>
	);
}
