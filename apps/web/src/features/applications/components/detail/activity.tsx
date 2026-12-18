import type { Application } from "../../types";
import type { ApplicationTimelineEntry, InterviewTimelineEntry } from "@reactive-resume/schema/applications/data";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@reactive-resume/ui/components/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@reactive-resume/ui/components/dropdown-menu";
import { FieldError } from "@reactive-resume/ui/components/field-error";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SectionCard, SectionCardTitle } from "@reactive-resume/ui/components/section-card";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { useSubmitValidation } from "@reactive-resume/ui/hooks/use-submit-validation";
import { presentActivity } from "../../activity-presentation";
import { interviewKindOf, interviewTypeLabel } from "../../interviews";
import { getStageColor, getStageLabel } from "../../stages";
import { useInvalidateApplications } from "../../use-application-actions";
import { useApplicationNotes } from "../application-notes";
import { ApplicationText } from "../application-text";
import { NoteComposer } from "./note-composer";
import { CalendarDateInput } from "@/components/input/calendar-date-input";
import { useClosingValue } from "@/hooks/use-closing-value";
import { useConfirm } from "@/hooks/use-confirm";
import { formatInterfaceDate } from "@/libs/locale";
import { orpc } from "@/libs/orpc/client";

const byNewest = (a: ApplicationTimelineEntry, b: ApplicationTimelineEntry) =>
	new Date(b.at).getTime() - new Date(a.at).getTime();

const dateInputValue = (value: Date | string) => {
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};

type ActivityProps = {
	application: Application;
	onOpenInterview: (interview: InterviewTimelineEntry) => void;
};

function TimelineNote({ text }: { text: string }) {
	const id = useId();
	const [expanded, setExpanded] = useState(false);
	const canExpand = text.length > 240 || text.split("\n").length > 4;

	return (
		<div className="grid justify-items-start gap-1">
			<ApplicationText
				as="p"
				id={id}
				className={
					canExpand && !expanded
						? "line-clamp-4 w-full wrap-anywhere whitespace-pre-wrap"
						: "w-full wrap-anywhere whitespace-pre-wrap"
				}
			>
				{text}
			</ApplicationText>
			{canExpand && (
				<Button
					variant="link"
					size="link-touch"
					aria-controls={id}
					aria-expanded={expanded}
					onClick={() => setExpanded(!expanded)}
				>
					{expanded ? <Trans>Show less</Trans> : <Trans>Show more</Trans>}
				</Button>
			)}
		</div>
	);
}

/**
 * The timeline: stage changes, notes and interviews, newest first, with a note field on top. Each row's ⋯ edits its
 * date (and a note's text) or deletes it; the entry that anchors the current stage can't be deleted.
 */
