import type { CvIntent } from "@/features/documents/cv-intent";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ActionChoice } from "@reactive-resume/ui/components/action-choice";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { FieldError } from "@reactive-resume/ui/components/field-error";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { Label } from "@reactive-resume/ui/components/label";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { GuidedFrame, GuidedNextButton, GuidedPreviewSheet } from "./guided-shell";
import { GuidedPreviewPane } from "./preview-pane";
import { startSample } from "./start-sample";
import { guidedResumeDestination } from "./step-model";
import { guidedStepLabels, validateHeadline } from "./steps";
import { BrandIcon } from "@/components/ui/brand-icon";
import { useDialogStore } from "@/dialogs/store";
import { BaseCvLimitNotice } from "@/features/documents/base-cv-limit";
import { cvIntentCallback } from "@/features/documents/cv-intent";
import { CreationUncertainNotice, useStartDocument } from "@/features/documents/new-document-dialog";
import { useUiLocale } from "@/features/locale/provider";
import { LocaleSwitch } from "@/features/locale/switch";
import { usePublicCopy } from "@/features/public-copy";
import { ResumeImportDrafts } from "@/features/resume/import/resume-drafts";
import { StartPlanUsage } from "@/features/usage/start-plan-usage";
import { orpc } from "@/libs/orpc/client";

type CreateAttempt = { ownerId: string; pending: true } | { ownerId: string; resumeId: string };

type CvStartProps = { intent: CvIntent | undefined };

