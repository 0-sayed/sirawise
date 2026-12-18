import type { DocumentKindFilter, DocumentSort, DocumentSummary, DocumentTypeFilter } from "./filter";
import type { DocumentView } from "./library-layout";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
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
import { InputGroup, InputGroupAddon, InputGroupInput } from "@reactive-resume/ui/components/input-group";
import { Kbd } from "@reactive-resume/ui/components/kbd";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@reactive-resume/ui/components/sheet";
import { useSkeletonLoading } from "@reactive-resume/ui/components/skeleton";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { displayDocumentName } from "@reactive-resume/utils/string";
import { cn } from "@reactive-resume/utils/style";
import { useDocumentsCopy } from "./copy.generated";
import { DocumentFamilyContext, familyCounts } from "./cv-kind";
import { LinkApplicationDialog, TagsDialog, useBatchActions } from "./document-actions";
import { DocumentCard, DocumentRow } from "./document-card";
import { documentFamilies } from "./filter";
import { collectTagCounts, collectTags, filterDocuments, isResumeCopy } from "./filter";
import { LibraryError } from "./library-error";
import { familyRows, indexLibraryFolders, libraryLayout } from "./library-layout";
import { useStartDocument } from "./new-document-dialog";
import { FeatureBetaBadge } from "@/components/feature-beta-badge";
import { PageHeader } from "@/components/layout/page-header";
import { SelectionBar as FloatingSelectionBar, SelectionBarAction } from "@/components/layout/selection-bar";
import { QuerySkeleton } from "@/components/query-skeleton";
import { useDialogStore } from "@/dialogs/store";
import { displayAccountName } from "@/features/auth/account-name";
import { useUiLocale } from "@/features/locale/provider";
import { usePersonalToolAvailable } from "@/features/personal-tools/availability";
import { isEditableElementFocused } from "@/features/resume/builder/draft";
import { ResumeImportDrafts } from "@/features/resume/import/resume-drafts";
import { storageKey as registeredStorageKey, browserStorage } from "@/libs/browser-storage";
import { formatInterfaceDate } from "@/libs/locale";
import { PAGE_ENTER_CLASS } from "@/libs/motion";
import { orpc } from "@/libs/orpc/client";

export type DocumentsSearch = {
	family?: string | undefined;
	type: DocumentTypeFilter;
	kind?: DocumentKindFilter | undefined;
	q: string;
	tags: string[];
	/** Only resumes whose public link is on. */
	public?: boolean | undefined;
	sort: DocumentSort;
	view?: DocumentView | undefined;
};

type DocumentsPageProps = {
	accountName?: string;
	importOwnerId?: string;
	search: DocumentsSearch;
	onSearchChange: (patch: Partial<DocumentsSearch>) => void;
};

/**
 * Documents: every resume and letter in one library, with type tabs, search (/), sort, grid or list, and tag
 * chips once tags exist. A file dropped anywhere on the page imports straight away.
 */
