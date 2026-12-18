import type { ExportFormat } from "@/features/resume/export/use-resume-export";
import type { IconName } from "@reactive-resume/ui/components/icon";
import type { ReactNode } from "react";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useRouteContext } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { ActionFeedback } from "@reactive-resume/ui/components/action-feedback";
import { Alert, AlertTitle, AlertDescription, AlertActions } from "@reactive-resume/ui/components/alert";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@reactive-resume/ui/components/collapsible";
import { EditorPanelBody } from "@reactive-resume/ui/components/editor-panel";
import { Icon } from "@reactive-resume/ui/components/icon";
import {
	InputGroup,
	InputGroupInput,
	InputGroupAddon,
	InputGroupText,
} from "@reactive-resume/ui/components/input-group";
import { Spinner } from "@reactive-resume/ui/components/spinner";
import { toast } from "@reactive-resume/ui/components/toast";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { getPdfFindingMessage } from "@/features/ats-checker/messages";
import { useCurrentResume, useResumeStore } from "@/features/resume/builder/draft";
import { pdfFindingKey, visiblePdfFindings } from "@/features/resume/editor/check/pdf-findings";
import { PdfReadinessStatus } from "@/features/resume/editor/check/pdf-readiness-status";
import { useReadiness } from "@/features/resume/editor/check/use-readiness";
import { useExportHistoryScroll } from "@/features/resume/editor/export-history-scroll";
import { useEditorStore } from "@/features/resume/editor/store";
import {
	downloadResumeFile,
	getDefaultFileName,
	normalizeExportFileNameStem,
	sanitizeFileName,
} from "@/features/resume/export/use-resume-export";
import {
	getWordAvailability,
	type WordAvailability,
	wordRequirements,
} from "@/features/resume/export/word-availability";
import { getReadableErrorMessage } from "@/libs/error-message";

export type DownloadFormat<Id extends string = ExportFormat> = {
	id: Id;
	label: string;
	/** ".pdf", or what's made ("2 files"). */
	extension: string;
	icon: IconName;
	description: string;
	disabled?: boolean;
};

export const getExportFormats = (word: WordAvailability = "gated"): DownloadFormat<"pdf" | "docx">[] => [
	{
		id: "pdf",
		label: "PDF",
		extension: ".pdf",
		icon: "file-pdf",
		description: t`For applications and printing, with selectable and searchable text.`,
	},
	{
		id: "docx",
		label:
			word === "available"
				? t({ context: "export.format.docx.label", message: "Word (DOCX) file" })
				: t({ context: "export.format.docx.unavailableLabel", message: "Word file (DOCX) · Not available yet" }),
		extension: ".docx",
		icon: "file-text",
		description:
			word === "available"
				? t({ context: "export.format.docx.description", message: "Editable, single-column file in Arial." })
				: word === "ineligible"
					? wordRequirements()
					: t({
							context: "export.format.docx.gateHint",
							message: "Available after Arabic and English document integrity has been verified in Word.",
						}),
		disabled: word !== "available",
	},
];

type FormatRadioGroupProps<Id extends string> = {
	formats: DownloadFormat<Id>[];
	value: Id;
	onChange: (value: Id) => void;
	disabled?: boolean;
	readableDisabledDescription?: boolean;
};