export function CvStart({ intent }: CvStartProps) {
	const { locale } = useUiLocale();
	const { session, flags } = useRouteContext({ strict: false });
	const navigate = useNavigate();
	const copy = usePublicCopy();
	const openDialog = useDialogStore((state) => state.openDialog);
	const { startBlank, creating, createUncertain, baseCvLimit } = useStartDocument();
	const sample = useMemo(() => startSample(locale), [locale]);
	const labels = guidedStepLabels();
	const canStart = session?.user.emailVerified;
	const creatingCv = intent === "create" && Boolean(canStart);
	const ownerId = session?.user.id;
	const [jobTitle, setJobTitle] = useState("");
	const [submitted, setSubmitted] = useState(false);
	const titleError = submitted ? validateHeadline(jobTitle) : undefined;
	const [documentLocale, setDocumentLocale] = useState(() => {
		const chosen = window.history.state?.guidedDocumentLocale;
		return chosen === "ar-SA" || chosen === "en-US" ? chosen : locale;
	});
	const [entryAttempt, setEntryAttempt] = useState(
		() => window.history.state?.guidedCreate as CreateAttempt | undefined,
	);
	const attempt = entryAttempt?.ownerId === ownerId ? entryAttempt : undefined;
	const usage = useQuery({ ...orpc.ai.usage.get.queryOptions(), enabled: Boolean(canStart), retryOnMount: false });
	const baseCvs = usage.data?.baseCvs;
	const baseFull = baseCvs?.limit != null && baseCvs.used >= baseCvs.limit;
	const cannotType =
		creating || Boolean(attempt) || usage.isPending || usage.isError || baseFull || Boolean(baseCvLimit);

	function advance() {
		if (!ownerId) return;
		const entryKey = window.history.state?.__TSR_key;
		const location = window.location.href;
		const state = window.history.state?.guidedCreate as CreateAttempt | undefined;
		if (state && state.ownerId === ownerId) {
			if ("resumeId" in state) {
				const destination = guidedResumeDestination(state.resumeId, locale);
				void navigate({ ...destination, params: { ...destination.params, step: "contact" }, replace: true });
			}
			return;
		}
		if (cannotType) return;
		setSubmitted(true);
		if (validateHeadline(jobTitle)) {
			document.getElementById("first-cv-title")?.focus();
			return;
		}
		void startBlank({
			replace: true,
			jobTitle,
			documentLocale,
			checkpoint: (value) => {
				if (window.location.href !== location || window.history.state?.__TSR_key !== entryKey) return false;
				const marker = value === "pending" ? { ownerId, pending: true as const } : value && { ownerId, ...value };
				window.history.replaceState({ ...window.history.state, guidedCreate: marker }, "");
				setEntryAttempt(marker);
				return true;
			},
		});
	}

	function select(door: CvIntent) {
		const callbackURL = cvIntentCallback(door, locale);
		if (!session) {
			const to = flags.disableSignups || flags.allowGuestLogin ? "/auth/login" : "/auth/register";
			void navigate({ to, search: { locale, callbackURL } });
			return;
		}
		if (!canStart) {
			void navigate({
				to: "/auth/verify-email",
				search: { locale, callbackURL, email: session.user.email },
			});
			return;
		}
		if (door === "create") void navigate({ to: "/cv/start", search: { locale, cvIntent: "create" } });
		else openDialog("document.new", { intent: "improve" });
	}

	const headerActions = (
		<>
			<LocaleSwitch compact />
			<Link
				to={canStart ? "/dashboard" : "/auth/login"}
				search={
					canStart ? { locale } : { locale, callbackURL: intent ? cvIntentCallback(intent, locale) : "/cv/start" }
				}
				className={buttonVariants({ variant: "control", size: "header" })}
			>
				{canStart ? copy("landing.navigation.workspace") : <Trans context="common.navigation.signIn">Sign in</Trans>}
			</Link>
		</>
	);
	const openExistingCv = (resumeId: string) => {
		void navigate({ to: "/builder/$resumeId", params: { resumeId } });
	};
	const showLimit = creatingCv && (baseFull || Boolean(baseCvLimit)) && !(attempt && "resumeId" in attempt);
	const plan = (
		<StartPlanUsage
			authenticated={Boolean(canStart)}
			summaryOnly
			baseLimitNotice={
				!baseCvLimit &&
				usage.data && <BaseCvLimitNotice usage={usage.data} onOpen={openExistingCv} fallbackToDocuments />
			}
		/>
	);
	const creationNotices = (
		<>
			{(createUncertain || (attempt && "pending" in attempt && !creating)) && (
				<CreationUncertainNotice>
					<Link to="/dashboard" className={buttonVariants({ variant: "secondary" })}>
						<Trans context="editor.navigation.documentsTitle">My documents</Trans>
					</Link>
				</CreationUncertainNotice>
			)}
			{!!baseCvLimit && (
				<BaseCvLimitNotice error={baseCvLimit} busy={creating} onOpen={openExistingCv} fallbackToDocuments />
			)}
		</>
	);

	if (creatingCv && !showLimit) {
		return (
			<GuidedFrame
				step="job-title"
				header={headerActions}
				onSubmit={advance}
				sample={sample}
				back={
					<Link to="/dashboard" search={{ locale }} className={buttonVariants({ variant: "control" })}>
						<Icon name="caret-left" />
						<Trans>Back</Trans>
					</Link>
				}
				nextAction={
					<GuidedNextButton
						next="contact"
						loading={creating}
						disabled={cannotType && !(attempt && "resumeId" in attempt && !creating)}
					/>
				}
			>
				<div className="grid gap-1.5">
					<Label htmlFor="first-cv-title">{labels["job-title"]}</Label>
					<Input
						id="first-cv-title"
						dir="auto"
						autoComplete="organization-title"
						aria-invalid={Boolean(titleError)}
						aria-describedby={titleError ? "first-cv-title-error" : undefined}
						value={jobTitle}
						disabled={cannotType}
						onChange={(event) => setJobTitle(event.target.value)}
					/>
					<FieldError id="first-cv-title-error">{titleError}</FieldError>
				</div>
				<div className="grid gap-1.5">
					<Label htmlFor="first-cv-language">
						<Trans>CV language</Trans>
					</Label>
					<NativeSelect
						id="first-cv-language"
						value={documentLocale}
						disabled={cannotType}
						onChange={(event) => setDocumentLocale(event.target.value === "ar-SA" ? "ar-SA" : "en-US")}
					>
						<option value="ar-SA">العربية</option>
						<option value="en-US">English</option>
					</NativeSelect>
				</div>
				{plan}
				{creationNotices}
			</GuidedFrame>
		);
	}

	return (
		<div className="grid min-h-svh grid-rows-[auto_minmax(0,1fr)] bg-bg lg:h-svh lg:overflow-hidden">
			<header className="border-b border-line bg-chrome">
				<div className="landing-container flex items-center justify-between gap-2 py-2">
					<Link to="/" search={{ locale }} className="shrink-0" aria-label="Sirawise">
						<span className="sm:hidden">
							<BrandIcon variant="icon" />
						</span>
						<span className="hidden sm:inline">
							<BrandIcon />
						</span>
					</Link>
					<div className="flex flex-wrap items-center justify-end gap-2">{headerActions}</div>
				</div>
			</header>
			{showLimit ? (
				<main id="main-content" className="landing-container py-5">
					<BaseCvLimitNotice
						error={baseCvLimit}
						usage={usage.data}
						onOpen={openExistingCv}
						onJobCopy={(resumeId) => void navigate({ to: "/dashboard/resumes/$resumeId/job", params: { resumeId } })}
						fallbackToDocuments
					/>
				</main>
			) : (
				<main
					id="main-content"
					className="landing-container grid min-h-0 gap-5 py-5 lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)] lg:gap-8 lg:py-8"
				>
					<div className="flex min-h-0 min-w-0 flex-col gap-4 lg:justify-center-safe lg:gap-6 lg:overflow-auto">
						<h1 className="type-title">
							<Trans context="onboarding.method.title">How would you like to start?</Trans>
						</h1>
						{plan}
						<div className="grid gap-3">
							{!baseFull && !baseCvLimit && (!canStart || !usage.isPending) && (
								<ActionChoice
									icon={<Icon name="pencil-simple" />}
									title={t({ context: "onboarding.choice.create", message: "Create a new CV" })}
									description={t`Build your CV step by step.`}
									onClick={() => select("create")}
								/>
							)}
							<ActionChoice
								icon={<Icon name="upload-simple" />}
								title={t({ context: "onboarding.upload.title", message: "Upload an existing CV" })}
								description={t`Review what we read from your file before saving.`}
								onClick={() => select("improve")}
							/>
						</div>
						<div className="lg:hidden">
							<GuidedPreviewSheet sample={sample} />
						</div>
						{ownerId && canStart && <ResumeImportDrafts ownerId={ownerId} />}
						{creationNotices}
					</div>
					<div className="hidden min-h-0 min-w-0 lg:grid">
						<GuidedPreviewPane sample={sample} />
					</div>
				</main>
			)}
		</div>
	);
}
