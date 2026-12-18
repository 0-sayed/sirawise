import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { EditorSectionTrack } from "@reactive-resume/ui/components/tabs";
import { useEditorSectionScroll } from "../section-scroll";
import { useEditorStore } from "../store";
import { AddSectionAction } from "./add-section";
import { isSectionInUse } from "./model";
import { revealSelectionInPanel } from "./reveal";
import { useCurrentBuilderResumeSelector } from "@/features/resume/builder/draft";

const guidedSections = ["experience", "education", "skills", "summary"] as const;
type GuidedSection = (typeof guidedSections)[number];
const sectionSelector = ["basics", ...guidedSections].map((id) => `#sidebar-${id}`).join(", ");

export function WriteStepper({
	locked,
	onFinish,
	children,
}: {
	locked: boolean;
	onFinish: () => void;
	children?: ReactNode;
}) {
	const { t: translate } = useLingui();
	const { scrollRef, contentRef, active, setActive } = useEditorSectionScroll("sidebar-basics", sectionSelector);
	const [emptyStep, setEmptyStep] = useState<GuidedSection | null>(null);
	const added = useEditorStore((state) => state.addedSections);
	const available = useCurrentBuilderResumeSelector((resume) => {
		const recentlyAdded = new Set(added);
		return guidedSections.filter((section) => isSectionInUse(resume.data, section, recentlyAdded)).join(" ");
	});
	const sections = available.split(" ");
	const pendingStep = emptyStep && !sections.includes(emptyStep) ? emptyStep : null;
	const current = pendingStep ?? (active === "sidebar-basics" ? "contact" : active.slice("sidebar-".length));
	const labels = {
		contact: translate({ context: "editor.write.steps.contact", message: "Contact" }),
		experience: translate({ context: "editor.write.steps.experience", message: "Experience" }),
		education: translate({ context: "editor.write.steps.education", message: "Education" }),
		skills: translate({ context: "editor.write.steps.skills", message: "Skills" }),
		summary: translate({ context: "editor.write.steps.summary", message: "Summary" }),
		finish: translate({ context: "editor.write.steps.finish", message: "Finish" }),
	};

	return (
		<div className="grid h-full min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)]">
			<EditorSectionTrack
				role="navigation"
				aria-label={t({ context: "editor.write.steps.navigation", message: "CV writing steps" })}
				data-slot="write-stepper"
				className="max-sm:max-h-[calc(var(--space-64)*3)] max-sm:overflow-y-auto max-sm:overscroll-contain"
			>
				<ol className="flex min-w-full gap-1 max-sm:flex-wrap">
					{(["contact", ...guidedSections, "finish"] as const).map((step) => (
						<li key={step} className="grid flex-auto shrink-0">
							<Button
								size="editor-step"
								variant="quiet"
								className="editor-section-tab"
								aria-current={current === step ? "step" : undefined}
								disabled={locked && step !== "contact" && step !== "finish" && !sections.includes(step)}
								onClick={() => {
									if (step === "finish") return onFinish();
									if (step !== "contact" && !sections.includes(step)) {
										scrollRef.current?.scrollTo({ top: 0 });
										setEmptyStep(step);
										return;
									}
									setEmptyStep(null);
									setActive(step === "contact" ? "sidebar-basics" : `sidebar-${step}`);
									if (step === "contact") revealSelectionInPanel({ kind: "header" }, { focus: true });
									else revealSelectionInPanel({ kind: "section", sectionId: step }, { focus: true });
								}}
							>
								{labels[step]}
							</Button>
						</li>
					))}
				</ol>
			</EditorSectionTrack>
			<div
				ref={scrollRef}
				data-editor-section-scroll=""
				className="min-h-0 min-w-0 scroll-py-2 overflow-y-auto overscroll-contain"
				onScroll={(event) => {
					if (event.currentTarget.scrollTop > 0 && pendingStep) setEmptyStep(null);
				}}
			>
				<div ref={contentRef}>
					{pendingStep && !locked && (
						<div className="px-4 pt-4">
							<AddSectionAction type={pendingStep} />
						</div>
					)}
					{children}
				</div>
			</div>
		</div>
	);
}
