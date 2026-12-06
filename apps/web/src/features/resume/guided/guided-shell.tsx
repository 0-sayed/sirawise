import type { GuidedStep } from "./step-model";
import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@reactive-resume/ui/components/sheet";
import { useKeyboardInset } from "@reactive-resume/ui/hooks/use-keyboard-inset";
import { cn } from "@reactive-resume/utils/style";
import { useCurrentBuilderResumeSelector, useIsResumeLocked, useResumeStore } from "../builder/draft";
import { RecoveryPrompt } from "../editor/recovery-prompt";
import { SaveConflict } from "../editor/save-conflict";
import { OfflineBanner, SaveStatus } from "../editor/save-status";
import { validateEmail, validateUrl } from "../editor/write/fields";
import { GuidedEntries } from "./entry-list";
import { GuidedPreviewPane } from "./preview-pane";
import { GuidedSkills } from "./skills-step";
import { guidedNeighbors, guidedProgress, guidedSteps, hasContactName } from "./step-model";
import {
	ContactFields,
	ExperienceFields,
	guidedStepLabels,
	JobTitleFields,
	SummaryFields,
	validateHeadline,
} from "./steps";
import { BrandIcon } from "@/components/ui/brand-icon";
import { LocaleSwitch } from "@/features/locale/switch";

const builder = getRouteApi("/builder/$resumeId");
const guided = getRouteApi("/builder/$resumeId/guided/$step");

function stepIntroduction(step: GuidedStep) {
	if (step === "job-title") return t`Enter the job title you want to apply for.`;
	if (step === "contact") return t`Add the details employers can use to contact you.`;
	if (step === "experience") return t`Describe what you did and what changed because of your work.`;
	if (step === "education") return t`List the education relevant to the job you want.`;
	if (step === "summary") return t`Introduce yourself in two or three sentences using facts from your CV.`;
	return null;
}

type GuidedShellProps = {
	step: GuidedStep;
	review?: { summary: ReactNode; content: ReactNode; actions: ReactNode; preview: ReactNode };
};

