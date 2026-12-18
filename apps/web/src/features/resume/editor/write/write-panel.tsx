import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Alert, AlertDescription, AlertActions } from "@reactive-resume/ui/components/alert";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Kbd } from "@reactive-resume/ui/components/kbd";
import { toast } from "@reactive-resume/ui/components/toast";
import { CareerReuseNotice } from "../../import/career-reuse";
import { useEditorStore } from "../store";
import { AddSectionMenu, StartSuggestions } from "./add-section";
import { BasicsCard } from "./basics-card";
import { getOutlineRows, summarizeContent } from "./model";
import { Outline } from "./outline";
import { WriteStepper } from "./write-stepper";
import { useDialogStore } from "@/dialogs/store";
import { useAssistantCopy } from "@/features/assistant/copy.generated";
import {
	useCurrentBuilderResumeSelector,
	useCurrentResume,
	useIsResumeLocked,
	usePatchResume,
} from "@/features/resume/builder/draft";
import { getResumeErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

/**
 * Write: the Basics card, then the outline of sections in print order with their entries, then Add
 * section. Every field saves as you type; a locked resume shows the same panel read-only.
 */
export function WritePanel({ onFinish, notices }: { onFinish: () => void; notices: ReactNode }) {
	const copy = useAssistantCopy();
	const resumeId = useCurrentBuilderResumeSelector((resume) => resume.id);
	const locked = useIsResumeLocked();
	const locale = useCurrentBuilderResumeSelector((resume) => resume.data.metadata.page.locale);
	// The selector hook reads `undefined` as "no resume yet", so optional values need a fallback.
	const dateFormat = useCurrentBuilderResumeSelector((resume) => resume.data.metadata.page.dateFormat ?? null);
	const page = { locale, dateFormat: dateFormat ?? undefined };
	const added = useEditorStore((state) => state.addedSections);
	const isEmpty = useCurrentBuilderResumeSelector((resume) => getOutlineRows(resume.data, new Set(added)).length === 0);
	const openDialog = useDialogStore((state) => state.openDialog);
	const keys = <Kbd keys="Alt+ArrowUp/ArrowDown" />;

	return (
		<WriteStepper locked={locked} onFinish={onFinish}>
			<div className="grid gap-4 p-4">
				{notices}
				{locked && <LockedNote />}
				<ImportedNote />
				<CareerReuseNotice key={resumeId} available={isEmpty && !locked} />

				<BasicsCard locked={locked} />
				<Link
					to="/dashboard/resumes/$resumeId/job"
					search={{ origin: "write" }}
					params={{ resumeId }}
					className={buttonVariants({ variant: "secondary" })}
				>
					{copy("review.launch.cvJobLink")}
				</Link>

				<div>
					<div className="mb-1.5 grid gap-1 px-1 type-metadata text-ink-2">
						<p className="font-semibold">
							<Trans>Sections · print order</Trans>
						</p>
						{!locked && (
							<p data-slot="reorder-hint">
								<Trans>Drag or press {keys} to reorder</Trans>
							</p>
						)}
					</div>

					{isEmpty && !locked ? (
						<StartSuggestions onImport={() => openDialog("document.new", undefined)} />
					) : (
						<Outline locked={locked} page={page} />
					)}

					{!locked && <AddSectionMenu />}
				</div>

				<p className="px-1 text-xs leading-4 text-ink-3">
					<Trans>Hidden sections keep their content but aren't printed or shared. Fields save as you type.</Trans>
				</p>
			</div>
		</WriteStepper>
	);
}

/**
 * After an import (D2): what came in, and how many entries still ask for a look. The counts follow the resume,
 * so the note keeps up as flags are cleared; it stays until dismissed.
 */
function ImportedNote() {
	const { imported } = useSearch({ strict: false }) as { imported?: string };
	const navigate = useNavigate();
	const data = useCurrentBuilderResumeSelector((resume) => resume.data);
	const { sections, entries, toCheck } = summarizeContent(data);
	if (!imported) return null;

	const dismiss = () =>
		void navigate({
			to: ".",
			resetScroll: false,
			search: (previous: Record<string, unknown>) => ({ ...previous, imported: undefined }),
			replace: true,
		});

	return (
		<Alert variant="success">
			<Icon name="check-circle" size={20} />
			<AlertDescription>
				<span role="status">
					<Trans>Imported from {imported}.</Trans> <Plural value={sections} one="# section" other="# sections" />,{" "}
					<Plural value={entries} one="# entry" other="# entries" />.{" "}
					{toCheck > 0 ? (
						<Plural value={toCheck} one="# field needs a look." other="# fields need a look." />
					) : (
						<Trans>Review each section before using this resume.</Trans>
					)}
				</span>
			</AlertDescription>
			<AlertActions>
				<Button variant="secondary" onClick={dismiss}>
					<Icon name="x" />
					<Trans>Dismiss</Trans>
				</Button>
			</AlertActions>
		</Alert>
	);
}

/** Locked resumes read as they print; Unlock is one click and reversible. */
function LockedNote() {
	const resume = useCurrentResume();
	const patchResume = usePatchResume();
	const { mutate: setLocked, isPending } = useMutation(orpc.resume.setLocked.mutationOptions());

	const unlock = () =>
		setLocked(
			{ id: resume.id, isLocked: false },
			{
				onSuccess: () =>
					patchResume((draft) => {
						draft.isLocked = false;
					}),
				onError: (error) => toast.add({ type: "error", description: getResumeErrorMessage(error) }),
			},
		);

	return (
		<Alert variant="info">
			<Icon name="lock" size={20} />
			<AlertDescription>
				<span>
					<Trans>Locked. Unlock to edit.</Trans>
				</span>
			</AlertDescription>
			<AlertActions>
				<Button size="sm" variant="secondary" loading={isPending} onClick={unlock} aria-label={t`Unlock editing`}>
					<Trans>Unlock</Trans>
				</Button>
			</AlertActions>
		</Alert>
	);
}
