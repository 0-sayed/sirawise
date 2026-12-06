import { badgeVariants } from "./badge";
import { buttonVariants } from "./button";
import { CollectionGrid, CollectionGridGroup, SectionCollection } from "./collection-grid";
import { DataTable } from "./data-table";
import { documentCardLayout } from "./document-card-layout";
import { EmptyState } from "./empty-state";
import { SectionCard, SectionCardHeader, SectionCardRow } from "./section-card";
import { Skeleton, SkeletonText } from "./skeleton";

export type SkeletonShape =
	| "badge"
	| "control"
	| "rows"
	| "settings"
	| "settings-page"
	| "card"
	| "form"
	| "conversation"
	| "sections"
	| "document-groups"
	| "workspace-documents"
	| "documents"
	| "document-rows"
	| "board"
	| "insights"
	| "editor"
	| "preview";

type ProfileSectionsSkeletonProps = {
	emptyLabel: string;
	noticeLabel: string;
	noticeHint: string;
};

/** Use localized empty copy for natural wrapping, without reserving fictitious entries. */
export function ProfileSectionsSkeleton({ emptyLabel, noticeLabel, noticeHint }: ProfileSectionsSkeletonProps) {
	return (
		<SectionCollection>
			{Array.from({ length: 5 }, (_, index) => (
				<SectionCard key={index}>
					<SectionCardHeader>
						<Skeleton className="box-content size-4.5 p-2" />
						<Skeleton className="h-lh w-1/2 type-section" />
					</SectionCardHeader>
					<EmptyState
						density="compact"
						icon="plus"
						title={
							<Skeleton as="span" className="text-transparent">
								{index === 4 ? noticeLabel : emptyLabel}
							</Skeleton>
						}
						description={
							index === 4 ? (
								<Skeleton as="span" className="text-transparent">
									{noticeHint}
								</Skeleton>
							) : undefined
						}
						actions={
							<div className={buttonVariants({ variant: "secondary" })}>
								<Skeleton className="h-lh w-24" />
							</div>
						}
					/>
				</SectionCard>
			))}
		</SectionCollection>
	);
}