export function GuidedShell({ step, review }: GuidedShellProps) {
	const { resumeId } = builder.useParams();
	const labels = guidedStepLabels();
	const navigate = guided.useNavigate();
	const { previous, next } = guidedNeighbors(step);
	const form = useRef<HTMLFormElement>(null);
	const heading = useRef<HTMLHeadingElement>(null);
	const recovery = useResumeStore((state) => !!state.recoveryDraft);
	const conflict = useResumeStore((state) => state.saveStatus === "conflict");
	const blocked = recovery || conflict;
	const locked = useIsResumeLocked();
	const data = useCurrentBuilderResumeSelector((resume) => resume.data);
	const complete = guidedProgress(data);
	const keyboardInset = useKeyboardInset();
	const [validationStep, setValidationStep] = useState<GuidedStep>();
	const [stepsOpen, setStepsOpen] = useState(false);
	const formId = "guided-cv-form";
	const editorSearch = (search: ReturnType<typeof builder.useSearch>) => ({ ...search, guidedStep: step });

	useEffect(() => {
		form.current?.scrollTo({ top: 0 });
		heading.current?.focus({ preventScroll: true });
	}, [step]);

	function firstInvalidField() {
		if (locked) return;
		const { basics } = useResumeStore.getState().resume?.data ?? data;
		if (step === "job-title" && validateHeadline(basics.headline)) return "headline";
		if (step !== "contact") return;
		if (!hasContactName(basics.name)) return "name";
		if (validateEmail(basics.email)) return "email";
		if (validateUrl(basics.website.url)) return "website";
	}

	function goNext() {
		if (!next || blocked) return;
		const invalid = firstInvalidField();
		if (invalid) {
			setValidationStep(step);
			form.current?.querySelector<HTMLElement>(`[name="${invalid}"]`)?.focus();
			return;
		}
		if (!locked && (step === "experience" || step === "education" || step === "skills")) {
			const inputs = form.current?.querySelectorAll<HTMLElement>(
				'input[aria-invalid="true"]:not([name="custom-skill"])',
			);
			const visibleInvalid = Array.from(inputs ?? []).find((input) => input.checkVisibility());
			if (visibleInvalid) {
				visibleInvalid.focus();
				return;
			}
		}
		setValidationStep(undefined);
		// The parent draft blocker saves this resume before switching layouts or steps.
		void navigate({ to: "/builder/$resumeId/guided/$step", params: { resumeId, step: next }, search: true });
	}

	const preview = (
		<Sheet>
			<SheetTrigger render={<Button variant="control" />}>
				<Icon name="eye" className="max-sm:hidden" />
				<Trans>Preview</Trans>
			</SheetTrigger>
			<SheetContent side="bottom" presentation="screen" closeLabel={t`Back to editing`}>
				<SheetHeader className="border-b border-line">
					<SheetTitle>
						<Trans>CV preview</Trans>
					</SheetTitle>
				</SheetHeader>
				<div className="landing-container grid min-h-0 max-w-3xl flex-1 pb-4">
					<GuidedPreviewPane />
				</div>
			</SheetContent>
		</Sheet>
	);

	const fullEditorAction = (
		<Link
			to="/builder/$resumeId"
			params={{ resumeId }}
			search={editorSearch}
			className={buttonVariants({ variant: "control" })}
		>
			<Trans>Full editor</Trans>
		</Link>
	);

	function stepList(phone: boolean) {
		return (
			<ol className={phone ? "grid gap-1 px-4 pb-4" : "grid grid-cols-7 items-start gap-2"}>
				{guidedSteps.map((slug, index) => {
					const done = complete[slug];
					return (
						<li key={slug} className="min-w-0">
							<Link
								to="/builder/$resumeId/guided/$step"
								params={{ resumeId, step: slug }}
								search={true}
								aria-current={slug === step ? "step" : undefined}
								onClick={() => {
									setStepsOpen(false);
									setValidationStep(undefined);
								}}
								className={buttonVariants({
									variant: "quiet",
									className: cn(
										"w-full",
										phone ? "justify-start" : "h-auto flex-col gap-1 py-2 text-center whitespace-normal",
									),
								})}
							>
								<span
									className={cn(
										"grid size-6 shrink-0 place-items-center rounded-full border border-line bg-surface type-label",
										slug === step
											? "border-accent bg-accent text-on-accent"
											: done && "bg-accent-soft text-accent-text",
									)}
								>
									{done && slug !== step ? (
										<>
											<Icon name="check" />
											<span className="sr-only">
												<Trans>Step complete</Trans>
											</span>
										</>
									) : (
										index + 1
									)}
								</span>
								<span className="type-label">{labels[slug]}</span>
							</Link>
						</li>
					);
				})}
			</ol>
		);
	}

	return (
		<div
			className="grid h-dvh grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-hidden bg-bg"
			style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
		>
			<header className="border-b border-line bg-chrome">
				<div className="landing-container flex items-center justify-between gap-2 py-2">
					<Link to="/dashboard" className="shrink-0" aria-label={t`Back to documents`}>
						<span className="sm:hidden">
							<BrandIcon variant="icon" />
						</span>
						<span className="hidden sm:inline">
							<BrandIcon />
						</span>
					</Link>
					<div className="flex min-w-0 items-center justify-end gap-2 sm:gap-4">
						<SaveStatus />
						{fullEditorAction}
						<LocaleSwitch compact />
					</div>
				</div>
			</header>
			<nav aria-label={t`CV builder steps`} className="border-b border-line bg-chrome">
				<div className="landing-container hidden md:block">{stepList(false)}</div>
				<div className="landing-container flex flex-col gap-1 py-2 md:hidden">
					<div className="grid grid-cols-7 gap-1" aria-hidden="true">
						{guidedSteps.map((slug) => (
							<span
								key={slug}
								className={cn("h-1 rounded-full bg-line", (slug === step || complete[slug]) && "bg-accent")}
							/>
						))}
					</div>
					<div className="flex items-center justify-between gap-2 type-label">
						<Trans>
							Step {guidedSteps.indexOf(step) + 1} of {guidedSteps.length}
						</Trans>
						<Sheet open={stepsOpen} onOpenChange={setStepsOpen}>
							<SheetTrigger render={<Button variant="quiet" />}>
								<Trans>View steps</Trans>
								<Icon name="caret-down" />
							</SheetTrigger>
							<SheetContent side="bottom">
								<SheetHeader>
									<SheetTitle>
										<Trans>CV builder steps</Trans>
									</SheetTitle>
								</SheetHeader>
								{stepList(true)}
							</SheetContent>
						</Sheet>
					</div>
				</div>
			</nav>
			<main
				id="main-content"
				className={cn(
					"landing-container grid min-h-0 gap-4 py-3 md:grid-cols-2 md:py-5",
					review && "max-md:content-start max-md:overflow-auto md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]",
				)}
			>
				<SectionCard
					variant="flush"
					className={cn(
						"max-h-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)] self-start overflow-hidden",
						review && "max-md:max-h-none md:self-stretch",
					)}
				>
					<form
						id={formId}
						ref={form}
						noValidate
						onSubmit={(event) => {
							event.preventDefault();
							goNext();
						}}
						aria-labelledby="guided-step-title"
						data-slot="guided-step-panel"
						className={cn("min-h-0 overflow-auto p-4 md:p-6", review && "md:flex md:flex-col md:overflow-hidden")}
					>
						<div className="mb-4 grid gap-1">
							<h1 id="guided-step-title" ref={heading} tabIndex={-1} className="type-title-s outline-none">
								{labels[step]}
							</h1>
							{stepIntroduction(step) && <p className="type-body text-ink-2">{stepIntroduction(step)}</p>}
						</div>
						{conflict ? (
							<SaveConflict />
						) : recovery ? (
							<RecoveryPrompt />
						) : (
							<div className={cn("grid gap-3", review && "min-h-0 md:flex md:flex-col")}>
								<OfflineBanner />
								{locked && !review && (
									<p className="type-body text-ink-2">
										<Trans>This CV is locked.</Trans>
									</p>
								)}
								{review ? (
									<>
										<div className="shrink-0">{review.summary}</div>
										<div
											data-slot="guided-review-scroll"
											className="grid min-h-0 content-start gap-4 md:flex-1 md:overflow-y-auto md:overscroll-contain"
										>
											{review.content}
										</div>
									</>
								) : (
									<fieldset disabled={locked} className="min-w-0" key={step}>
										{step === "job-title" && <JobTitleFields showValidation={validationStep === step} />}
										{step === "contact" && <ContactFields showValidation={validationStep === step} />}
										{step === "experience" && <ExperienceFields locked={locked} />}
										{step === "education" && <GuidedEntries type="education" locked={locked} />}
										{step === "skills" && <GuidedSkills locked={locked} />}
										{step === "summary" && <SummaryFields locked={locked} />}
									</fieldset>
								)}
							</div>
						)}
					</form>
				</SectionCard>
				{review ? (
					<div className="grid min-h-0 min-w-0 max-md:order-first max-md:h-80">{review.preview}</div>
				) : (
					<div className="hidden min-h-0 min-w-0 md:grid">
						<GuidedPreviewPane />
					</div>
				)}
			</main>
			<footer className="border-t border-line bg-chrome pb-[env(safe-area-inset-bottom)]">
				<div className="landing-container flex items-center justify-between gap-2 py-2">
					{previous ? (
						<Link
							to="/builder/$resumeId/guided/$step"
							params={{ resumeId, step: previous }}
							search={true}
							className={buttonVariants({ variant: "control" })}
						>
							<Icon name="caret-left" />
							<Trans>Back</Trans>
						</Link>
					) : (
						<Link to="/dashboard" className={buttonVariants({ variant: "control" })}>
							<Icon name="caret-left" />
							<Trans>Back</Trans>
						</Link>
					)}
					{review ? review.actions : preview}
					{next && (
						<Button type="submit" form={formId} disabled={blocked}>
							{next === "review" ? (
								labels.review
							) : (
								<>
									<span className="sm:hidden">
										<Trans>Next</Trans>
									</span>
									<span className="max-sm:hidden">
										<Trans>Next: {labels[next]}</Trans>
									</span>
								</>
							)}
							<Icon name="caret-right" />
						</Button>
					)}
				</div>
			</footer>
		</div>
	);
}