/** Format radio cards: icon, name, extension and when to use it. PDF is marked "Best for applying". */
export function FormatRadioGroup<Id extends string>({
	formats,
	value,
	onChange,
	disabled,
	readableDisabledDescription,
}: FormatRadioGroupProps<Id>) {
	return (
		<RadioGroup
			aria-label={t`Format`}
			value={value}
			disabled={disabled ?? false}
			onValueChange={(next) => onChange(next as Id)}
			className="grid gap-1.5"
		>
			{formats.map((option) => (
				<Radio.Root
					key={option.id}
					value={option.id}
					disabled={option.disabled}
					data-readable-disabled={option.disabled && readableDisabledDescription ? "" : undefined}
					className="group/format flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-3 text-start transition-colors duration-quick hover:border-line-2 data-[readable-disabled]:opacity-100 data-checked:border-accent data-checked:bg-accent-soft data-disabled:cursor-not-allowed data-disabled:opacity-45"
				>
					<span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sunken text-ink-2 group-data-[readable-disabled]/format:opacity-45">
						<Icon name={option.icon} size={22} />
					</span>
					<span className="grid min-w-0 flex-1 gap-0.5">
						<span className="flex flex-wrap items-center gap-2 group-data-[readable-disabled]/format:opacity-45">
							<span className="type-label">{option.label}</span>
							{(option.id !== "docx" || value === "docx") && (
								<span dir="ltr" className="type-metadata font-mono text-ink-3 group-data-checked/format:text-ink-2">
									{option.extension}
								</span>
							)}
							{option.id === "pdf" && (
								<Badge variant="accent" shape="tag">
									<Trans>Best for applying</Trans>
								</Badge>
							)}
						</span>
						<span className="type-metadata text-ink-2">{option.description}</span>
					</span>
					<span className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] border-line-2 group-data-[readable-disabled]/format:opacity-45 group-data-checked/format:border-accent">
						<span className="size-2 rounded-full bg-accent opacity-0 group-data-checked/format:opacity-100" />
					</span>
				</Radio.Root>
			))}
		</RadioGroup>
	);
}

type FileNameFieldProps = {
	value: string;
	extension: string;
	hint: ReactNode;
	onChange: (value: string) => void;
	onBlur?: () => void;
};

export function FileNameField({ value, extension, hint, onChange, onBlur }: FileNameFieldProps) {
	const id = useId();
	return (
		<div className="grid gap-2">
			<label htmlFor={id} className="type-label">
				<Trans>File name</Trans>
			</label>
			<InputGroup dir="ltr">
				<InputGroupInput
					dir="auto"
					id={id}
					value={value}
					spellCheck={false}
					aria-describedby={`${id}-hint`}
					onChange={(event) => onChange(onBlur ? event.target.value : sanitizeFileName(event.target.value))}
					onBlur={onBlur}
				/>
				<InputGroupAddon align="inline-end">
					<InputGroupText dir="ltr">{extension}</InputGroupText>
				</InputGroupAddon>
			</InputGroup>
			<span id={`${id}-hint`} className="type-metadata text-ink-2">
				{hint}
			</span>
		</div>
	);
}

/** "done" follows a successful download, until the format changes or another download starts. */
export type DownloadState = "idle" | "busy" | "error" | "done";

type DownloadActionsProps = {
	disabled?: boolean;
	state: DownloadState;
	label: string;
	onDownload: () => void;
	/** Offered when a file other than a PDF fails. */
	onDownloadPdf?: (() => void) | undefined;
	word?: boolean;
	feedbackOnly?: boolean;
};

/**
 * The failure alert (with PDF as the fallback) and the 44px button that shows its progress.
 */
