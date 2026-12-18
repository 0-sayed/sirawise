import type { PageSettings } from "./entries";
import type { Entry, WriteSection } from "./model";
import type { MessageDescriptor } from "@lingui/core";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { msg, t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import { BackNavigation } from "@reactive-resume/ui/components/back-navigation";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Collapsible, CollapsibleContent } from "@reactive-resume/ui/components/collapsible";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@reactive-resume/ui/components/dropdown-menu";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { Sheet, SheetContent, SheetTitle } from "@reactive-resume/ui/components/sheet";
import { toast } from "@reactive-resume/ui/components/toast";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { cn } from "@reactive-resume/utils/style";
import { useEditorStore } from "../store";
import { EntryFields } from "./entries";
import { useEntry, useEntryWriter } from "./fields";
import { createEntry, describeEntry, getEntries, getPrimaryField, isDraftEntry } from "./model";
import { entryElementId, entryScreenId, keepOpenedEntryInView } from "./reveal";
import { useSectionTitle } from "./section-row";
import { useCurrentResume, useResumeStore, useUpdateResumeData } from "@/features/resume/builder/draft";
import { DRAG_SETTLE } from "@/libs/motion";
import { getCompatibleMoveTargets, getSourceSectionTitle, moveItem } from "@/libs/resume/move-item";

const DRAFT_HINTS: Record<string, MessageDescriptor> = {
	company: msg`Appears on the page once it has a company.`,
	school: msg`Appears on the page once it has a school.`,
	name: msg`Appears on the page once it has a name.`,
	language: msg`Appears on the page once it has a language.`,
	title: msg`Appears on the page once it has a title.`,
	organization: msg`Appears on the page once it has an organization.`,
	network: msg`Appears on the page once it has a network.`,
};

type EntryCardProps = {
	section: WriteSection;
	entryId: string;
	index: number;
	count: number;
	page: PageSettings;
	locked: boolean;
	/** ⌥↑ / ⌥↓ on the title. */
	onMove: (entryId: string, direction: "up" | "down") => void;
};

/**
 * An entry in the outline. Collapsed: its title and "company · location · dates". Open (one at a time, the
 * editor's selection): its fields, saved as you type. Deleting is immediate, with Undo in the toast.
 */
