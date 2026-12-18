import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { BackNavigation } from "@reactive-resume/ui/components/back-navigation";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { useSkeletonLoading } from "@reactive-resume/ui/components/skeleton";
import { useBatchActions } from "./document-actions";
import { LibraryError } from "./library-error";
import { TrashDocumentRow } from "./trash-row";
import { PageHeader } from "@/components/layout/page-header";
import { SelectionBar, SelectionBarAction } from "@/components/layout/selection-bar";
import { QuerySkeleton } from "@/components/query-skeleton";
import { orpc } from "@/libs/orpc/client";

const noop = () => undefined;

/** Trash: documents stay 30 days, then go for good. Restore, or Delete now after one confirmation. */
export function TrashPage() {
	const {
		data: documents,
		isPending,
		isError,
		isFetching,
		refetch,
	} = useQuery(orpc.documents.list.queryOptions({ input: { trashed: true } }));

	const [selection, setSelection] = useState<Set<string>>(new Set());
	const selectAllControl = useRef<HTMLSpanElement>(null);
	const selectAllId = useId();
	const selectAllLabel = t({ message: "Select all trash", context: "trash.selection.all" });
	const [busy, setBusy] = useState(false);
	const actions = useBatchActions();
	const selected = documents?.filter((document) => selection.has(`${document.type}:${document.id}`)) ?? [];
	const count = selected.length;
	const batch = async (action: "restore" | "purge" | "empty") => {
		if (busy) return;
		setBusy(true);
		try {
			if (action === "restore") await actions.restore(selected);
			else await actions.purge(action === "empty" ? (documents ?? []) : selected, action === "empty");
		} finally {
			setBusy(false);
		}
	};
	const skeletonWait1 = useSkeletonLoading(isPending);
	return (
		<div className="contents">
			<PageHeader
				layout="inline"
				backOnlyOnMobile
				back={
					<BackNavigation render={<Link to="/dashboard" />}>
						<Trans>Back to documents</Trans>
					</BackNavigation>
				}
				title={<Trans>Trash</Trans>}
				description={<Trans>Items are deleted permanently after 30 days.</Trans>}
				actions={
					!skeletonWait1.pending &&
					documents &&
					documents.length > 0 && (
						<Button
							variant="secondary"
							size="sm"
							className={count > 0 ? "invisible" : undefined}
							disabled={busy || isError || count > 0}
							onClick={() => void batch("empty")}
						>
							<Icon name="trash" />
							<Trans context="trash.bulk.empty">Empty trash</Trans>
						</Button>
					)
				}
			/>

			{isError && <LibraryError trash retrying={isFetching} onRetry={() => void refetch()} />}

			{isError && !documents ? null : skeletonWait1.pending || isPending ? (
				<QuerySkeleton shape="rows" count={6} />
			) : documents?.length === 0 ? (
				<EmptyState
					icon="trash"
					title={<Trans>Trash is empty</Trans>}
					description={<Trans>Items you move here stay for 30 days.</Trans>}
				/>
			) : (
				<div className="grid min-w-0 gap-4" aria-busy={busy || undefined}>
					<div className="flex w-fit items-center gap-2 type-label">
						<Checkbox
							id={selectAllId}
							aria-label={selectAllLabel}
							ref={selectAllControl}
							checked={count === documents.length}
							indeterminate={count > 0 && count < documents.length}
							disabled={busy}
							onCheckedChange={(checked) => {
								setSelection(new Set(checked ? documents.map((document) => `${document.type}:${document.id}`) : []));
							}}
						/>
						<label htmlFor={selectAllId}>{selectAllLabel}</label>
					</div>
					<SelectionBar
						count={count}
						label={t`Selected documents`}
						onClear={() => {
							setSelection(new Set());
							selectAllControl.current?.focus();
						}}
					>
						<SelectionBarAction icon="arrow-counter-clockwise" disabled={busy} onClick={() => void batch("restore")}>
							<Trans context="trash.bulk.restore">Restore selected</Trans>
						</SelectionBarAction>
						<SelectionBarAction icon="trash" tone="danger" disabled={busy} onClick={() => void batch("purge")}>
							<Trans context="trash.bulk.purge">Delete selected forever</Trans>
						</SelectionBarAction>
					</SelectionBar>
					<SectionCard as="ul" variant="collection" aria-label={t`Trash`}>
						{documents?.map((document) => (
							<TrashDocumentRow
								key={`${document.type}:${document.id}`}
								document={document}
								disabled={busy}
								selected={selection.has(`${document.type}:${document.id}`)}
								onSelectedChange={(checked) =>
									setSelection((previous) => {
										const next = new Set(previous);
										const key = `${document.type}:${document.id}`;
										if (checked) next.add(key);
										else next.delete(key);
										return next;
									})
								}
								onTags={noop}
								onLink={noop}
							/>
						))}
					</SectionCard>
				</div>
			)}
		</div>
	);
}