export function DownloadActions({
	state,
	label,
	onDownload,
	onDownloadPdf,
	disabled,
	word = false,
	feedbackOnly = false,
}: DownloadActionsProps) {
	const wordLabel = word ? t({ context: "export.word.download", message: "Download Word" }) : "";
	const wordPreparingLabel = word ? t({ context: "export.word.preparing", message: "Preparing Word file…" }) : "";
	return (
		<>
			{state === "error" && (
				<Alert variant="error">
					<Icon name="warning-circle" />
					<AlertTitle>
						<Trans>Download failed.</Trans>
					</AlertTitle>
					<AlertDescription>
						<p>
							{word ? (
								<Trans context="export.word.failure">
									The Word file could not be generated. Try again or download PDF instead.
								</Trans>
							) : onDownloadPdf ? (
								<Trans>The {label} file couldn't be generated. Try again, or download PDF instead.</Trans>
							) : (
								<Trans>The {label} file could not be generated. Try again.</Trans>
							)}
						</p>
					</AlertDescription>
					<AlertActions>
						<Button variant={word ? "secondary" : "primary"} disabled={disabled} onClick={onDownload}>
							<Trans>Try again</Trans>
						</Button>
						{onDownloadPdf && (
							<Button variant="secondary" onClick={onDownloadPdf}>
								<Trans>Download PDF instead</Trans>
							</Button>
						)}
					</AlertActions>
				</Alert>
			)}

			{state !== "error" && !feedbackOnly && (
				<Button
					size="toolbar"
					aria-label={word ? wordLabel : label === "PDF" ? t`Download ${label}` : undefined}
					aria-busy={state === "busy"}
					disabled={disabled || state === "busy"}
					onClick={onDownload}
				>
					{word ? (
						<ActionFeedback
							state={state === "busy" ? "pending" : state === "done" ? "ready" : "idle"}
							label={state === "busy" ? wordPreparingLabel : wordLabel}
							pendingLabel={wordPreparingLabel}
							readyLabel={t({ context: "export.word.ready", message: "Word file ready" })}
						/>
					) : label === "PDF" ? (
						<ActionFeedback
							state={state === "busy" ? "pending" : state === "done" ? "ready" : "idle"}
							label={t`Download ${label}`}
							pendingLabel={t`Preparing PDF…`}
							readyLabel={t`PDF ready`}
						/>
					) : state === "busy" ? (
						<>
							<Spinner decorative className="size-4" />
							<Trans>Preparing {label} file…</Trans>
						</>
					) : (
						<>
							<Icon name="download-simple" />
							<Trans>Download {label}</Trans>
						</>
					)}
				</Button>
			)}

			{state === "done" && (
				<p role="status" className="type-body text-ink-2">
					{word ? (
						<Trans context="export.word.success">Your Word file is ready. The browser download has started.</Trans>
					) : (
						<Trans>Your PDF is ready. The browser download has started; your CV remains saved here.</Trans>
					)}
				</p>
			)}
		</>
	);
}

