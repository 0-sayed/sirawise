import type { CvIntent } from "@/features/documents/cv-intent";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { useMemo } from "react";
import { Alert, AlertActions, AlertDescription, AlertTitle } from "@reactive-resume/ui/components/alert";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { cn } from "@reactive-resume/utils/style";
import { GuidedPreviewPane } from "./preview-pane";
import { startSample } from "./start-sample";
import { guidedSteps } from "./step-model";
import { guidedStepLabels } from "./steps";
import { BrandIcon } from "@/components/ui/brand-icon";
import { useDialogStore } from "@/dialogs/store";
import { BaseCvLimitNotice } from "@/features/documents/base-cv-limit";
import { cvIntentCallback } from "@/features/documents/cv-intent";
import { useStartDocument } from "@/features/documents/new-document-dialog";
import { useUiLocale } from "@/features/locale/provider";
import { LocaleSwitch } from "@/features/locale/switch";
import { usePublicCopy } from "@/features/public-copy";
import { StartPlanUsage } from "@/features/usage/start-plan-usage";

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
		if (door === "create") void startBlank("guided");
		else openDialog("document.new", { intent: "improve" });
	}

	return (
		<div className="grid min-h-svh grid-rows-[auto_minmax(0,1fr)] bg-bg lg:h-svh lg:overflow-hidden">
			<header className="border-b border-line bg-chrome">
				<div className="landing-container flex items-center justify-between gap-2 py-2">
					<Link to="/" search={{ locale }} aria-label="Sirawise">
						<BrandIcon />
					</Link>
					<div className="flex items-center gap-2">
						<LocaleSwitch compact />
						<Link
							to={canStart ? "/dashboard" : "/auth/login"}
							search={
								canStart ? { locale } : { locale, callbackURL: intent ? cvIntentCallback(intent, locale) : "/cv/start" }
							}
							className={buttonVariants({ variant: "control" })}
						>
							{canStart ? (
								copy("landing.navigation.workspace")
							) : (
								<Trans context="common.navigation.signIn">Sign in</Trans>
							)}
						</Link>
					</div>
				</div>
			</header>
			<main
				id="main-content"
				className="landing-container grid min-h-0 gap-5 py-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-8 lg:py-8"
			>
				<div className="flex min-h-0 min-w-0 flex-col gap-4 lg:justify-center-safe lg:gap-6 lg:overflow-auto">
					<h1 className="type-title">
						<Trans context="onboarding.method.title">How would you like to start?</Trans>
					</h1>
					<StartPlanUsage authenticated={Boolean(canStart)} />
					<div className="grid gap-3 sm:grid-cols-2">
						<SectionCard
							variant="spacious"
							className={cn(
								"h-full grid-rows-[auto_auto_1fr_auto] content-stretch",
								intent === "create" && "border-accent",
							)}
						>
							<Icon name="file-plus" className="text-accent-text" />
							<h2 className="type-section">
								<Trans>Start from scratch</Trans>
							</h2>
							<p className="type-body text-ink-2">
								<Trans>Build your CV step by step.</Trans>
							</p>
							<Button
								className="mt-auto w-fit self-end"
								loading={creating}
								disabled={createUncertain}
								onClick={() => select("create")}
							>
								<Trans context="onboarding.choice.create">Create a new CV</Trans>
							</Button>
						</SectionCard>
						<SectionCard
							variant="spacious"
							className={cn(
								"h-full grid-rows-[auto_auto_1fr_auto] content-stretch",
								intent === "improve" && "border-accent",
							)}
						>
							<Icon name="upload-simple" className="text-accent-text" />
							<h2 className="type-section">
								<Trans context="onboarding.upload.title">Upload an existing CV</Trans>
							</h2>
							<p className="type-body text-ink-2">
								<Trans>Review what we read from your file before saving.</Trans>
							</p>
							<Button
								variant="secondary-accent"
								className="mt-auto w-fit self-end"
								disabled={creating}
								onClick={() => select("improve")}
							>
								<Trans>Upload CV</Trans>
							</Button>
						</SectionCard>
					</div>
					{createUncertain && (
						<Alert variant="warn">
							<Icon name="warning-circle" />
							<AlertTitle>
								<Trans>Could not confirm that your CV was created</Trans>
							</AlertTitle>
							<AlertDescription>
								<Trans>Look for the CV in your workspace before you try again.</Trans>
							</AlertDescription>
							<AlertActions>
								<Link to="/dashboard" className={buttonVariants({ variant: "secondary" })}>
									{copy("landing.navigation.workspace")}
								</Link>
							</AlertActions>
						</Alert>
					)}
					{!!baseCvLimit && (
						<BaseCvLimitNotice
							busy={creating}
							error={baseCvLimit}
							onOpen={(resumeId) => {
								void navigate({ to: "/builder/$resumeId", params: { resumeId } });
							}}
						/>
					)}
					<SectionCard variant="spacious">
						<nav aria-label={t`CV builder steps`}>
							<h2 className="mb-2 type-section">
								<Trans>Build your CV in steps</Trans>
							</h2>
							<ol className="grid grid-cols-2 gap-3 xl:grid-cols-3">
								{guidedSteps.map((step, index) => (
									<li key={step} className="flex min-w-0 items-center gap-2 type-label">
										<span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-text">
											{index + 1}
										</span>
										{labels[step]}
									</li>
								))}
							</ol>
						</nav>
					</SectionCard>
				</div>
				<div className="grid min-h-0 max-lg:h-96">
					<GuidedPreviewPane sample={sample} />
				</div>
			</main>
		</div>
	);
}
