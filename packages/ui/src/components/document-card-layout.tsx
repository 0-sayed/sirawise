import { cva } from "class-variance-authority";

/** The loaded card and its placeholder share one responsive layout contract. */
export const documentCardLayout = {
	surface: cva(
		"group/card relative grid min-w-0 content-start gap-1 rounded-2xl border border-line bg-surface p-3 transition-colors duration-quick hover:border-line-2 sm:p-4",
		{
			variants: { library: { true: "" } },
		},
	),
	libraryGrid:
		"grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,var(--document-library-card-min-width)),1fr))] gap-4",
	familyList: "grid min-w-0 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface",
	familyRow:
		"grid min-w-0 data-[paired]:[&>*+*]:border-t data-[paired]:[&>*+*]:border-line md:data-[paired]:grid-cols-2 md:data-[paired]:[&>*+*]:border-s md:data-[paired]:[&>*+*]:border-t-0",
	libraryCard: "grid min-w-0 data-[layout=folder]:grid-rows-[auto_1fr] data-[layout=wide]:col-span-full",
	librarySurface:
		"flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface [article[data-selected]_&]:border-accent [article[data-selected]_&]:bg-accent-soft [article[data-layout=family]_&]:h-full [article[data-layout=family]_&]:rounded-none [article[data-layout=family]_&]:border-0",
	libraryHeader:
		"relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 p-3 [article[data-layout=compact]_&]:grow [article[data-layout=compact]_&]:items-center [article[data-layout=folder]_&]:grid-cols-[minmax(0,1fr)_auto] [article[data-layout=wide]_&]:sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] [article[data-layout=family]_&]:h-full [article[data-layout=family]_&]:items-center [article[data-layout=family]_&]:py-2",
	libraryTitle:
		"line-clamp-2 min-w-0 wrap-anywhere hover:underline after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-focus",
	libraryIcon:
		"grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-text data-[kind=job]:bg-info-soft data-[kind=job]:text-info-text data-[kind=language]:bg-stage data-[kind=letter]:bg-warn-soft data-[kind=letter]:text-warn-text",
	libraryMeta: "flex min-w-0 items-center gap-1 type-metadata text-ink-2 [&>bdi]:shrink-0 [&>time]:truncate",
	libraryTags: "flex min-w-0 flex-wrap gap-x-2 [&>bdi]:wrap-anywhere",
	libraryActions:
		"relative z-10 flex shrink-0 items-center gap-1 [article[data-layout=wide]_&]:sm:col-start-4 [article[data-layout=wide]_&]:sm:row-start-1",
	rowActions: "flex items-center justify-end gap-1",
	wideAction: "relative z-10 col-span-full row-start-2 justify-self-start sm:col-span-1 sm:col-start-3 sm:row-start-1",
	libraryContext: "flex min-w-0 flex-wrap items-center gap-1 type-metadata text-ink-2 empty:hidden",
	libraryFamilyMeta: "flex min-w-0 flex-wrap items-center gap-x-1 type-metadata text-ink-2",
	folderTab:
		"justify-self-start gap-2 rounded-b-none rounded-t-xl border-transparent bg-folder-tab font-normal text-folder-tab-ink hover:bg-folder-tab active:bg-folder-tab [&_span]:inline-flex [&_span]:items-center [&_span]:gap-1",
	folderTabLead: "border-e border-folder-tab-ink/30 pe-2",
	folderRows: "grid min-w-0 px-3",
	folderRow: "flex min-w-0 items-stretch gap-2 border-t border-line",
	folderRowLink:
		"grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-2 type-metadata sm:grid-cols-[auto_minmax(0,3fr)_minmax(0,2fr)] pointer-coarse:min-h-11 data-[kind=job]:[&>[data-slot=icon]]:text-info-text data-[kind=language]:[&>[data-slot=icon]]:text-accent-text data-[kind=letter]:[&>[data-slot=icon]]:text-warn-text data-[sparse]:grid-cols-[auto_minmax(0,1fr)_auto] data-[letter-status]:sm:grid-cols-[auto_minmax(0,3fr)_minmax(0,2fr)_auto] data-[letter-status]:data-[sparse]:sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]",
	folderRowIdentity: "grid min-w-0 [[data-sparse]_&]:flex [[data-sparse]_&]:items-baseline [[data-sparse]_&]:gap-2",
	folderRowMeta: "flex min-w-0 items-center gap-1 type-metadata text-ink-2 empty:hidden [[data-sparse]_&]:shrink-0",
	folderRowDate: "justify-self-end whitespace-nowrap type-metadata text-ink-2",
	folderStage: "flex min-w-0 items-center gap-1 type-metadata text-ink-2",
	letterState:
		"flex shrink-0 items-center justify-center gap-1 whitespace-nowrap px-1 type-metadata text-ink-2 data-[state=sent]:text-accent-text data-[state=draft]:text-warn-text pointer-coarse:min-w-11",
	folderFooter: "mt-auto w-full justify-start rounded-none border-t border-line bg-chrome font-normal text-accent-text",
	cue: "order-first flex min-h-11 min-w-0 items-center gap-1.5",
	iconTile:
		"grid size-9 shrink-0 place-items-center rounded-[var(--lab-icon-radius,var(--radius-lg))] bg-sunken text-ink-2 [background-color:color-mix(in_srgb,var(--document-accent,var(--sunken))_12%,var(--surface))]",
	title: "min-w-0 truncate type-label text-ink",
	fact: "inline-flex min-w-0 items-center gap-1 type-metadata text-ink-2 [&>svg]:size-3 [&>svg]:shrink-0 [&>bdi]:truncate",
	cardMeta: "flex min-h-5 min-w-0 items-center gap-1.5 whitespace-nowrap",
	cardFooter: "flex min-h-8 min-w-0 items-center justify-between gap-2 pointer-coarse:min-h-11",
	cardMenu: "relative z-10 ms-auto grid size-11 shrink-0 place-items-center",
	metadata: "flex flex-wrap items-center gap-1",
	section: "grid gap-3",
	sectionHeading: "flex items-center gap-2 type-section text-ink",
	sections: "grid gap-8 [&>section+section]:border-t [&>section+section]:border-line [&>section+section]:pt-8",
	identity: "flex min-w-0 items-center gap-2.5",
	rowIdentityText: "flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1",
	typeColumn: "w-28 px-2 text-start type-metadata text-ink-2 max-sm:hidden",
	rowTitle: "min-w-0 line-clamp-2 text-start type-body font-semibold wrap-anywhere hover:underline",
	rowMetadata: "mt-1 grid min-w-0 gap-1 sm:hidden",
	mobileDetails: "grid gap-1 type-metadata text-ink-3 sm:hidden",
	applicationCell: "ps-2 pe-4 type-body text-ink-2 max-sm:hidden [&>[data-slot=document-application]]:max-w-56",
	editedCell: "px-2 type-body whitespace-nowrap text-ink-2 max-sm:hidden",
	trashRow:
		"collection-list-row grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 p-3 xl:grid-cols-[auto_minmax(0,1fr)_auto_auto]",
	trashSelection: "self-start xl:self-center",
	trashName: "min-w-0",
	trashIdentity: "flex min-w-0 items-center gap-3",
	trashRetention: "col-start-2 xl:col-start-auto",
	trashActions: "col-span-full xl:col-span-1",
	headerRow: "border-b border-line",
	row: "h-16 border-b border-line last:border-b-0",
	cell: "py-3 ps-3 pe-2",
};
