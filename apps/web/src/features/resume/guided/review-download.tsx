import type { GuidedStep } from "./step-model";
import type { PageMapTarget } from "@reactive-resume/pdf/page-map";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { isResumeDocxEligible } from "@reactive-resume/resume/export-sections";
import { ActionFeedback, type ActionFeedbackState } from "@reactive-resume/ui/components/action-feedback";
import { Alert, AlertDescription, AlertTitle } from "@reactive-resume/ui/components/alert";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Disclosure, DisclosureContent, DisclosureSummary } from "@reactive-resume/ui/components/disclosure";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Progress } from "@reactive-resume/ui/components/progress";
import { SectionCard, SectionCardTitle } from "@reactive-resume/ui/components/section-card";
import { useCurrentResume, useResumeStore } from "../builder/draft";
import { getCachedCheck } from "../editor/check/check-cache";
import { FindingHelp } from "../editor/check/finding-help";
import { pdfFieldTarget, pdfFindingKey } from "../editor/check/pdf-findings";
import { PdfStateNotice } from "../editor/check/review-findings";
import { useReadiness } from "../editor/check/use-readiness";
import { ReviewTemplateChoices } from "../editor/design/template-group";
import { type EditorIdentity, sameEditorIdentity, useEditorStore } from "../editor/store";
import { downloadResumeFile, getDefaultFileName, normalizeExportFileNameStem } from "../export/use-resume-export";
import { GuidedShell } from "./guided-shell";
import { GuidedPreviewPane } from "./preview-pane";
import { guidedProgress, guidedSteps } from "./step-model";
import { guidedStepLabels } from "./steps";
import { getPdfFindingMessage } from "@/features/ats-checker/messages";
import { StartPlanUsage } from "@/features/usage/start-plan-usage";
import { getReadableErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

const builder = getRouteApi("/builder/$resumeId");
type BuilderSearch = ReturnType<typeof builder.useSearch>;
const editSteps = guidedSteps.filter((step) => step !== "review");

type Format = "pdf" | "docx";
type DownloadFeedback = { revision: EditorIdentity; format: Format; state: ActionFeedbackState; error?: string };

function stepForFinding(target: PageMapTarget | null, pointer?: string): GuidedStep | undefined {
	if (pointer === "/basics/headline") return "job-title";
	if (target?.kind === "header") return "contact";
	if (target?.kind !== "section" && target?.kind !== "item") return;
	const section = target.sectionId === "projects" ? "experience" : target.sectionId;
	return editSteps.find((step) => step === section);
}

function FindingLink({
	children,
	step,
	issue,
	target,
	tab,
}: {
	children: ReactNode;
	step: GuidedStep | undefined;
	issue: string;
	target: PageMapTarget | null;
	tab: "ats" | "writing";
}) {
	const { resumeId } = builder.useParams();
	if (step)
		return (
			<Link
				to="/builder/$resumeId/guided/$step"
				params={{ resumeId, step }}
				search={true}
				className="text-accent-text underline"
			>
				{children}
			</Link>
		);

	return (
		<Link
			to="/builder/$resumeId"
			params={{ resumeId }}
			search={(search: BuilderSearch) => ({ ...search, guidedStep: "review", mode: target ? "write" : "check" })}
			className="text-accent-text underline"
			onClick={() => {
				const editor = useEditorStore.getState();
				if (target) {
					editor.select(target);
					editor.setMobileView("write");
				} else {
					editor.setReviewExpanded(true);
					editor.setReviewTab(tab);
					editor.setMobileView("check");
					editor.setCheckIssue(issue);
				}
			}}
		>
			{children}
		</Link>
	);
}

type CompletionProps = { complete: ReturnType<typeof guidedProgress> };

function CompletionSummary({ complete }: CompletionProps) {
	const count = editSteps.filter((step) => complete[step]).length;
	const total = editSteps.length;
	const countLabel = t`${count} of ${total} sections complete`;

	return (
		<SectionCard variant="flush">
			<div className="grid gap-2 bg-chrome p-3">
				<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
					<SectionCardTitle id="guided-completion" as="h2">
						<Trans>CV completion</Trans>
					</SectionCardTitle>
					<span className="type-metadata text-ink-2">{countLabel}</span>
				</div>
				<Progress value={count} max={editSteps.length} aria-label={countLabel} />
			</div>
		</SectionCard>
	);
}

function CompletionChecklist({ complete }: CompletionProps) {
	const { resumeId } = builder.useParams();
	const labels = guidedStepLabels();

	return (
		<SectionCard variant="flush" aria-labelledby="guided-completion">
			<ul className="divide-y divide-line px-3">
				{editSteps.map((step) => (
					<li key={step} className="flex min-w-0 items-center gap-2">
						<Icon
							name={complete[step] ? "check-circle" : "circle"}
							className={complete[step] ? "text-accent-text" : "text-ink-3"}
						/>
						<span className="min-w-0 flex-1 type-label">{labels[step]}</span>
						<span className="type-metadata text-ink-2">
							{complete[step] ? (
								<Trans>Complete</Trans>
							) : step === "job-title" || step === "contact" ? (
								<Trans>Incomplete</Trans>
							) : (
								<Trans>Optional</Trans>
							)}
						</span>
						<Link
							to="/builder/$resumeId/guided/$step"
							params={{ resumeId, step }}
							search={true}
							aria-label={t`Edit ${labels[step]}`}
							className={buttonVariants({ variant: "quiet", size: "compact" })}
						>
							<Trans>Edit</Trans>
						</Link>
					</li>
				))}
			</ul>
		</SectionCard>
	);
}

function GuidedFindings({ data }: { data: ResumeData }) {
	const { resumeId } = builder.useParams();
	const { i18n } = useLingui();
	const { results, pdfReport, requestRetry } = useReadiness();
	const { pdf } = results;
	const current = pdf.state === "complete" || pdf.state === "partial";
	const visible = current && pdfReport ? [...pdfReport.findings, ...pdfReport.tips] : [];
	const ignored = data.metadata.check?.ignored ?? [];
	const pdfFindings = visible.filter((finding) => !ignored.includes(pdfFindingKey(finding)));
	const blockers = pdfFindings.filter((finding) => finding.severity === "blocker");
	const suggestions = pdfFindings.filter((finding) => finding.severity !== "blocker");
	const { issues } = getCachedCheck(data, i18n.locale);

	return (
		<section
			aria-labelledby="guided-readiness"
			className="grid min-w-0 gap-2"
			data-pdf-bytes-hash={current && pdf.dimension === "pdf" ? pdf.source?.bytesHash : undefined}
		>
			<h2 id="guided-readiness" className="type-section">
				<Trans>PDF readability</Trans>
			</h2>
			<PdfStateNotice
				state={pdf.state}
				onRetry={requestRetry}
				onStart={() => {
					document.getElementById("guided-completion")?.scrollIntoView({ block: "nearest" });
					document.querySelector<HTMLAnchorElement>('[aria-labelledby="guided-completion"] a')?.focus();
				}}
			/>
			{blockers.length > 0 ? (
				<Alert variant="warn">
					<Icon name="warning-circle" />
					<AlertTitle>
						<Trans>There is an issue that may block reading</Trans>
					</AlertTitle>
					<AlertDescription>
						<ul className="grid gap-2">
							{blockers.map((finding) => {
								const target = pdfFieldTarget(finding.code);
								const message = getPdfFindingMessage(finding.code);
								return (
									<li key={pdfFindingKey(finding)}>
										<FindingLink step={stepForFinding(target)} target={target} issue={pdfFindingKey(finding)} tab="ats">
											{message.title}
										</FindingLink>
										<FindingHelp
											code={finding.code}
											why={message.why}
											data={data}
											documentLocale={data.metadata.page.locale}
										/>
									</li>
								);
							})}
						</ul>
					</AlertDescription>
				</Alert>
			) : (
				pdf.state === "complete" && (
					<p role="status" className="flex items-center gap-2 type-body text-accent-text">
						<Icon name="check-circle" />
						<Trans>No blockers</Trans>
					</p>
				)
			)}
			{suggestions.length + issues.length > 0 && (
				<Disclosure>
					<DisclosureSummary>
						<Trans>Other findings</Trans>
					</DisclosureSummary>
					<DisclosureContent>
						<ul className="grid gap-2">
							{suggestions.map((finding) => {
								const target = pdfFieldTarget(finding.code);
								return (
									<li key={pdfFindingKey(finding)}>
										<FindingLink step={stepForFinding(target)} target={target} issue={pdfFindingKey(finding)} tab="ats">
											{getPdfFindingMessage(finding.code).title}
										</FindingLink>
									</li>
								);
							})}
							{issues.map((issue) => (
								<li key={issue.key}>
									<FindingLink
										step={stepForFinding(issue.target, issue.finding.pointer)}
										target={issue.target}
										issue={issue.key}
										tab="writing"
									>
										{issue.title}
									</FindingLink>
								</li>
							))}
						</ul>
					</DisclosureContent>
				</Disclosure>
			)}
			<Link
				to="/builder/$resumeId"
				params={{ resumeId }}
				search={(search: BuilderSearch) => ({ ...search, mode: "check", guidedStep: "review" })}
				onClick={() => {
					useEditorStore.getState().setReviewExpanded(true);
					useEditorStore.getState().setMobileView("check");
				}}
				className={buttonVariants({ variant: "secondary", className: "w-fit" })}
			>
				<Trans>Open review workspace</Trans>
			</Link>
		</section>
	);
}

export function GuidedReviewDownload() {
	const revision = useEditorStore((state) => state.identity);
	const resume = useCurrentResume();
	const complete = guidedProgress(resume.data);
	const locked = Boolean(resume.isLocked);
	const saveStatus = useResumeStore((state) => state.saveStatus);
	const recovery = useResumeStore((state) => Boolean(state.recoveryDraft));
	const blocked = saveStatus === "conflict" || recovery;
	const flags = useQuery(orpc.flags.get.queryOptions());
	const wordReason = flags.isPending
		? t`Checking Word availability…`
		: flags.isError || flags.data?.resumeDocxAvailable !== true
			? t`Word export is not available.`
			: !isResumeDocxEligible(resume.data)
				? t({
						context: "export.format.docx.ineligible",
						message: "Word is available for Onyx CVs in Arabic or English.",
					})
				: saveStatus === "saving"
					? t`Saving the CV for Word export…`
					: null;
	const [status, setFeedback] = useState<DownloadFeedback>();
	const feedback = status && sameEditorIdentity(status.revision, revision) ? status : undefined;
	const active = useRef(false);
	const inFlight = useRef(false);

	useEffect(() => {
		active.current = true;
		return () => {
			active.current = false;
		};
	}, []);

	async function download(format: Format) {
		if (!revision || blocked || inFlight.current || (format === "docx" && wordReason)) return;
		inFlight.current = true;
		setFeedback({ revision, format, state: "pending" });
		const name = getDefaultFileName(resume);
		const stem = normalizeExportFileNameStem(name, "Resume");
		try {
			const downloaded = await downloadResumeFile(resume, format, `${stem}.${format}`, () => active.current, revision);
			if (active.current) setFeedback(downloaded ? { revision, format, state: "ready" } : undefined);
		} catch (error) {
			if (active.current)
				setFeedback({ revision, format, state: "failed", error: getReadableErrorMessage(error, t`Download failed.`) });
		} finally {
			inFlight.current = false;
		}
	}

	const pending = feedback?.state === "pending";
	const pdfLabel = t`Download PDF free`;
	const wordLabel = t({ context: "export.word.download", message: "Download Word" });
	const actions = (
		<div className="grid min-w-0 justify-items-end gap-2">
			{feedback?.state === "failed" && (
				<p role="alert" className="type-metadata text-danger">
					{feedback.error} {feedback.format === "docx" && <Trans>Try again or download PDF instead.</Trans>}
				</p>
			)}
			<div className="flex min-w-0 flex-wrap justify-end gap-2">
				<Button
					variant="secondary"
					aria-label={wordLabel}
					aria-describedby={wordReason ? "guided-word-reason" : undefined}
					aria-busy={pending && feedback.format === "docx"}
					disabled={blocked || !revision || Boolean(wordReason) || pending}
					onClick={() => void download("docx")}
				>
					<ActionFeedback
						state={feedback?.format === "docx" ? feedback.state : "idle"}
						label={t`Word`}
						pendingLabel={t({ context: "export.word.preparing", message: "Preparing Word file…" })}
						readyLabel={t({ context: "export.word.ready", message: "Word file ready" })}
					/>
				</Button>
				<Button
					aria-label={pdfLabel}
					aria-busy={pending && feedback.format === "pdf"}
					disabled={blocked || !revision || pending}
					onClick={() => void download("pdf")}
				>
					<ActionFeedback
						state={feedback?.format === "pdf" ? feedback.state : "idle"}
						label={pdfLabel}
						pendingLabel={t`Preparing PDF…`}
						readyLabel={t`PDF ready`}
					/>
				</Button>
			</div>
		</div>
	);

	return (
		<GuidedShell
			step="review"
			review={{
				summary: <CompletionSummary complete={complete} />,
				content: (
					<>
						<ReviewTemplateChoices disabled={locked || pending} />
						<StartPlanUsage authenticated showLimit />
						{wordReason && (
							<p id="guided-word-reason" className="type-metadata text-ink-2">
								{wordReason} {flags.isPending ? null : <Trans>You can download PDF.</Trans>}
							</p>
						)}
						<CompletionChecklist complete={complete} />
						<GuidedFindings data={resume.data} />
					</>
				),
				preview: <GuidedPreviewPane revision={revision ?? undefined} />,
				actions,
			}}
		/>
	);
}