export function EntryCard({ section, entryId, index, count, page, locked, onMove }: EntryCardProps) {
	const { i18n } = useLingui();
	const entry = useEntry(section.id, entryId);
	const write = useEntryWriter(section.id, entryId);
	const open = useEditorStore((state) => state.selection?.kind === "item" && state.selection.itemId === entryId);
	const autoFocus = useEditorStore((state) => state.focusEntryId === entryId);
	const select = useEditorStore((state) => state.select);
	const { setNodeRef, transform, transition, isDragging, attributes, listeners } = useSortable({
		id: entryId,
		disabled: locked,
		transition: DRAG_SETTLE,
	});
	const isPhone = useBreakpoint() === "mobile";
	const entryTrigger = useRef<HTMLButtonElement>(null);

	// The first field took focus as it mounted; later openings shouldn't steal focus again.
	useEffect(() => {
		if (autoFocus) useEditorStore.getState().setFocusEntry(null);
	}, [autoFocus]);

	if (!entry) return null;

	const { title, meta } = describeEntry(section.type, entry, {
		locale: page.locale,
		format: page.dateFormat,
		presentLabel: t`Present`,
	});
	const draft = isDraftEntry(section.type, entry);
	const primaryField = getPrimaryField(section.type);
	const hint = draft && primaryField ? DRAFT_HINTS[primaryField] : undefined;

	const toggle = () => {
		select(open ? null : { kind: "item", sectionId: section.id, itemId: entryId });
		if (!open) keepOpenedEntryInView(entryId);
	};
	const fields = (
		<>
			{hint && <p className="col-span-full text-xs text-ink-3">{i18n._(hint)}</p>}
			<EntryFields type={section.type} entry={entry} write={write} page={page} autoFocus={autoFocus} />
		</>
	);

	const onTitleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
		event.preventDefault();
		onMove(entryId, event.key === "ArrowUp" ? "up" : "down");
	};

	return (
		<div
			ref={setNodeRef}
			id={entryElementId(entryId)}
			data-entry-id={entryId}
			style={{ transform: CSS.Translate.toString(transform), transition: transition }}
			className={cn(
				"group/entry relative rounded-lg border border-line bg-surface transition-[border-color,box-shadow] duration-quick ease-enter",
				open && "border-accent shadow-e1",
				isDragging && "z-10 bg-raised shadow-e2",
			)}
		>
			<div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-0.5 pe-1">
				{!locked && (
					<IconButton
						icon="dots-six-vertical"
						size="icon-compact"
						disclosure="hover"
						label={t`Reorder ${title || t`Untitled`}`}
						className="col-start-1 row-start-1 cursor-grab text-ink-3 group-hover/entry:opacity-100 active:cursor-grabbing"
						{...attributes}
						{...listeners}
					/>
				)}
				<button
					ref={entryTrigger}
					type="button"
					aria-expanded={open}
					aria-label={t`${title || t`Untitled`}, entry ${index + 1} of ${count}`}
					onClick={toggle}
					onKeyDown={onTitleKeyDown}
					className={cn(
						"col-start-2 row-start-1 grid min-w-0 rounded-lg pe-2 text-start",
						meta && "row-span-2 grid-rows-subgrid",
						locked ? "ps-3" : "ps-0.5",
					)}
				>
					<span data-slot="editor-entry-title" className="flex min-h-11 min-w-0 items-center gap-2">
						<span dir="auto" className={cn("truncate type-label", !title && "text-ink-3")}>
							{title || <Trans>Untitled</Trans>}
						</span>
						{draft && (
							<Badge variant="neutral" className="shrink-0">
								<Trans>Draft</Trans>
							</Badge>
						)}
						{entry.hidden && (
							<Badge variant="outline" className="shrink-0">
								<Trans>Hidden</Trans>
							</Badge>
						)}
					</span>
					{meta && (
						<span dir="auto" className="max-w-full truncate pb-2 type-metadata text-ink-3">
							{meta}
						</span>
					)}
				</button>

				{!locked && (
					<div className="col-start-3 row-start-1 flex items-center gap-0.5">
						{open && (
							<IconButton
								icon="trash"
								label={t`Delete entry`}
								size="icon-sm"
								variant="danger-soft"
								onClick={() => deleteEntry(section, entryId)}
							/>
						)}
						<EntryMenu section={section} entry={entry} />
					</div>
				)}
			</div>

			{!isPhone && (
				<Collapsible open={open}>
					<CollapsibleContent>
						<fieldset
							disabled={locked}
							className="editor-panel-fields m-0 grid min-w-0 gap-y-2.5 border-0 border-t border-line px-3 pt-3 pb-3.5"
						>
							{fields}
						</fieldset>
					</CollapsibleContent>
				</Collapsible>
			)}

			<AnimatePresence>
				{isPhone && (
					<PhoneEntryScreen
						entryId={entryId}
						open={open}
						entryTrigger={entryTrigger}
						key="entry"
						section={section}
						title={title}
						locked={locked}
						onDelete={() => deleteEntry(section, entryId)}
						onBack={() => select(null)}
					>
						{fields}
					</PhoneEntryScreen>
				)}
			</AnimatePresence>
		</div>
	);
}

type PhoneEntryScreenProps = {
	entryId: string;
	open: boolean;
	entryTrigger: RefObject<HTMLButtonElement | null>;
	section: WriteSection;
	title: string;
	locked: boolean;
	onBack: () => void;
	onDelete: () => void;
	children: ReactNode;
};

/** Phones: an open entry pushes in full screen, with a back label naming its section and 44px fields. */
function PhoneEntryScreen({
	entryId,
	section,
	title,
	locked,
	open,
	entryTrigger,
	onBack,
	onDelete,
	children,
}: PhoneEntryScreenProps) {
	const sectionTitle = useSectionTitle(section);
	const backButton = useRef<HTMLButtonElement>(null);
	return (
		<Sheet
			open={open}
			onOpenChange={(next) => {
				if (!next) onBack();
			}}
		>
			<SheetContent
				side="bottom"
				presentation="screen"
				showCloseButton={false}
				initialFocus={backButton}
				finalFocus={entryTrigger}
				className="gap-0 bg-surface"
			>
				<SheetTitle className="sr-only">{title || t`Untitled`}</SheetTitle>
				<div className="flex h-14 shrink-0 items-center gap-1 border-b border-line px-1.5">
					<BackNavigation ref={backButton} onClick={onBack}>
						{sectionTitle}
					</BackNavigation>
					<span className="min-w-0 flex-1" />
					{!locked && <IconButton icon="trash" label={t`Delete entry`} variant="danger-soft" onClick={onDelete} />}
				</div>
				<fieldset
					id={entryScreenId(entryId)}
					data-editor-section-scroll=""
					disabled={locked}
					className="m-0 grid min-w-0 flex-1 auto-rows-min gap-y-3 overflow-y-auto border-0 p-4"
				>
					{children}
				</fieldset>
			</SheetContent>
		</Sheet>
	);
}