export function DocumentsPage({
	accountName,
	importOwnerId,
	search: requestedSearch,
	onSearchChange,
}: DocumentsPageProps) {
	const lettersEnabled = usePersonalToolAvailable("coverLetters");
	const { newLetter, creating } = useStartDocument();
	const search =
		requestedSearch.type === "letter" && !lettersEnabled
			? { ...requestedSearch, type: "all" as const }
			: requestedSearch;
	const copy = useDocumentsCopy();
	const { locale } = useUiLocale();
	const openDialog = useDialogStore((state) => state.openDialog);
	const accountFirstName = displayAccountName(accountName)?.split(/\s+/u, 1)[0];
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
	const setView = (next: DocumentView) => {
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

	const all = useMemo(
		() => (documents ?? []).filter((document) => lettersEnabled || document.type === "resume"),
		[documents, lettersEnabled],
	);
	const { data: libraryTags = [] } = useQuery({
		...orpc.documents.tags.queryOptions(),
		enabled: tagsFor !== null,
		placeholderData: () => collectTagCounts(all),
	});
	const failed = isError && !documents;
	const loading = useSkeletonLoading(isPending);
	const kind = search.type === "resume" ? (search.kind ?? "all") : "all";
	const kindFiltered = kind !== "all";
	const filtered =
		Boolean(search.family) ||
		kindFiltered ||
		search.q.trim() !== "" ||
		search.tags.length > 0 ||
		search.public === true;
	const firstRun = !failed && !loading.pending && all.length === 0 && search.type === "all" && !filtered;
	const families = useMemo(() => documentFamilies(all), [all]);
	const letterRoots = useMemo(
		() => new Map([...families.values()].flatMap(({ main, letters }) => letters.map(({ id }) => [id, main] as const))),
		[families],
	);
	const family = search.family ? families.get(search.family) : undefined;
	const filterFamily = (members: DocumentSummary[]) =>
		filterDocuments(members, { ...search, type: "all", kind: "all", sort: "created" }, locale);
	const familyMain = family ? filterFamily([family.main]) : [];
	const familyCopies = family ? filterFamily(family.copies) : [];
	const familyLetters = family ? filterFamily(family.letters) : [];
	const familyContents = familyRows(family?.main.id ?? "", familyCopies, familyLetters);
	const copyDay = (document: DocumentSummary) =>
		formatInterfaceDate(document.updatedAt, locale, { dateStyle: "short" });
	const copiesPerDay = new Map<string, number>();
	for (const document of family?.copies ?? []) {
		const day = copyDay(document);
		copiesPerDay.set(day, (copiesPerDay.get(day) ?? 0) + 1);
	}
	const libraryFolders = useMemo(() => indexLibraryFolders(families), [families]);
	const layout = libraryLayout(all, libraryFolders, search, locale, view);
	const shown = search.family ? [...familyMain, ...familyCopies, ...familyLetters] : layout.documents;
	const showApplication = shown.some((document) => !!document.application);
	const openFamily = (id: string) => onSearchChange({ family: id, type: "all", kind: "all" });
	const leaveFamily = () =>
		onSearchChange({ family: undefined, type: "all", kind: "all", q: "", tags: [], public: undefined });
	const familyName = family?.main.name;
	const familyTitle = familyName === undefined ? undefined : displayDocumentName(familyName);
	const relatedCounts = family ? familyCounts(family.copies.length, family.letters.length) : "";
	const familyHeading = useRef<HTMLHeadingElement>(null);
	const unavailableFamily = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (search.family) (familyHeading.current ?? unavailableFamily.current)?.focus();
	}, [search.family, loading.pending]);
	const workspace = search.type === "all";
	const tags = collectTags(all, locale);
	const counts = {
		all: all.length,
		resume: all.filter((document) => document.type === "resume").length,
		letter: all.filter((document) => document.type === "letter").length,
	};
	const resumeCount = counts.resume;
	const mainCount = all.filter((document) => document.variantKind === "base").length;
	const copyCount = all.filter(isResumeCopy).length;
	const hasKindFilter = search.type === "resume" && mainCount > 0 && copyCount > 0;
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

	const activeFilterCount = search.tags.length + Number(Boolean(search.public)) + Number(kindFiltered);
	const filtersTitle = t`Filters`;
	const viewControls = !search.family && (
		<>
			{hasKindFilter && (
				<NativeSelect
					size="toolbar"
					fit="content"
					aria-label={t({ context: "documents.cvKind.filter", message: `CV kind` })}
					value={kind}
					onChange={(event) => onSearchChange({ kind: event.target.value as DocumentKindFilter })}
				>
					<option value="all">{t({ context: "documents.cvKind.all", message: `All (${resumeCount})` })}</option>
					<option value="main">
						{t({ context: "documents.cvKind.mainCount", message: `Main CVs (${mainCount})` })}
					</option>
					<option value="copies">
						{t({ context: "documents.cvKind.copyCount", message: `Copies (${copyCount})` })}
					</option>
				</NativeSelect>
			)}
			{!search.family && (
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
			)}
			<SegmentedControl
				size="toolbar"
				aria-label={t`View`}
				value={view}
				onValueChange={(next) => setView(next as DocumentView)}
			>
				<SegmentedControlItem value="folders" aria-label={copy("documents.view.folders")}>
					<Icon name="folder-simple" />
				</SegmentedControlItem>
				<SegmentedControlItem value="grid" aria-label={t`Grid`}>
					<Icon name="squares-four" />
				</SegmentedControlItem>
				<SegmentedControlItem value="list" aria-label={t`List`}>
					<Icon name="list-dashes" />
				</SegmentedControlItem>
			</SegmentedControl>
		</>
	);
	const tagFilters = (tags.length > 0 || hasPublic) && (
		<TagFilter
			tags={tags}
			active={search.tags}
			onChange={(next) => onSearchChange({ tags: next })}
			showPublic={hasPublic}
			publicOnly={search.public ?? false}
			onPublicChange={(next) => onSearchChange({ public: next })}
		/>
	);

	return (
		<DocumentFamilyContext value={{ families, letterRoots, activeFamily: search.family, kind, openFamily }}>
			<div className="contents">
				<PageHeader
					layout={workspace ? "workspace" : "default"}
					title={copy("editor.navigation.documentsTitle")}
					description={
						workspace && accountFirstName ? (
							<Trans>
								Hello <bdi dir="auto">{accountFirstName}</bdi>
							</Trans>
						) : (
							copy("editor.documents.subtitle")
						)
					}
					actions={
						<Button
							size="toolbar"
							aria-keyshortcuts={search.type === "letter" ? undefined : "N"}
							loading={search.type === "letter" && creating}
							onClick={() => {
								if (search.type === "letter") void newLetter();
								else openDialog("document.new", undefined);
							}}
						>
							<Icon name="plus" />
							<Trans>New</Trans>
						</Button>
					}
				>
					{!failed && !firstRun && (
						<>
							<Tabs
								className="min-w-0 max-sm:w-full"
								value={search.type}
								onValueChange={(type) =>
									onSearchChange({ type: type as DocumentTypeFilter, ...(search.family && { family: undefined }) })
								}
							>
								<TabsList size="toolbar" variant="track" layout="fit" aria-label={t`Document type`}>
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
											<FeatureBetaBadge />
										</TabsTrigger>
									)}
								</TabsList>
							</Tabs>

							<div className="ms-auto flex min-w-0 items-center gap-2 max-sm:ms-0 max-sm:w-full">
								<InputGroup className="w-60 max-sm:min-w-0 max-sm:flex-1">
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
								<div className="flex flex-wrap items-center gap-2 max-sm:hidden">{viewControls}</div>
								<div className="sm:hidden">
									<Sheet>
										<SheetTrigger render={<Button variant="control" size="toolbar" />}>
											<Icon name="funnel" />
											{filtersTitle}
											{activeFilterCount > 0 && <bdi>{activeFilterCount}</bdi>}
										</SheetTrigger>
										<SheetContent side="bottom">
											<SheetHeader>
												<SheetTitle>{filtersTitle}</SheetTitle>
											</SheetHeader>
											<div className="grid content-start gap-4 overflow-auto p-4">
												<div className="flex flex-wrap items-center gap-2">{viewControls}</div>
												{tagFilters}
											</div>
										</SheetContent>
									</Sheet>
								</div>
							</div>
						</>
					)}
				</PageHeader>
				{importOwnerId && search.type !== "letter" && <ResumeImportDrafts ownerId={importOwnerId} />}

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
						{tagFilters && <div className="max-sm:hidden">{tagFilters}</div>}

						{loading.pending ? (
							<QuerySkeleton shape={view === "list" ? "document-rows" : "documents"} count={6} />
						) : search.family && !family ? (
							<EmptyState
								ref={unavailableFamily}
								tabIndex={-1}
								aria-labelledby="unavailable-cv-family"
								icon="file-text"
								title={
									<span id="unavailable-cv-family">
										<Trans context="documents.family.unavailable">This CV family is unavailable</Trans>
									</span>
								}
								actions={
									<Button variant="primary" onClick={leaveFamily}>
										<Trans context="documents.family.back">Back to all documents</Trans>
									</Button>
								}
							/>
						) : shown.length === 0 && !filtered ? (
							search.type === "letter" ? (
								<FirstLetter />
							) : (
								<FirstRun />
							)
						) : search.family ? (
							<div className={documentCardLayout.sections}>
								<div className="flex flex-wrap items-center justify-between gap-2">
									<h2 ref={familyHeading} tabIndex={-1} className="type-section">
										{familyTitle ? (
											family?.copies.length === 1 && family.letters.length === 0 ? (
												<Trans context="documents.family.singleCopy">
													<bdi dir="auto">{familyTitle}</bdi> · 1 copy
												</Trans>
											) : relatedCounts ? (
												<Trans context="documents.family.titleWithCounts">
													<bdi dir="auto">{familyTitle}</bdi> and its {relatedCounts}
												</Trans>
											) : (
												<Trans context="documents.family.title">
													Family of <bdi dir="auto">{familyTitle}</bdi>
												</Trans>
											)
										) : null}
									</h2>
									<Button variant="secondary" onClick={leaveFamily}>
										<Trans context="documents.family.back">Back to all documents</Trans>
									</Button>
								</div>
								{shown.length === 0 && (
									<p className="type-body text-ink-2">
										<Trans>Nothing matches these filters</Trans>
									</p>
								)}
								<div className={documentCardLayout.sections}>
									{familyMain.map((document) => (
										<DocumentCard
											key={documentKey(document)}
											document={document}
											wide
											familyMember
											{...itemProps(document)}
										/>
									))}
									{familyContents.rows.length > 0 && (
										<section className={documentCardLayout.section}>
											<h3 className={documentCardLayout.sectionHeading}>
												<Trans context="documents.family.copies">Copies</Trans>{" "}
												{familyContents.rows.length > 1 && (
													<span className="type-metadata text-ink-3">{familyContents.rows.length}</span>
												)}
											</h3>
											<ul className={documentCardLayout.familyList}>
												{familyContents.rows.map(({ document, letter }) => (
													<li
														key={documentKey(document)}
														className={documentCardLayout.familyRow}
														data-paired={Boolean(letter) || undefined}
													>
														<DocumentCard
															document={document}
															familyMember
															familyMainName={familyName}
															showFamilyTime={(copiesPerDay.get(copyDay(document)) ?? 0) > 1}
															{...itemProps(document)}
														/>
														{letter && (
															<DocumentCard
																key={documentKey(letter)}
																document={letter}
																familyMember
																{...itemProps(letter)}
															/>
														)}
													</li>
												))}
											</ul>
										</section>
									)}
									{familyContents.standalone.length > 0 && (
										<section className={documentCardLayout.section}>
											<h3 className={documentCardLayout.sectionHeading}>
												{copy("editor.navigation.letters")}{" "}
												<span className="type-metadata text-ink-3">{familyContents.standalone.length}</span>
											</h3>
											<ul className={documentCardLayout.familyList}>
												{familyContents.standalone.map((document) => (
													<li key={documentKey(document)}>
														<DocumentCard document={document} familyMember {...itemProps(document)} />
													</li>
												))}
											</ul>
										</section>
									)}
								</div>
							</div>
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
								description={
									kindFiltered ? (
										<Trans context="documents.cvKind.empty">Try another CV kind or clear the search and filters.</Trans>
									) : (
										<Trans>Search covers titles, tags and linked applications.</Trans>
									)
								}
								actions={
									filtered && (
										<Button
											variant="secondary"
											onClick={() =>
												onSearchChange({
													q: "",
													tags: [],
													public: false,
													...(kindFiltered ? { kind: "all" } : { type: "all" }),
												})
											}
										>
											<Trans>Clear search and filters</Trans>
										</Button>
									)
								}
							/>
						) : view === "list" ? (
							<DataTable
								surface="grouped"
								data-selection-mode={selecting || undefined}
								className={cn("table-fixed document-selection-scope", viewEnter)}
							>
								<caption className="sr-only">
									<Trans>Documents</Trans>
								</caption>
								<thead>
									<tr className={cn(documentCardLayout.headerRow, "text-start type-metadata font-medium text-ink-3")}>
										<th className="w-10 ps-3">
											<Checkbox
												className="document-selection-control"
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
										{showApplication && (
											<th className="w-1/4 px-2 text-start font-medium max-sm:hidden xl:w-1/3">
												<Trans>Application</Trans>
											</th>
										)}
										<th className="w-1/6 px-2 text-start font-medium max-sm:hidden xl:w-1/5">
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
											showApplication={showApplication}
											key={documentKey(document)}
											document={document}
											introIndex={intro ? index : undefined}
											{...itemProps(document)}
										/>
									))}
								</tbody>
							</DataTable>
						) : (
							<div className={cn("grid min-w-0 gap-6", viewEnter)}>
								{layout.folderCount > 0 && (
									<div data-slot="document-folders" className={documentCardLayout.libraryGrid}>
										{shown.slice(0, layout.folderCount).map((document) => (
											<DocumentCard
												key={documentKey(document)}
												document={document}
												folder={layout.folders.get(document.id)}
												openFamily={() => openFamily(document.id)}
												showType={search.type === "all"}
												showApplication={showApplication}
												{...itemProps(document)}
											/>
										))}
									</div>
								)}
								{shown.length > layout.folderCount && (
									<section data-slot="standalone-documents" className="grid min-w-0 gap-3">
										{layout.folderCount > 0 && (
											<h2 className={documentCardLayout.sectionHeading}>{copy("documents.family.standalone")}</h2>
										)}
										<div data-slot="document-grid" className={documentCardLayout.libraryGrid}>
											{shown.slice(layout.folderCount).map((document) => (
												<DocumentCard
													headingLevel={layout.folderCount > 0 ? 3 : 2}
													key={documentKey(document)}
													document={document}
													showType={search.type === "all"}
													showApplication={showApplication}
													{...itemProps(document)}
												/>
											))}
										</div>
									</section>
								)}
							</div>
						)}
					</>
				)}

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
		</DocumentFamilyContext>
	);
}

