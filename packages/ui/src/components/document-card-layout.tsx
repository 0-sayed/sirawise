import { cva } from "class-variance-authority";

/** The loaded card and its placeholder share one responsive layout contract. */
export const documentCardLayout = {
	surface: cva(
		"group/card relative flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-3 transition-colors duration-quick hover:border-line-2 sm:p-4",
		{
			variants: { library: { true: "" } },
		},
	),
	featuredSurface:
		"group/card relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-line bg-surface p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] sm:gap-x-8 sm:p-5",
	featuredPreview: "grid place-items-center rounded-lg bg-stage p-2 sm:row-span-2 sm:self-stretch sm:p-4",
	featuredPaper:
		"grid aspect-[210/297] w-18 place-items-center overflow-hidden rounded-sm border border-line bg-surface text-ink-3 sm:w-full sm:max-w-44 short-desktop:max-w-36",
	featuredDetails: "grid min-w-0 gap-2 sm:self-end",
	featuredHeading: "flex min-w-0 items-start justify-between gap-2",
	featuredTitle: "min-w-0 type-title-s text-ink",
	featuredTitleLink: "line-clamp-2 text-start wrap-anywhere hover:underline",
	featuredActions: "flex min-w-0 flex-wrap items-center gap-2 max-sm:flex-1 max-sm:[&>*]:flex-1",
	featuredActionRow: "flex items-center justify-between gap-2 max-sm:col-span-full sm:self-start",
	featuredDate: "w-fit type-metadata text-ink-2",
	featuredIdentity: "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1",
	featuredPerson: "type-metadata text-ink-2 wrap-anywhere",
	shortcutGrid: "grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3",
	shortcut:
		"grid h-full min-w-0 content-start gap-2 rounded-xl border border-line bg-chrome p-3 text-start hover:border-line-2 hover:bg-hover focus-visible:focus-outline",
	shortcutIcon:
		"grid size-8 place-items-center rounded-[var(--lab-icon-radius,var(--radius-lg))] bg-accent-soft text-accent-text",
	shortcutTitle: "type-label text-ink",
	shortcutDescription: "type-metadata text-ink-2",
	cue: "flex min-w-0 items-center gap-2.5 pe-12",
	iconTile:
		"grid size-9 shrink-0 place-items-center rounded-[var(--lab-icon-radius,var(--radius-lg))] bg-sunken text-ink-2 [background-color:color-mix(in_srgb,var(--document-accent,var(--sunken))_12%,var(--surface))]",
	title: "min-w-0 type-label text-ink",
	titleLink:
		"line-clamp-2 text-start wrap-anywhere outline-none after:absolute after:inset-0 after:z-1 after:rounded-2xl focus-visible:after:focus-outline",
	metadata: "flex flex-wrap items-center gap-1",
	application: "grid min-w-0 gap-0.5 type-metadata text-ink-2",
	applicationName: "line-clamp-2 wrap-anywhere",
	stage: "inline-flex items-center gap-1 text-ink-3",
	stageDot: "size-1.5 shrink-0 rounded-full",
	date: "relative z-10 mt-auto w-fit pe-8 type-metadata text-ink-3",
	controls: "absolute end-2 top-2 z-10",
	selection: "absolute end-3 bottom-3 z-10",
	indicators: "flex flex-wrap items-center gap-1",
	section: "grid gap-3",
	sectionHeading: "flex items-center gap-2 type-section text-ink",
	sections: "grid gap-8 [&>section+section]:border-t [&>section+section]:border-line [&>section+section]:pt-8",
	identity: "flex min-w-0 items-center gap-2.5",
	typeColumn: "w-36 px-2 text-start type-metadata text-ink-2 max-sm:w-20",
	rowTitle: "min-w-0 line-clamp-2 text-start type-body font-semibold wrap-anywhere hover:underline max-sm:min-h-[2lh]",
	rowMetadata: "mt-1 grid min-w-0 gap-1",
	mobileDetails: "grid gap-1 type-metadata text-ink-3 sm:hidden",
	applicationCell: "px-2 type-body text-ink-2 max-sm:hidden",
	editedCell: "px-2 type-body whitespace-nowrap text-ink-3 max-sm:hidden",
	trashRow:
		"collection-list-row grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border border-line bg-surface p-4 xl:grid-cols-[auto_minmax(0,1fr)_auto_auto]",
	trashSelection: "self-start xl:self-center",
	trashName: "min-w-0",
	trashIdentity: "flex min-w-0 items-center gap-3",
	trashRetention: "col-start-2 xl:col-start-auto",
	trashActions: "col-span-full xl:col-span-1",
	headerRow: "border-b border-line",
	row: "h-16 border-b border-line",
	cell: "py-3 ps-3 pe-2",
};
