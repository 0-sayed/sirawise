import type { CoverLetter } from "@reactive-resume/schema/cover-letter/data";
import { Trans } from "@lingui/react/macro";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { z } from "zod";
import { coverLetterOutputSchema } from "@reactive-resume/schema/cover-letter/review";
import { ActionGroup } from "@reactive-resume/ui/components/action-group";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SectionCard, SectionCardTitle } from "@reactive-resume/ui/components/section-card";
import { buildDocumentName } from "@reactive-resume/utils/file";
import { stripHtml } from "@reactive-resume/utils/string";
import { useLetterEditorStore } from "./store";
import { QuerySkeleton } from "@/components/query-skeleton";
import { useAssistantCopy } from "@/features/assistant/copy.generated";
import { ReviewLaunch, ReviewNotice, ReviewOperationPanel } from "@/features/resume/editor/proposals/review-operation";
import { useReviewInterfaceText } from "@/features/resume/variants/review-interface-copy";
import { AllowanceLimitNotice, getAllowanceReason } from "@/features/usage/allowance-limit";
import { client } from "@/libs/orpc/client";

const resultSchema = z.object({
	output: coverLetterOutputSchema,
	evidence: z.array(z.object({ id: z.string(), text: z.string() })),
});

export function LetterReview({
	letterId,
	operationId,
	expectedRevision,
}: {
	letterId: string;
	operationId: string;
	expectedRevision: number;
}) {
	const letter = useLetterEditorStore((state) => state.letter);
	const interfaceText = useReviewInterfaceText();
	const review = useQuery({
		queryKey: ["letter-review", letterId, operationId],
		queryFn: () => client.coverLetters.getReview({ letterId, operationId }),
	});
	const result = useQuery({
		queryKey: ["letter-result", letterId, operationId],
		queryFn: async () => resultSchema.parse(await client.ai.operations.result({ id: operationId })),
	});
	const keys = useRef<Partial<Record<"accept" | "reject", string>>>({});
	const decision = useMutation({
		mutationFn: (choice: "accept" | "reject") => {
			const requestKey = (keys.current[choice] ??= crypto.randomUUID());
			return useLetterEditorStore.getState().change(async (current) => {
				if (current.id !== letterId || current.revision !== expectedRevision) throw new ORPCError("CONFLICT");
				return (
					await client.coverLetters.decideReview({
						letterId,
						operationId,
						expectedRevision,
						decision: choice,
						requestKey,
					})
				).letter;
			});
		},
		onSuccess: () => {
			void review.refetch();
		},
	});
	if (review.error || result.error)
		return (
			<ReviewNotice
				retry={() => {
					void review.refetch();
					void result.refetch();
				}}
			>
				<Trans>Could not reload this review. Your draft is kept.</Trans>
			</ReviewNotice>
		);
	if (!review.data || !result.data) return <QuerySkeleton shape="rows" label={<Trans>Loading review…</Trans>} />;
	if (review.data.decision)
		return (
			<p role="status">
				{review.data.decision === "accept" ? (
					<Trans>Proposal saved as a letter version.</Trans>
				) : (
					<Trans>Proposal rejected. Your letter is unchanged.</Trans>
				)}
			</p>
		);
	return (
		<div className="grid gap-4 text-content-start">
			<SectionCard>
				<SectionCardTitle>
					<Trans>Your current letter</Trans>
				</SectionCardTitle>
				<p dir="auto" className="whitespace-pre-wrap">
					{stripHtml(letter?.content)}
				</p>
			</SectionCard>
			<SectionCard>
				<SectionCardTitle>
					<Trans>Proposed letter</Trans>
				</SectionCardTitle>
				{result.data.output.paragraphs.map((paragraph, index) => (
					<p key={index} dir="auto" className="whitespace-pre-wrap">
						{paragraph.text}
					</p>
				))}
				{result.data.output.notes.map((note) => (
					<p key={note} dir="auto">
						{interfaceText(note, "finding")}
					</p>
				))}
			</SectionCard>
			<SectionCard>
				<SectionCardTitle>
					<Trans>Confirmed CV evidence</Trans>
				</SectionCardTitle>
				<ul>
					{result.data.evidence.map((fact) => (
						<li key={fact.id} dir="auto">
							{fact.text}
						</li>
					))}
				</ul>
			</SectionCard>
			{decision.error && (
				<ReviewNotice>
					<Trans>
						Could not save this decision. Your manual text is kept. Retry, or request a new review if the source
						changed.
					</Trans>
				</ReviewNotice>
			)}
			<ActionGroup responsive="stack">
				<Button disabled={decision.isPending || letter?.id !== letterId} onClick={() => decision.mutate("accept")}>
					<Trans>Accept proposal</Trans>
				</Button>
				<Button variant="secondary" disabled={decision.isPending} onClick={() => decision.mutate("reject")}>
					<Trans>Reject proposal</Trans>
				</Button>
			</ActionGroup>
		</div>
	);
}

