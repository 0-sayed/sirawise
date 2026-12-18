import type { Entry } from "../editor/write/model";
import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useId, useRef, useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Disclosure, DisclosureContent, DisclosureSummary } from "@reactive-resume/ui/components/disclosure";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { SectionCard, SectionCardEmpty } from "@reactive-resume/ui/components/section-card";
import { toast } from "@reactive-resume/ui/components/toast";
import { useCurrentBuilderResumeSelector, useUpdateResumeData } from "../builder/draft";
import { captureUndoAction } from "../editor/undo-action";
import { EntryFields } from "../editor/write/entries";
import { useEntryWriter } from "../editor/write/fields";
import { appendBuiltinEntry, createEntry, describeEntry, isDraftEntry } from "../editor/write/model";

export type GuidedEntryType = "experience" | "projects" | "education" | "skills";

function entryCopy(type: Exclude<GuidedEntryType, "skills">) {
	switch (type) {
		case "experience":
			return { add: t`Add experience`, empty: t`Add a job, internship, or volunteer role.` };
		case "projects":
			return { add: t`Add project`, empty: null };
		case "education":
			return { add: t`Add education`, empty: t`Add a qualification or program you studied.` };
	}
}

export function GuidedEntries({ type, locked }: { type: Exclude<GuidedEntryType, "skills">; locked: boolean }) {
	const update = useUpdateResumeData();
	const [newEntryId, setNewEntryId] = useState<string>();
	const addButton = useRef<HTMLButtonElement>(null);
	const copy = entryCopy(type);

	return (
		<GuidedEntryList
			type={type}
			locked={locked}
			newEntryId={newEntryId}
			empty={copy.empty}
			onDelete={() => addButton.current?.focus()}
			renderFields={(entry) => (
				<GuidedFields type={type} entry={entry} autoFocus={entry.id === newEntryId} locked={locked} />
			)}
		>
			{!locked && (
				<Button
					ref={addButton}
					variant="secondary-accent"
					className="w-fit"
					onClick={() => {
						const entry = createEntry(type);
						update((draft) => appendBuiltinEntry(draft, type, entry), { newStep: true });
						setNewEntryId(entry.id);
					}}
				>
					<Icon name="plus" />
					{copy.add}
				</Button>
			)}
		</GuidedEntryList>
	);
}

function GuidedFields({
	type,
	entry,
	autoFocus,
	locked,
}: {
	type: Exclude<GuidedEntryType, "skills">;
	entry: Entry;
	autoFocus: boolean;
	locked: boolean;
}) {
	const write = useEntryWriter(type, entry.id);
	const page = useCurrentBuilderResumeSelector((resume) => resume.data.metadata.page);
	return (
		<EntryFields guided type={type} entry={entry} write={write} page={page} autoFocus={autoFocus} locked={locked} />
	);
}

export function GuidedEntryList({
	type,
	locked,
	newEntryId,
	empty,
	onDelete,
	renderFields,
	children,
}: {
	type: GuidedEntryType;
	locked: boolean;
	newEntryId?: string | undefined;
	empty?: string | null;
	onDelete: () => void;
	renderFields: (entry: Entry) => ReactNode;
	children?: ReactNode;
}) {
	const listId = useId();
	const entries: Entry[] = useCurrentBuilderResumeSelector((resume) => resume.data.sections[type].items);
	const page = useCurrentBuilderResumeSelector((resume) => resume.data.metadata.page);
	const update = useUpdateResumeData();

	function remove(id: string) {
		update(
			(draft) => {
				const items = draft.sections[type].items;
				const index = items.findIndex((item) => item.id === id);
				if (index >= 0) items.splice(index, 1);
			},
			{ newStep: true },
		);
		onDelete();
		toast.add({ description: t`Entry deleted`, actionProps: { children: t`Undo`, onClick: captureUndoAction() } });
	}

	return (
		<div className="grid min-w-0 gap-3">
			{entries.length > 0 ? (
				<SectionCard variant="flush">
					{entries.map((entry) => {
						const { title, meta } = describeEntry(type, entry, {
							locale: page.locale,
							format: page.dateFormat,
							presentLabel: t`Present`,
						});
						return (
							<Disclosure
								key={entry.id}
								name={listId}
								open={entry.id === newEntryId || undefined}
								actions={
									!locked && (
										<IconButton
											icon="trash"
											variant="danger-soft"
											label={t`Delete entry`}
											onClick={() => remove(entry.id)}
										/>
									)
								}
							>
								<DisclosureSummary description={meta && <bdi dir="auto">{meta}</bdi>}>
									<bdi dir="auto" className="wrap-anywhere">
										{title || t`Untitled`}
									</bdi>
									{isDraftEntry(type, entry) && (
										<Badge variant="neutral">
											<Trans>Draft</Trans>
										</Badge>
									)}
									{entry.hidden && (
										<Badge variant="outline">
											<Trans>Hidden</Trans>
										</Badge>
									)}
								</DisclosureSummary>
								<DisclosureContent className="sm:grid-cols-2">{renderFields(entry)}</DisclosureContent>
							</Disclosure>
						);
					})}
				</SectionCard>
			) : empty ? (
				<SectionCardEmpty>{empty}</SectionCardEmpty>
			) : null}
			{children}
		</div>
	);
}