function deleteEntry(section: WriteSection, entryId: string) {
	const { updateResumeData, undo } = useResumeStore.getState();
	updateResumeData(
		(draft) => {
			const entries = getEntries(draft, section);
			const index = entries.findIndex((entry) => entry.id === entryId);
			if (index !== -1) entries.splice(index, 1);
		},
		{ newStep: true },
	);
	useEditorStore.getState().select(null);
	toast.add({ description: t`Entry deleted`, actionProps: { children: t`Undo`, onClick: undo } });
}

type EntryMenuProps = { section: WriteSection; entry: Entry };

/** Hide from page, Duplicate, Move to… and Delete. */
function EntryMenu({ section, entry }: EntryMenuProps) {
	const resume = useCurrentResume();
	const updateResumeData = useUpdateResumeData();
	const customSectionId = section.kind === "custom" ? section.id : undefined;
	const moveTargets = useMemo(
		() => getCompatibleMoveTargets(resume.data, section.type, customSectionId),
		[resume.data, section.type, customSectionId],
	);
	const sourceTitle = useMemo(
		() => getSourceSectionTitle(resume.data, section.type, customSectionId),
		[resume.data, section.type, customSectionId],
	);

	const move = (target: Parameters<typeof moveItem>[1]["target"]) =>
		updateResumeData((draft) => moveItem(draft, { itemId: entry.id, type: section.type, customSectionId, target }), {
			newStep: true,
		});

	const duplicate = () => {
		const copy = { ...structuredClone(entry), id: createEntry(section.type).id } as Entry;
		updateResumeData(
			(draft) => {
				const entries = getEntries(draft, section);
				entries.splice(entries.findIndex((item) => item.id === entry.id) + 1, 0, copy);
			},
			{ newStep: true },
		);
		useEditorStore.getState().select({ kind: "item", sectionId: section.id, itemId: copy.id });
	};

	const toggleHidden = () =>
		updateResumeData(
			(draft) => {
				const target = getEntries(draft, section).find((item) => item.id === entry.id);
				if (target) target.hidden = !target.hidden;
			},
			{ newStep: true },
		);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={<IconButton icon="dots-three" label={t`Entry options`} size="icon-sm" className="text-ink-2" />}
			/>
			<DropdownMenuContent align="end" className="w-56">
				<DropdownMenuItem onClick={toggleHidden}>
					<Icon name={entry.hidden ? "eye" : "eye-slash"} />
					{entry.hidden ? <Trans>Show on page</Trans> : <Trans>Hide from page</Trans>}
				</DropdownMenuItem>
				<DropdownMenuItem onClick={duplicate}>
					<Icon name="copy" />
					<Trans>Duplicate</Trans>
				</DropdownMenuItem>
				<DropdownMenuSub>
					<DropdownMenuSubTrigger>
						<Icon name="arrow-right" />
						<Trans>Move to</Trans>
					</DropdownMenuSubTrigger>
					<DropdownMenuSubContent className="w-56">
						{moveTargets.map(({ pageIndex, sections }) => (
							<DropdownMenuSub key={pageIndex}>
								<DropdownMenuSubTrigger>
									<Icon name="file-text" />
									<Trans>Page {pageIndex + 1}</Trans>
								</DropdownMenuSubTrigger>
								<DropdownMenuSubContent>
									{sections.map(({ sectionId, sectionTitle }) => (
										<DropdownMenuItem key={sectionId} onClick={() => move({ type: "section", sectionId })}>
											{sectionTitle}
										</DropdownMenuItem>
									))}
									{sections.length > 0 && <DropdownMenuSeparator />}
									<DropdownMenuItem onClick={() => move({ type: "new-section", title: sourceTitle, pageIndex })}>
										<Icon name="plus" />
										<Trans>New section</Trans>
									</DropdownMenuItem>
								</DropdownMenuSubContent>
							</DropdownMenuSub>
						))}
						<DropdownMenuSeparator />
						<DropdownMenuItem onClick={() => move({ type: "new-page", title: sourceTitle })}>
							<Icon name="file-plus" />
							<Trans>New page</Trans>
						</DropdownMenuItem>
					</DropdownMenuSubContent>
				</DropdownMenuSub>
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive" onClick={() => deleteEntry(section, entry.id)}>
					<Icon name="trash" />
					<Trans>Delete</Trans>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