export function DownloadTab({ onReview }: { onReview: () => void }) {
	const resume = useCurrentResume();
	const { flags } = useRouteContext({ strict: false });
	const hasOwner = useResumeStore((state) => Boolean(state.ownerId));
	const conflict = useResumeStore((state) => state.saveStatus === "conflict");
	const [format, setFormat] = useState<"pdf" | "docx">("pdf");
	const isWord = format === "docx";
	const wordAvailability = getWordAvailability(resume.data, flags?.resumeDocxAvailable === true && hasOwner);
	const extension = isWord ? ".docx" : ".pdf";
	const [localName, setLocalName] = useState(() => getDefaultFileName(resume));
	const savedName = useEditorStore((state) => state.exportHistorySession?.fileName);
	const name = savedName ?? localName;
	const setName = (value: string) => {
		setLocalName(value);
		useEditorStore.getState().setExportHistoryFileName(value);
	};
	const scroll = useExportHistoryScroll("download");
	const phone = useBreakpoint() === "mobile";
	const [state, setState] = useState<DownloadState>("idle");
	const { results, pdfReport } = useReadiness();
	const current = results.pdf.state === "complete" || results.pdf.state === "partial";
	const findings = current ? visiblePdfFindings(pdfReport, resume.data) : [];
	const blockers = findings.filter((finding) => finding.severity === "blocker");
	const findingItems = [...blockers, ...findings.filter((finding) => finding.severity !== "blocker")].map((finding) => (
		<li key={pdfFindingKey(finding)}>{getPdfFindingMessage(finding.code).title}</li>
	));
	const stem = normalizeExportFileNameStem(name, getDefaultFileName(resume));
	const active = useRef(true);
	const inFlight = useRef(false);
	useEffect(() => {
		active.current = true;
		return () => {
			active.current = false;
		};
	}, []);
	const download = async (as: "pdf" | "docx") => {
		if (inFlight.current || useResumeStore.getState().saveStatus === "conflict") return;
		const nextStem = normalizeExportFileNameStem(stem, getDefaultFileName(resume));
		const fileName = `${nextStem}.${as}`;
		setName(nextStem);
		setFormat(as);
		inFlight.current = true;
		setState("busy");
		try {
			const downloaded = await downloadResumeFile(resume, as, fileName, () => active.current);
			if (active.current) setState(downloaded ? "done" : "idle");
		} catch (error) {
			if (active.current) {
				setState("error");
				if (as === "pdf")
					toast.add({ type: "error", description: getReadableErrorMessage(error, t`Download failed.`) });
			}
		} finally {
			inFlight.current = false;
		}
	};
	return (
		<EditorPanelBody {...scroll}>
			<div className="grid content-start gap-4">
				<div className="flex flex-wrap items-center gap-3">
					<DownloadActions
						disabled={conflict || state === "busy"}
						state={isWord ? "idle" : state}
						label="PDF"
						onDownload={() => void download("pdf")}
					/>
					<PdfReadinessStatus
						state={results.pdf.state}
						hasFindings={findings.length > 0}
						hasBlockers={blockers.length > 0}
					/>
				</div>
				<div className="grid gap-2">
					<Button
						variant="secondary"
						disabled={conflict || state === "busy" || wordAvailability !== "available"}
						aria-busy={isWord && state === "busy"}
						aria-label={t({ context: "export.word.download", message: "Download Word" })}
						aria-describedby={wordAvailability !== "available" ? "export-word-reason" : undefined}
						onClick={() => void download("docx")}
					>
						<ActionFeedback
							state={isWord && state === "busy" ? "pending" : "idle"}
							label={t({ context: "export.word.download", message: "Download Word" })}
							pendingLabel={t({ context: "export.word.preparing", message: "Preparing Word file…" })}
							readyLabel={t({ context: "export.word.ready", message: "Word file ready" })}
						/>
					</Button>
					{wordAvailability !== "available" && (
						<p id="export-word-reason" className="type-metadata text-ink-2">
							{wordAvailability === "ineligible" ? (
								<Trans context="export.word.shortRequirements">
									Choose a single-column Onyx template and Arabic or English for Word.
								</Trans>
							) : (
								<Trans>Word export is not available.</Trans>
							)}
						</p>
					)}
					{isWord && state !== "idle" && (
						<DownloadActions
							state={state}
							label="Word"
							word
							disabled={conflict}
							feedbackOnly
							onDownload={() => void download("docx")}
						/>
					)}
				</div>
				{conflict && (
					<Alert variant="warn">
						<Trans>Resolve the save conflict before downloading.</Trans>
						<Button variant="secondary" onClick={() => useEditorStore.getState().setShareTab(null)}>
							<Trans>Resolve save conflict</Trans>
						</Button>
					</Alert>
				)}
				{blockers.length > 0 && <ul className="list-disc ps-5 type-body">{findingItems.slice(0, blockers.length)}</ul>}
				<Button id="export-review-button" variant="secondary" onClick={onReview}>
					<Trans>Review</Trans>
				</Button>
				{phone && (
					<Button
						id="export-preview-download"
						variant="secondary"
						onClick={() => useEditorStore.getState().setExportHistoryPreview(true)}
					>
						<Icon name="eye" />
						<Trans>Preview PDF</Trans>
					</Button>
				)}
				<Collapsible>
					<CollapsibleTrigger render={<Button variant="secondary" />}>
						<Trans context="export.options.more">More options</Trans>
					</CollapsibleTrigger>
					<CollapsibleContent className="grid gap-4 pt-3">
						{findings.length > 0 && (
							<div className="grid gap-1">
								<h3 className="type-section">
									<Trans>PDF readability</Trans>
								</h3>
								<ul className="list-disc ps-5 type-body">{findingItems.slice(blockers.length)}</ul>
							</div>
						)}
						<FileNameField
							value={name}
							extension={extension}
							onChange={setName}
							onBlur={() => setName(stem)}
							hint={<Trans>Choose the file name you want to send.</Trans>}
						/>
						<p className="type-metadata text-ink-2">
							<Trans>File preview</Trans>:{" "}
							<span dir="ltr">
								<bdi dir="auto">{stem}</bdi>
								<bdi dir="ltr">{extension}</bdi>
							</span>
						</p>
						<p className="type-metadata text-ink-2">{wordRequirements()}</p>
					</CollapsibleContent>
				</Collapsible>
			</div>
		</EditorPanelBody>
	);
}