export function LetterReviewComposer({ letter, disabled }: { letter: CoverLetter; disabled: boolean }) {
	const copy = useAssistantCopy();
	const navigate = useNavigate();
	const lengthId = useId();
	const languageCopy = useMutation({
		mutationFn: async () => {
			if (!(await useLetterEditorStore.getState().flush())) throw new Error("SAVE_REQUIRED");
			return client.coverLetters.create({
				name: buildDocumentName(letter.name, letter.style.metadata.page.locale === "ar-SA" ? "en-US" : "ar-SA"),
				documentLocale: letter.style.metadata.page.locale === "ar-SA" ? "en-US" : "ar-SA",
				...(letter.sourceResumeId ? { resumeId: letter.sourceResumeId } : {}),
			});
		},
		onSuccess: (created) => {
			void navigate({ to: "/builder/letter/$coverLetterId", params: { coverLetterId: created.id } });
		},
	});
	const [length, setLength] = useState<"short" | "normal">("normal");
	const [retryRequest, setRetryRequest] = useState(0);
	const [started, setStarted] = useState<{ operationId: string; expectedRevision: number } | null>(null);
	const preparedRevision = useRef(letter.revision);
	const latest = useQuery({
		queryKey: ["latest-letter-review", letter.id],
		queryFn: () => client.coverLetters.latestReview({ letterId: letter.id }),
	});
	const currentReview = started ?? latest.data;
	const locale = letter.style.metadata.page.locale;
	const job = useQuery({
		queryKey: ["letter-job", letter.id, letter.sourceResumeId, letter.sourceApplicationId],
		enabled: !!letter.sourceResumeId,
		queryFn: async () => {
			if (!letter.sourceResumeId) throw new Error("LETTER_SOURCE_REQUIRED");
			if (letter.sourceApplicationId) {
				const application = await client.applications.getById({ id: letter.sourceApplicationId });
				return { ready: !!application.jobDescription?.trim(), name: `${application.role} · ${application.company}` };
			}
			const evidence = await client.career.jobTargets.evidence({ resumeId: letter.sourceResumeId });
			return {
				ready: !!evidence.selection && !!evidence.job?.text.trim(),
				name: evidence.job ? `${evidence.job.role} · ${evidence.job.employer}` : null,
			};
		},
	});
	return (
		<div data-slot="letter-review-composer" className="grid gap-3">
			<Button variant="secondary" disabled={disabled || languageCopy.isPending} onClick={() => languageCopy.mutate()}>
				{locale === "ar-SA" ? (
					<Trans>Create a separate English letter</Trans>
				) : (
					<Trans>Create a separate Arabic letter</Trans>
				)}
			</Button>
			{getAllowanceReason(languageCopy.error) ? (
				<AllowanceLimitNotice error={languageCopy.error} />
			) : (
				languageCopy.error && (
					<ReviewNotice retry={() => languageCopy.mutate()}>
						<Trans>Could not create the separate letter. Your current letter is kept.</Trans>
					</ReviewNotice>
				)
			)}
			<Label htmlFor={lengthId}>
				<Trans>Proposal length</Trans>
			</Label>
			<NativeSelect
				id={lengthId}
				value={length}
				disabled={disabled}
				onChange={(event) => {
					const value = event.target.value;
					if (value === "short" || value === "normal") setLength(value);
				}}
			>
				<option value="normal">
					<Trans>Normal</Trans>
				</option>
				<option value="short">
					<Trans>Short</Trans>
				</option>
			</NativeSelect>
			<ReviewLaunch
				retryRequest={retryRequest}
				kind="review.cover-letter"
				disabled={disabled || !job.data?.ready || !letter.sourceResumeId || (locale !== "ar-SA" && locale !== "en-US")}
				prepare={async () => {
					const store = useLetterEditorStore.getState();
					if (!(await store.flush())) throw new Error("SAVE_REQUIRED");
					const current = useLetterEditorStore.getState().letter;
					if (!current?.sourceResumeId || current.id !== letter.id) throw new Error("LETTER_SOURCE_REQUIRED");
					const documentLocale = current.style.metadata.page.locale;
					if (documentLocale !== "ar-SA" && documentLocale !== "en-US") throw new Error("LETTER_LANGUAGE_REQUIRED");
					const [cv, evidence] = await Promise.all([
						client.resume.getById({ id: current.sourceResumeId }),
						client.career.jobTargets.evidence({ resumeId: current.sourceResumeId }),
					]);
					let selection = evidence.selection;
					if (current.sourceApplicationId) {
						const job = await client.applications.getById({ id: current.sourceApplicationId });
						if (!job.jobDescription?.trim()) throw new Error("LETTER_JOB_TEXT_REQUIRED");
						if (
							!selection ||
							evidence.job?.role !== job.role ||
							evidence.job.employer !== job.company ||
							evidence.job.text !== job.jobDescription
						) {
							selection = await client.career.jobTargets.saveAndSelect({
								resumeId: current.sourceResumeId,
								expectedUpdatedAt: new Date(cv.updatedAt).toISOString(),
								expectedSelectionRevision: selection?.revision ?? null,
								role: job.role,
								employer: job.company,
								text: job.jobDescription,
							});
						}
					}
					if (!selection) throw new Error("LETTER_EVIDENCE_REQUIRED");
					preparedRevision.current = current.revision;
					return client.coverLetters.prepareReview({
						letterId: current.id,
						expectedLetterRevision: current.revision,
						resumeId: current.sourceResumeId,
						expectedUpdatedAt: new Date(cv.updatedAt).toISOString(),
						jobId: selection.jobId,
						jobRevision: selection.jobRevision,
						expectedSelectionRevision: selection.revision,
						documentLocale,
						length,
					});
				}}
				onStarted={(operationId) => setStarted({ operationId, expectedRevision: preparedRevision.current })}
			>
				<Trans>Review a job-specific letter</Trans>
			</ReviewLaunch>
			{job.isError ? (
				<ReviewNotice retry={() => void job.refetch()}>{copy("review.launch.sourceUnavailable")}</ReviewNotice>
			) : !letter.sourceResumeId ? (
				<p className="type-body text-ink-2">{copy("review.launch.cvRequired")}</p>
			) : job.isPending ? (
				<QuerySkeleton shape="rows" />
			) : (
				<>
					<p className="type-body text-ink-2">
						{job.data.ready
							? copy("review.launch.linkedJob", { job: job.data.name ?? "" })
							: copy(letter.sourceApplicationId ? "review.launch.jobTextRequired" : "review.launch.jobRequired")}
					</p>
					{letter.sourceApplicationId ? (
						<Link
							to="/dashboard/applications/$applicationId/{-$tab}"
							params={{ applicationId: letter.sourceApplicationId, tab: undefined }}
							className={buttonVariants({ variant: "secondary" })}
						>
							{copy("review.launch.editJob")}
						</Link>
					) : (
						<Link
							to="/dashboard/resumes/$resumeId/job"
							params={{ resumeId: letter.sourceResumeId }}
							className={buttonVariants({ variant: "secondary" })}
						>
							{copy("review.launch.chooseJob")}
						</Link>
					)}
				</>
			)}
			<p className="type-body text-ink-2">{copy("review.launch.linkingHint")}</p>
			{latest.error && (
				<ReviewNotice retry={() => void latest.refetch()}>
					<Trans>Could not reload this review. Your draft is kept.</Trans>
				</ReviewNotice>
			)}
			{currentReview && (
				<ReviewOperationPanel
					kind="review.cover-letter"
					onRetry={() => setRetryRequest((n) => n + 1)}
					operationId={currentReview.operationId}
				>
					<LetterReview
						key={currentReview.operationId}
						letterId={letter.id}
						operationId={currentReview.operationId}
						expectedRevision={currentReview.expectedRevision}
					/>
				</ReviewOperationPanel>
			)}
		</div>
	);
}