export function Activity({ application, onOpenInterview }: ActivityProps) {
	const { i18n } = useLingui();
	const invalidate = useInvalidateApplications();
	const confirm = useConfirm();
	const id = useId();
	const legacy = useApplicationNotes(application);
	const [filter, setFilter] = useState<"all" | "note" | "interview" | "stage">("all");
	const [composerOpen, setComposerOpen] = useState(legacy.status !== "acknowledged" && Boolean(legacy.value));
	const noteTrigger = useRef<HTMLButtonElement>(null);
	const restoreNoteFocus = useRef(false);
	useEffect(() => {
		if (!composerOpen && restoreNoteFocus.current) {
			restoreNoteFocus.current = false;
			noteTrigger.current?.focus();
		}
	}, [composerOpen]);
	const closeComposer = () => {
		restoreNoteFocus.current = true;
		setComposerOpen(false);
	};
	const [mode, setMode] = useState<"new" | "legacy">(() => (legacy.status === "acknowledged" ? "new" : "legacy"));
	const [editing, setEditing] = useState<{ entry: ApplicationTimelineEntry; date: string; text: string } | null>(null);
	const editValidation = useSubmitValidation({
		[`${id}-date`]: editing && !editing.date ? t`Choose a date.` : undefined,
		[`${id}-text`]: editing?.entry.type === "note" && !editing.text.trim() ? t`Enter a note.` : undefined,
	});
	// Closing keeps the entry's title and fields on screen until the dialog has faded out.
	const [shownEdit, onEditOpenChangeComplete] = useClosingValue(editing);

	const onError = () => toast.add({ type: "error", description: t`Couldn't update the timeline. Try again.` });
	const updateEntry = useMutation({
		...orpc.applications.updateTimelineEntry.mutationOptions(),
		onSuccess: () => {
			invalidate(application.id);
			setEditing(null);
		},
		onError,
	});
	const deleteEntry = useMutation({
		...orpc.applications.deleteTimelineEntry.mutationOptions(),
		onSuccess: () => invalidate(application.id),
		onError,
	});

	const sorted = [...application.activity].sort(byNewest);
	const anchorId = sorted.find((entry) => entry.type === "stage" && entry.stage === application.status)?.id;
	const [now, setNow] = useState(() => new Date());
	useEffect(() => {
		const timer = setInterval(() => setNow(new Date()), 60000);
		return () => clearInterval(timer);
	}, []);
	const presentation = presentActivity(application.activity, now).filter(
		({ entry }) => filter === "all" || entry.type === filter,
	);
	const formatDate = (value: Date | string, withTime: boolean, timezone?: string) =>
		formatInterfaceDate(value, i18n.locale, {
			month: "short",
			day: "numeric",
			// Stage and note entries are whole days, stored at noon UTC.
			...(withTime ? { hour: "2-digit", minute: "2-digit", timeZone: timezone } : { timeZone: "UTC" }),
		});

	const describe = (entry: ApplicationTimelineEntry) => {
		if (entry.type === "stage")
			return { dot: getStageColor(entry.stage), text: t`Moved to ${getStageLabel(entry.stage)}` };
		if (entry.type === "note") return { dot: "var(--ink-3)", text: entry.text };
		const kind = interviewKindOf(entry.kind);
		return { dot: kind?.color ?? "var(--ink-3)", text: t`${interviewTypeLabel(entry.kind)} interview` };
	};

	return (
		<SectionCard aria-labelledby="application-activity">
			<div className="flex items-center justify-between gap-3">
				<SectionCardTitle as="h2" id="application-activity" tabIndex={-1} className="scroll-mt-(--app-toolbar-height)">
					<Trans>Activity</Trans>
				</SectionCardTitle>
				<NativeSelect
					fit="content"
					aria-label={t`Activity type`}
					value={filter}
					onChange={(event) => setFilter(event.target.value as typeof filter)}
				>
					<option value="all">{t`All activity`}</option>
					<option value="note">{t`Notes`}</option>
					<option value="interview">{t`Interviews`}</option>
					<option value="stage">{t`Stages`}</option>
				</NativeSelect>
			</div>
			{!(composerOpen && mode === "new") && (
				<Button
					ref={noteTrigger}
					variant="secondary"
					size="sm"
					className="w-fit justify-start"
					onClick={() => {
						setMode("new");
						setComposerOpen(true);
					}}
				>
					<Icon name="plus" />
					<Trans>Add a note</Trans>
				</Button>
			)}
			<NoteComposer
				application={application}
				legacy={legacy}
				mode={mode}
				onModeChange={setMode}
				open={composerOpen}
				onClose={closeComposer}
			/>
			{(application.notes || legacy.value) && (
				<article className="grid gap-2 border-t border-line-1 pt-3">
					<div className="flex items-center justify-between gap-2">
						<h3 className="type-label">
							<Trans>Application note</Trans>
						</h3>
						<Button
							variant="quiet"
							size="icon-compact"
							aria-label={t`Edit application note`}
							onClick={() => {
								setMode("legacy");
								setComposerOpen(true);
							}}
						>
							<Icon name="pencil-simple" />
						</Button>
					</div>
					<ApplicationText as="p" className="type-body wrap-anywhere whitespace-pre-wrap">
						{application.notes}
					</ApplicationText>
				</article>
			)}

			{presentation.length === 0 && (
				<div className="grid gap-2 py-3">
					<p className="type-body text-ink-2">
						{filter !== "all" ? <Trans>No activity matches this filter</Trans> : <Trans>No activity yet</Trans>}
					</p>
					{filter !== "all" && (
						<Button variant="secondary" onClick={() => setFilter("all")}>
							<Trans>Clear filter</Trans>
						</Button>
					)}
				</div>
			)}
			<ol className="grid divide-y divide-line-1">
				{presentation.map(({ entry, upcoming, fromStage }) => {
					const { dot, text } = describe(entry);
					return (
						<li key={entry.id} data-entry-id={entry.id} className="group/entry flex items-start gap-3 py-4 type-body">
							<span className="flex shrink-0 flex-col items-center gap-2 self-stretch after:w-px after:flex-1 after:bg-line-1 group-last/entry:after:hidden">
								<Icon
									name={
										entry.type === "interview"
											? "calendar-dots"
											: entry.type === "note"
												? "note-pencil"
												: "chart-line-up"
									}
									className="shrink-0"
									style={{ color: dot }}
								/>
							</span>
							<div className="grid min-w-0 flex-1 gap-1">
								<div className="flex flex-col items-start justify-between gap-x-3 gap-y-1 sm:flex-row sm:flex-wrap sm:items-baseline">
									<h3 className="min-w-0 type-label">
										{entry.type === "note" ? (
											<Trans>Note</Trans>
										) : entry.type === "interview" ? (
											<Button
												variant="link"
												className="justify-start text-start underline underline-offset-4"
												onClick={() => onOpenInterview(entry)}
											>
												{text}
											</Button>
										) : fromStage ? (
											<span className="inline-flex flex-wrap items-center gap-1">
												<span>{getStageLabel(fromStage)}</span>
												<Icon name="arrow-right" />
												<span>{getStageLabel(entry.stage)}</span>
											</span>
										) : (
											text
										)}
									</h3>
									<time dateTime={new Date(entry.at).toISOString()} className="type-metadata text-ink-3">
										{formatDate(
											entry.at,
											entry.type === "interview",
											entry.type === "interview" ? entry.timezone : undefined,
										)}
									</time>
								</div>
								{entry.type === "note" && <TimelineNote text={entry.text} />}
								{entry.type === "interview" && (
									<p className="type-metadata text-ink-3">
										<bdi dir="ltr">{entry.timezone}</bdi> · {entry.durationMinutes} <Trans>minutes</Trans>
									</p>
								)}
								{entry.type === "interview" && upcoming && (
									<p className="type-metadata text-ink-2">
										<Trans>Upcoming interview</Trans>
									</p>
								)}
								{entry.type === "interview" && (
									<>
										<ApplicationText as="p" className="type-metadata text-ink-2">
											{entry.location}
										</ApplicationText>
										{entry.participants.length > 0 && (
											<p dir="auto" className="type-metadata text-ink-2">
												{entry.participants
													.map((participant) => [participant.name, participant.role].filter(Boolean).join(" · "))
													.join(" / ")}
											</p>
										)}
										{entry.notes && <TimelineNote text={entry.notes} />}
									</>
								)}
							</div>
							<DropdownMenu>
								<DropdownMenuTrigger
									render={<IconButton icon="dots-three" label={t`Options for this entry`} className="text-ink-3" />}
								/>
								<DropdownMenuContent align="end">
									{entry.type === "interview" ? (
										<DropdownMenuItem onClick={() => onOpenInterview(entry)}>
											<Trans>Edit interview</Trans>
										</DropdownMenuItem>
									) : (
										<DropdownMenuItem
											onClick={() =>
												setEditing({
													entry,
													date: dateInputValue(entry.at),
													text: entry.type === "note" ? entry.text : "",
												})
											}
										>
											<Trans context="applications.activity.edit">Edit</Trans>
										</DropdownMenuItem>
									)}
									<DropdownMenuItem
										variant="destructive"
										disabled={entry.id === anchorId || deleteEntry.isPending}
										onClick={async () => {
											const confirmed = await confirm(t`Delete this entry?`, {
												description: t`This entry will be permanently removed from your activity.`,
												confirmText: t`Delete`,
												variant: "danger",
											});
											if (confirmed) deleteEntry.mutate({ id: application.id, entryId: entry.id });
										}}
									>
										<Trans context="applications.actions.delete">Delete</Trans>
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</li>
					);
				})}
			</ol>

			<Dialog
				open={editing !== null}
				onOpenChange={(open) => !open && setEditing(null)}
				onOpenChangeComplete={onEditOpenChangeComplete}
			>
				<DialogContent className="sm:max-w-sm">
					<DialogHeader>
						<DialogTitle>
							{shownEdit?.entry.type === "note" ? <Trans>Edit note</Trans> : <Trans>Edit date</Trans>}
						</DialogTitle>
						<DialogDescription className="sr-only">
							<Trans>Change this timeline entry.</Trans>
						</DialogDescription>
					</DialogHeader>
					{shownEdit && (
						<form
							noValidate
							id={`${id}-edit-form`}
							className="grid gap-3"
							onSubmit={(event) => {
								event.preventDefault();
								if (!editing || !editValidation.validate() || updateEntry.isPending) return;
								updateEntry.mutate({
									id: application.id,
									entryId: editing.entry.id,
									date: editing.date,
									...(editing.entry.type === "note" && editing.text.trim() ? { text: editing.text.trim() } : {}),
								});
							}}
						>
							{shownEdit.entry.type === "note" && (
								<Textarea
									dir="auto"
									id={`${id}-text`}
									aria-required
									aria-invalid={!!editValidation.errors[`${id}-text`]}
									aria-describedby={`${id}-text-error`}
									aria-label={t`Note`}
									rows={3}
									value={shownEdit.text}
									onChange={(event) => {
										const text = event.target.value;
										setEditing((current) => current && { ...current, text });
									}}
								/>
							)}
							<CalendarDateInput
								id={`${id}-date`}
								aria-required
								aria-invalid={!!editValidation.errors[`${id}-date`]}
								aria-describedby={`${id}-date-error`}
								label={t`Date`}
								value={shownEdit.date}
								onChange={(date) => {
									setEditing((current) => current && { ...current, date });
								}}
							/>
							<FieldError id={`${id}-date-error`}>{editValidation.errors[`${id}-date`]}</FieldError>
							<FieldError id={`${id}-text-error`}>{editValidation.errors[`${id}-text`]}</FieldError>
						</form>
					)}
					<DialogFooter>
						<Button variant="secondary" onClick={() => setEditing(null)}>
							<Trans>Cancel</Trans>
						</Button>
						<Button
							type="submit"
							form={`${id}-edit-form`}
							disabled={updateEntry.isPending}
							loading={updateEntry.isPending}
						>
							<Trans>Save</Trans>
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</SectionCard>
	);
}