const documentKey = (document: DocumentSummary) => `${document.type}:${document.id}`;

const VIEW_KEY = registeredStorageKey("documentsView");
// Longest stagger (150ms) plus the D2 entrance (200ms), with room to spare: then the intro classes come off.
const INTRO_MS = 400;

function readStoredView(): DocumentView {
	try {
		const saved = browserStorage.local.getItem(VIEW_KEY);
		return saved === "folders" || saved === "list" ? saved : "grid";
	} catch {
		return "grid";
	}
}

function storeView(view: DocumentView) {
	try {
		browserStorage.local.setItem(VIEW_KEY, view);
	} catch {
		// A convenience only.
	}
}

function FirstLetter() {
	return (
		<EmptyState
			icon="file-text"
			title={<Trans context="editor.documents.letters.emptyTitle">No cover letters yet</Trans>}
			description={
				<Trans context="editor.documents.letters.emptyHint">Create a cover letter for your next application.</Trans>
			}
		/>
	);
}

/** Keep the empty state brief when the library already has a New action. */
function FirstRun({ firstUse }: { firstUse?: boolean }) {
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
		/>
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
	const context = use(DocumentFamilyContext);
	const [busy, setBusy] = useState(false);
	const count = selection.length;
	const run = async (action: () => Promise<unknown>, { clear = false } = {}) => {
		setBusy(true);
		try {
			const result = await action();
			if (clear && result !== false) onClear();
		} finally {
			setBusy(false);
		}
	};

	return (
		<FloatingSelectionBar count={count} label={t`Selected documents`} onClear={onClear}>
			{!allSelected && (
				<Button variant="ghost" size="sm" onClick={onSelectAll}>
					<Icon name="check-square" className="sm:hidden" />
					<span className="max-sm:sr-only">
						<Trans>Select all</Trans>
					</span>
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
			<SelectionBarAction
				icon="trash"
				tone="danger"
				disabled={busy}
				onClick={() =>
					void run(
						() =>
							batch.trash(
								selection,
								selection.some((document) => {
									const family = document.type === "resume" ? context?.families.get(document.id) : undefined;
									return Boolean(family?.copies.length || family?.letters.length);
								}),
							),
						{ clear: true },
					)
				}
			>
				<Trans>Move to Trash</Trans>
			</SelectionBarAction>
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
