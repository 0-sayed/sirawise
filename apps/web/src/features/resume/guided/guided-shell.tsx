import type { GuidedStep } from "./step-model";
import type { ComponentProps, ComponentPropsWithRef, ReactNode, Ref } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { createLink, getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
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
const StepLink = createLink(function StepAnchor({ href, children, ...props }: ComponentPropsWithRef<"a">) {
	return (
		<a {...props} href={href} aria-current={props["aria-current"] === "page" ? "step" : undefined}>
			{children}
		</a>
	);
});

function stepIntroduction(step: GuidedStep) {
	if (step === "job-title") return t`Enter the job title you want to apply for.`;
	if (step === "contact") return t`Add the details employers can use to contact you.`;
	if (step === "experience") return t`Describe what you did and what changed because of your work.`;
	if (step === "education") return t`List the education relevant to the job you want.`;
	if (step === "skills") return t({ context: "guided.skills.hint", message: "Add 8 to 10 skills." });
	if (step === "summary") return t`Introduce yourself in two or three sentences using facts from your CV.`;
	return null;
}

type GuidedShellProps = {
	step: GuidedStep;
	review?:
		| {
				summary: ReactNode;
				content: ReactNode;
				actions: ReactNode;
				preview: ReactNode;
				revision?: ComponentProps<typeof GuidedPreviewPane>["revision"];
		  }
		| undefined;
};

export function GuidedShell({ step, review }: GuidedShellProps) {
	const { resumeId } = builder.useParams();
	const { guidedStep: returnStep } = builder.useSearch();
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
	const [validationStep, setValidationStep] = useState<GuidedStep>();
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

	const fullEditorAction = (
		<Link
			to="/builder/$resumeId"
			params={{ resumeId }}
			search={editorSearch}
			className={buttonVariants({ variant: "control", size: "header" })}
		>
			<Trans>Full editor</Trans>
		</Link>
	);

	return (
		<GuidedFrame
			step={step}
			resumeId={resumeId}
			complete={complete}
			review={review}
			form={form}
			heading={heading}
			onSubmit={goNext}
			onStepLink={() => setValidationStep(undefined)}
			onSelectStep={(selected) => {
				setValidationStep(undefined);
				void navigate({ to: "/builder/$resumeId/guided/$step", params: { resumeId, step: selected }, search: true });
			}}
			header={
				<>
					<SaveStatus />
					<LocaleSwitch compact />
					{fullEditorAction}
				</>
			}
			headingExtra={
				!review &&
				returnStep === "review" && (
					<Link
						to="/builder/$resumeId/guided/$step"
						params={{ resumeId, step: "review" }}
						search={(search: ReturnType<typeof builder.useSearch>) => ({ ...search, guidedStep: undefined })}
						className={cn(buttonVariants({ variant: "secondary" }), "justify-self-start")}
					>
						<Trans context="guided.review.return">Back to review</Trans>
					</Link>
				)
			}
			replacement={conflict ? <SaveConflict /> : recovery ? <RecoveryPrompt /> : undefined}
			beforePanel={<OfflineBanner />}
			back={
				previous ? (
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
				)
			}
			nextAction={next && <GuidedNextButton next={next} disabled={blocked} />}
		>
			{locked && !review && (
				<p className="type-body text-ink-2">
					<Trans>This CV is locked.</Trans>
				</p>
			)}
			<fieldset disabled={locked} className="min-w-0" key={step}>
				{step === "job-title" && <JobTitleFields showValidation={validationStep === step} />}
				{step === "contact" && <ContactFields showValidation={validationStep === step} />}
				{step === "experience" && <ExperienceFields locked={locked} />}
				{step === "education" && <GuidedEntries type="education" locked={locked} />}
				{step === "skills" && <GuidedSkills locked={locked} />}
				{step === "summary" && <SummaryFields locked={locked} />}
			</fieldset>
		</GuidedFrame>
	);
}

type GuidedFrameProps = GuidedShellProps & {
	resumeId?: string;
	complete?: ReturnType<typeof guidedProgress>;
	form?: Ref<HTMLFormElement>;
	heading?: Ref<HTMLHeadingElement>;
	onSubmit: () => void;
	onSelectStep?: (step: GuidedStep) => void;
	onStepLink?: () => void;
	header: ReactNode;
	headingExtra?: ReactNode;
	beforePanel?: ReactNode;
	replacement?: ReactNode;
	back: ReactNode;
	nextAction: ReactNode;
	sample?: ComponentProps<typeof GuidedPreviewPane>["sample"];
	children: ReactNode;
};

const guidedFormId = "guided-cv-form";

export function GuidedNextButton({
	next,
	disabled,
	loading = false,
}: {
	next: GuidedStep;
	disabled?: boolean;
	loading?: boolean;
}) {
	const labels = guidedStepLabels();
	return (
		<Button type="submit" form={guidedFormId} disabled={disabled} loading={loading}>
			<span className="sm:hidden">
				<Trans>Next</Trans>
			</span>
			<span className="max-sm:hidden">{next === "review" ? labels.review : <Trans>Next: {labels[next]}</Trans>}</span>
		</Button>
	);
}

export function GuidedPreviewSheet(props: ComponentProps<typeof GuidedPreviewPane>) {
	return (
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
					<GuidedPreviewPane {...props} />
				</div>
			</SheetContent>
		</Sheet>
	);
}

export function GuidedFrame({
	step,
	resumeId,
	complete,
	review,
	form,
	heading,
	onSubmit,
	onSelectStep,
	onStepLink,
	header,
	headingExtra,
	beforePanel,
	replacement,
	back,
	nextAction,
	sample,
	children,
}: GuidedFrameProps) {
	const labels = guidedStepLabels();
	const keyboardInset = useKeyboardInset();
	const stepClass = buttonVariants({ variant: "quiet", size: "mobile-nav", className: "w-full text-center" });

	return (
		<div
			className="grid h-dvh grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-hidden bg-bg"
			style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
		>
			<header className="border-b border-line bg-chrome">
				<div className="landing-container flex items-center justify-between gap-2 py-2 max-sm:[&>*]:shrink-0">
					<Link to="/dashboard" className="shrink-0" aria-label={t`Back to documents`}>
						<span className="sm:hidden">
							<BrandIcon variant="icon" />
						</span>
						<span className="hidden sm:inline">
							<BrandIcon />
						</span>
					</Link>
					<div className="flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-4">{header}</div>
				</div>
			</header>
			<nav aria-label={t`CV builder steps`} className="border-b border-line bg-chrome">
				<div className="landing-container py-2 md:hidden">
					<NativeSelect
						aria-label={t`CV builder steps`}
						value={step}
						onChange={(event) => {
							const selected = guidedSteps.find((slug) => slug === event.target.value);
							if (selected) onSelectStep?.(selected);
						}}
					>
						{guidedSteps.map((slug, index) => (
							<option key={slug} value={slug} disabled={!resumeId && slug !== step}>
								{index + 1} / {guidedSteps.length} · {labels[slug]}
							</option>
						))}
					</NativeSelect>
				</div>
				<ol className="landing-container hidden grid-cols-7 gap-2 md:grid">
					{guidedSteps.map((slug, index) => {
						const active = slug === step;
						const done = complete?.[slug] && !active;
						const indicator = (
							<>
								<span
									className={cn(
										"grid size-6 shrink-0 place-items-center rounded-full border border-line bg-surface type-label",
										active && "border-accent bg-accent text-on-accent",
										done && "bg-accent-soft text-accent-text",
									)}
								>
									{done ? (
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
								<span className="type-label wrap-anywhere">{labels[slug]}</span>
							</>
						);
						return (
							<li key={slug} className="flex min-w-0">
								{resumeId ? (
									<StepLink
										to="/builder/$resumeId/guided/$step"
										params={{ resumeId, step: slug }}
										search={true}
										onClick={onStepLink}
										className={stepClass}
									>
										{indicator}
									</StepLink>
								) : (
									<button
										type="button"
										disabled={!active}
										aria-disabled={!active || undefined}
										aria-current={active ? "step" : undefined}
										className={stepClass}
									>
										{indicator}
									</button>
								)}
							</li>
						);
					})}
				</ol>
			</nav>
			<main
				id="main-content"
				className={cn(
					"grid min-h-0 guided-workspace gap-4 py-3 md:py-5",
					review && "max-md:content-start max-md:overflow-auto",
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
						id={guidedFormId}
						ref={form}
						noValidate
						onSubmit={(event) => {
							event.preventDefault();
							onSubmit();
						}}
						aria-labelledby="guided-step-title"
						data-slot="guided-step-panel"
						className={cn(
							"min-h-0 overflow-auto p-4 md:p-6",
							review && "md:flex md:flex-col md:overflow-hidden md:pb-4",
						)}
					>
						<div className="mb-4 grid gap-1">
							<h1 id="guided-step-title" ref={heading} tabIndex={-1} className="type-title-s outline-none">
								{labels[step]}
							</h1>
							{stepIntroduction(step) && <p className="type-body text-ink-2">{stepIntroduction(step)}</p>}
							{headingExtra}
						</div>
						{replacement ?? (
							<div className={cn("grid gap-3", review && "min-h-0 md:flex md:flex-col")}>
								{beforePanel}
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
									children
								)}
							</div>
						)}
					</form>
				</SectionCard>
				{review && (
					<div className="order-first md:hidden">
						<GuidedPreviewSheet revision={review.revision} />
					</div>
				)}
				<div className="hidden min-h-0 min-w-0 md:grid">
					{review ? review.preview : <GuidedPreviewPane sample={sample} />}
				</div>
			</main>
			<footer className="border-t border-line bg-chrome pb-[env(safe-area-inset-bottom)]">
				<div className="landing-container flex items-center justify-between gap-2 py-2 max-sm:[&>*]:shrink-0">
					{back}
					{review ? (
						review.actions
					) : (
						<div className="md:hidden">
							<GuidedPreviewSheet sample={sample} />
						</div>
					)}
					{nextAction}
				</div>
			</footer>
		</div>
	);
}