/** Shapes share the actual collection/card layout owners, never screen-specific pixel geometry. */
export function SkeletonContent({
	shape = "rows",
	count: requestedCount,
}: {
	shape?: SkeletonShape;
	count?: number | undefined;
}) {
	const count = requestedCount ?? (shape === "settings" ? 1 : 3);
	if (shape === "badge") return <Skeleton as="span" className="inline-block h-6 w-6 rounded-full align-middle" />;
	if (shape === "control") return <Skeleton className="h-11 w-full" />;
	if (shape === "document-groups" || shape === "workspace-documents")
		return (
			<div className={documentCardLayout.sections}>
				<section className={documentCardLayout.section}>
					<div className={documentCardLayout.sectionHeading}>
						<Skeleton className="h-lh w-24" />
					</div>
					{shape === "workspace-documents" && (
						<div data-slot="document-skeleton" data-layout="featured" className={documentCardLayout.featuredSurface}>
							<div className={documentCardLayout.featuredPreview}>
								<Skeleton className={documentCardLayout.featuredPaper} />
							</div>
							<div className={documentCardLayout.featuredDetails}>
								<div className={documentCardLayout.featuredHeading}>
									<Skeleton className="h-lh w-1/2 type-title-s" />
									<Skeleton className={buttonVariants({ size: "icon-lg", variant: "ghost" })} />
								</div>
								<Skeleton className={badgeVariants()} />
								<Skeleton className="h-lh w-24 type-metadata" />
							</div>
							<div className={documentCardLayout.featuredActionRow}>
								<div className={documentCardLayout.featuredActions}>
									<Skeleton className={buttonVariants({ size: "toolbar" })} />
									<Skeleton className={buttonVariants({ size: "toolbar", variant: "control" })} />
								</div>
							</div>
						</div>
					)}
					<SkeletonContent shape="documents" count={shape === "workspace-documents" ? count - 1 : count} />
				</section>
			</div>
		);
	if (shape === "documents")
		return (
			<CollectionGrid>
				{Array.from({ length: count }, (_, index) => (
					<div key={index} data-slot="document-skeleton" className={documentCardLayout.surface({ library: true })}>
						<div data-slot="document-skeleton-identity" className={documentCardLayout.cue}>
							<Skeleton className={documentCardLayout.iconTile} />
							<Skeleton className="h-lh w-1/2 type-metadata" />
						</div>
						<div data-slot="document-skeleton-title" className={documentCardLayout.title}>
							<Skeleton className="h-lh w-full" />
						</div>
						<div className={documentCardLayout.controls}>
							<Skeleton className={buttonVariants({ size: "icon-lg", variant: "ghost" })} />
						</div>
						<div data-slot="document-skeleton-metadata" className={documentCardLayout.metadata}>
							<Skeleton className={badgeVariants()} />
						</div>
						<div className={documentCardLayout.application}>
							<Skeleton className="h-lh w-3/4" />
						</div>
						<div data-slot="document-skeleton-date" className={documentCardLayout.date}>
							<Skeleton className="h-lh w-24" />
						</div>
					</div>
				))}
			</CollectionGrid>
		);
	if (shape === "document-rows")
		return (
			<DataTable className="table-fixed">
				<thead>
					<tr className={documentCardLayout.headerRow}>
						<th className="w-10 ps-3" />
						<th className="h-10" />
						<th className={documentCardLayout.typeColumn} />
						<th className="w-1/4 px-2 max-sm:hidden" />
						<th className="w-28 px-2 max-sm:hidden" />
						<th className="w-12" />
					</tr>
				</thead>
				<tbody>
					{Array.from({ length: count }, (_, index) => (
						<tr key={index} className={documentCardLayout.row}>
							<td className="w-10 ps-3" />
							<td className={documentCardLayout.cell}>
								<span className={documentCardLayout.identity}>
									<Skeleton className="size-4 shrink-0" />
									<Skeleton className="h-lh w-1/3 type-body max-sm:h-[2lh]" />
								</span>
								<div className={documentCardLayout.rowMetadata}>
									<div className={documentCardLayout.metadata}>
										<Skeleton className={badgeVariants({ variant: "neutral" })} />
									</div>
									<div className={documentCardLayout.mobileDetails}>
										<Skeleton className="h-lh w-1/2" />
										<Skeleton className="h-lh w-1/3" />
									</div>
								</div>
							</td>
							<td className={documentCardLayout.typeColumn} />
							<td className={documentCardLayout.applicationCell} />
							<td className={documentCardLayout.editedCell} />
							<td className="w-10 pe-2 text-end">
								<Skeleton className={buttonVariants({ size: "icon-sm", variant: "ghost" })} />
							</td>
						</tr>
					))}
				</tbody>
			</DataTable>
		);
	if (shape === "sections") {
		const cards = Array.from({ length: count }, (_, index) => (
			<SectionCard key={index}>
				<SectionCardHeader>
					<Skeleton className="size-9" />
					<Skeleton className="h-6 w-1/2" />
				</SectionCardHeader>
				<SectionCardRow>
					<SkeletonText lines={3} />
				</SectionCardRow>
				<Skeleton className="h-9 w-1/3" />
			</SectionCard>
		));
		return (
			<CollectionGrid variant="sections">
				<div className="grid content-start gap-4">{cards.slice(0, 2)}</div>
				<CollectionGridGroup>
					<div className="grid content-start gap-4">{cards.slice(2, 4)}</div>
					{cards.slice(4)}
				</CollectionGridGroup>
			</CollectionGrid>
		);
	}
	if (shape === "settings-page")
		return (
			<div className="form-content grid gap-6">
				<Skeleton className="h-6 w-1/3" />
				<div className="flex items-center gap-3">
					<Skeleton className="size-16 rounded-full" />
					<div className="flex-1">
						<SkeletonText lines={2} />
					</div>
				</div>
				<div className="grid gap-4 sm:grid-cols-2">
					{Array.from({ length: 3 }, (_, index) => (
						<div key={index} className={index === 2 ? "sm:col-span-2" : undefined}>
							<SkeletonContent shape="form" count={1} />
						</div>
					))}
				</div>
				<Skeleton className="h-6 w-1/3" />
				<SkeletonContent shape="settings" count={4} />
				<Skeleton className="h-6 w-1/3" />
				<SkeletonContent shape="settings" count={2} />
				<Skeleton className="h-6 w-1/3" />
				<SkeletonContent shape="settings" count={1} />
			</div>
		);
	if (shape === "preview")
		return (
			<div className="skeleton-preview grid aspect-page w-full content-start gap-6 p-8">
				<SkeletonText lines={2} />
				<SkeletonText lines={6} />
				<SkeletonText lines={6} />
			</div>
		);
	if (shape === "editor")
		return (
			<div className="grid h-svh grid-rows-[var(--editor-bar)_minmax(0,1fr)] overflow-hidden bg-bg">
				<div className="flex items-center justify-between gap-4 border-b border-line p-3">
					<Skeleton className="h-9 w-24" />
					<Skeleton className="h-9 w-1/3" />
					<Skeleton className="h-9 w-24" />
				</div>
				<div className="grid min-h-0 lg:grid-cols-[var(--editor-panel)_minmax(0,1fr)]">
					<div className="grid content-start gap-4 overflow-hidden border-e border-line p-4">
						<SkeletonContent shape="form" count={6} />
					</div>
					<div className="bg-canvas hidden overflow-hidden p-6 lg:block">
						<SkeletonContent shape="preview" />
					</div>
				</div>
			</div>
		);
	if (shape === "board")
		return (
			<div className="flex h-full min-h-96 gap-3 overflow-hidden pb-4">
				{Array.from({ length: count }, (_, index) => (
					<div key={index} className="grid w-68 shrink-0 content-start gap-3 rounded-xl bg-sunken p-3">
						<Skeleton className="h-6 w-2/3" />
						<SkeletonContent shape="card" />
						<SkeletonContent shape="card" />
					</div>
				))}
			</div>
		);
	if (shape === "insights")
		return (
			<div className="grid gap-4">
				<div className="insights-summary">
					{Array.from({ length: 3 }, (_, index) => (
						<div key={index}>
							<SkeletonText lines={3} />
						</div>
					))}
				</div>
				<div className="insights-grid">
					{Array.from({ length: 4 }, (_, index) => (
						<SectionCard key={index}>
							<Skeleton className="h-lh w-2/3 type-section" />
							<Skeleton className="h-56" />
						</SectionCard>
					))}
				</div>
			</div>
		);
	if (shape === "card")
		return (
			<SectionCard>
				<Skeleton className="h-6 w-2/3" />
				<SkeletonText />
				<Skeleton className="h-9 w-1/3" />
			</SectionCard>
		);
	if (shape === "form")
		return (
			<div className="grid gap-4">
				{Array.from({ length: count }, (_, index) => (
					<div key={index} className="grid gap-2">
						<Skeleton className="h-4 w-1/3" />
						<Skeleton className="h-11" />
					</div>
				))}
			</div>
		);
	if (shape === "conversation")
		return (
			<div className="grid min-h-40 flex-1 content-start gap-6 p-4">
				<SkeletonText lines={2} />
				<div className="ms-auto w-2/3">
					<SkeletonText />
				</div>
				<SkeletonText lines={4} />
			</div>
		);
	return (
		<div className="grid divide-y divide-line">
			{Array.from({ length: count }, (_, index) => (
				<div key={index} className="flex min-h-14 items-center gap-3 py-3">
					<div className="min-w-0 flex-1">
						<SkeletonText lines={shape === "settings" ? 2 : 1} />
					</div>
					{shape === "settings" && <Skeleton className="h-9 w-24" />}
				</div>
			))}
		</div>
	);
}
