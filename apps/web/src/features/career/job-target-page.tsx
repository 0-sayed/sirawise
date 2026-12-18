import type { SaveJobTargetInput } from "@reactive-resume/schema/job-evidence";
import { Trans } from "@lingui/react/macro";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@reactive-resume/ui/components/dialog";
import { Input } from "@reactive-resume/ui/components/input";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { JobEvidencePage } from "./job-evidence-page";
import { PageFailureCard } from "@/components/layout/error-screen";
import { PageHeader } from "@/components/layout/page-header";
import { QuerySkeleton } from "@/components/query-skeleton";
import { cvPickerLabel } from "@/features/documents/cv-kind";
import { documentFamilies } from "@/features/documents/filter";
import { ReviewNotice } from "@/features/resume/editor/proposals/review-operation";
import { useVariantsCopy } from "@/features/resume/variants/copy.generated";
import {
	CvWorkflowBack,
	cvWorkflowReturn,
	type CvWorkflowOrigin,
} from "@/features/resume/variants/workflow-navigation";
import { client, orpc } from "@/libs/orpc/client";

export function JobTargetForm({
	sourceName,
	initial,
	pending,
	onCompare,
	onCancel,
	modal = false,
	error = false,
}: {
	sourceName: string;
	initial: Pick<SaveJobTargetInput, "role" | "employer" | "text"> | null;
	pending: boolean;
	onCompare: (input: Pick<SaveJobTargetInput, "role" | "employer" | "text">) => void;
	onCancel: () => void;
	modal?: boolean;
	error?: boolean;
}) {
	const copy = useVariantsCopy();
	const id = useId();
	const [role, setRole] = useState(initial?.role ?? "");
	const [employer, setEmployer] = useState(initial?.employer ?? "");
	const [text, setText] = useState(initial?.text ?? "");
	const content = (
		<>
			{modal ? (
				<DialogHeader>
					<DialogTitle>{copy("jobs.tailoring.formTitle")}</DialogTitle>
					<DialogDescription>{copy("jobs.tailoring.formHint")}</DialogDescription>
				</DialogHeader>
			) : (
				<>
					<p className="type-body text-ink-2">{copy("jobs.tailoring.formHint")}</p>
				</>
			)}
			<form
				className="grid gap-4"
				onSubmit={(event) => {
					event.preventDefault();
					if (role.trim() && text.trim()) onCompare({ role, employer, text });
				}}
			>
				<div className="grid gap-3 sm:grid-cols-2">
					<div className="grid min-w-0 gap-2">
						<Label htmlFor={`${id}-role`}>
							<Trans>Job title</Trans>
						</Label>
						<Input
							id={`${id}-role`}
							dir="auto"
							required
							maxLength={200}
							value={role}
							onChange={(event) => setRole(event.target.value)}
						/>
					</div>
					<div className="grid min-w-0 gap-2">
						<Label htmlFor={`${id}-employer`}>
							<Trans>Employer (optional)</Trans>
						</Label>
						<Input
							id={`${id}-employer`}
							dir="auto"
							maxLength={200}
							value={employer}
							onChange={(event) => setEmployer(event.target.value)}
						/>
					</div>
				</div>
				<div className="grid gap-2">
					<Label htmlFor={`${id}-ad`}>
						<Trans>Job ad</Trans>
					</Label>
					<Textarea
						id={`${id}-ad`}
						dir="auto"
						required
						maxLength={32000}
						value={text}
						onChange={(event) => setText(event.target.value)}
					/>
				</div>
				{modal && (
					<p className="type-body">
						{copy("jobs.baseCv.label")}: <bdi dir="auto">{sourceName}</bdi>
					</p>
				)}
				<p className="type-body text-ink-2">{copy("jobs.tailoring.askAboutGaps")}</p>
				{error && (
					<ReviewNotice>
						<Trans>Could not save the comparison. Your paste is kept. Reload the source if it changed.</Trans>
					</ReviewNotice>
				)}
				<DialogFooter>
					<Button variant="secondary" disabled={pending} onClick={onCancel}>
						<Trans>Cancel</Trans>
					</Button>
					<Button type="submit" loading={pending} disabled={pending || !role.trim() || !text.trim()}>
						{copy("jobs.context.compare")}
					</Button>
				</DialogFooter>
			</form>
		</>
	);
	return modal ? content : <SectionCard variant="spacious">{content}</SectionCard>;
}
export function JobTargetPage({ resumeId, origin }: { resumeId: string; origin?: CvWorkflowOrigin }) {
	const copy = useVariantsCopy();
	const navigate = useNavigate();
	const cv = useQuery(orpc.resume.getById.queryOptions({ input: { id: resumeId } }));
	const documents = useQuery({
		...orpc.documents.list.queryOptions({ input: { trashed: false } }),
		enabled: !origin,
	});
	const cvFamilies = documentFamilies(documents.data ?? []);
	const resumes = documents.data?.filter((item) => item.type === "resume");
	const evidence = useQuery(orpc.career.jobTargets.evidence.queryOptions({ input: { resumeId } }));
	const [editing, setEditing] = useState(false);
	const save = useMutation({
		mutationFn: async (input: Pick<SaveJobTargetInput, "role" | "employer" | "text">) => {
			if (!cv.data) throw new Error("SOURCE_UNAVAILABLE");
			const selected = evidence.data?.selection;
			await client.career.jobTargets.saveAndSelect({
				...input,
				resumeId,
				expectedUpdatedAt: cv.data.updatedAt.toISOString(),
				expectedSelectionRevision: selected?.revision ?? null,
			});
		},
		onSuccess: async () => {
			await evidence.refetch();
			setEditing(false);
		},
	});
	const cancel = () => {
		if (save.isPending) return;
		save.reset();
		if (evidence.data?.selection) setEditing(false);
		else void navigate(cvWorkflowReturn(resumeId, origin));
	};
	const form = cv.data && (
		<JobTargetForm
			key={resumeId}
			sourceName={cv.data.name}
			initial={evidence.data?.job ?? null}
			pending={save.isPending}
			onCompare={(input) => save.mutate(input)}
			onCancel={cancel}
			modal={editing}
			error={save.isError}
		/>
	);
	return (
		<>
			<PageHeader
				title={copy("jobs.tailoring.title.compact")}
				description={copy("jobs.context.subtitle")}
				back={!cv.error && !evidence.error ? <CvWorkflowBack resumeId={resumeId} origin={origin} /> : undefined}
			/>
			{cv.isPending || evidence.isPending ? (
				<QuerySkeleton shape="rows" />
			) : cv.error || evidence.error ? (
				<PageFailureCard
					title={<Trans>Couldn’t load job matching</Trans>}
					description={<Trans>Please try again.</Trans>}
				>
					<Button
						loading={cv.isFetching || evidence.isFetching}
						onClick={() => {
							if (cv.error) void cv.refetch();
							if (evidence.error) void evidence.refetch();
						}}
					>
						<Trans>Try again</Trans>
					</Button>
					<CvWorkflowBack resumeId={resumeId} origin={origin} />
				</PageFailureCard>
			) : cv.data ? (
				<>
					<Dialog open={editing} onOpenChange={(open) => (open ? setEditing(true) : cancel())}>
						<SectionCard variant="compact" className="gap-4 sm:grid-cols-2">
							<div className="grid min-w-0 content-start gap-2">
								{origin ? (
									<>
										<p className="type-label text-ink-2">{copy("jobs.baseCv.label")}</p>
										<p dir="auto" className="type-body wrap-anywhere">
											{cv.data.name}
										</p>
									</>
								) : (
									<>
										<Label htmlFor="job-source">{copy("jobs.baseCv.label")}</Label>
										<NativeSelect
											id="job-source"
											className="truncate"
											directionText={cv.data.name}
											title={cv.data.name}
											value={resumeId}
											onChange={(event) =>
												void navigate({
													to: "/dashboard/resumes/$resumeId/job",
													params: { resumeId: event.target.value },
												})
											}
										>
											{!resumes?.some((document) => document.id === resumeId) && (
												<option value={resumeId} dir="auto">
													{cv.data.name}
												</option>
											)}
											{resumes?.map((document) => (
												<option key={document.id} value={document.id} dir="auto">
													{cvPickerLabel(document, cvFamilies)}
												</option>
											))}
										</NativeSelect>
									</>
								)}
							</div>
							{evidence.data?.job && (
								<div className="grid min-w-0 content-start gap-2">
									<p className="type-label text-ink-2">
										<Trans>Job title</Trans>
									</p>
									<div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
										<p className="type-body wrap-anywhere">
											<bdi dir="auto">{evidence.data.job.role}</bdi>
											{evidence.data.job.employer && (
												<>
													{" "}
													· <bdi dir="auto">{evidence.data.job.employer}</bdi>
												</>
											)}
										</p>
										<DialogTrigger render={<Button variant="secondary" className="shrink-0" />}>
											{copy("jobs.context.change")}
										</DialogTrigger>
									</div>
								</div>
							)}
						</SectionCard>
						{evidence.data?.selection && <DialogContent>{form}</DialogContent>}
					</Dialog>
					{evidence.data?.selection ? (
						<JobEvidencePage
							key={`${resumeId}:${evidence.data.selection.revision}`}
							resumeId={resumeId}
							data={evidence.data}
							onRefresh={() => void evidence.refetch()}
						/>
					) : (
						form
					)}
				</>
			) : null}
		</>
	);
}
