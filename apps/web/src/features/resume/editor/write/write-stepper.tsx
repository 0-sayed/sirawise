import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { useEditorStore } from "../store";
import { AddSectionAction } from "./add-section";
import { isSectionInUse } from "./model";
import { revealSelectionInPanel } from "./reveal";
import { useCurrentBuilderResumeSelector } from "@/features/resume/builder/draft";

const guidedSections = ["experience", "education", "skills", "summary"] as const;
type GuidedSection = (typeof guidedSections)[number];
type WriteStep = "contact" | GuidedSection;

export function WriteStepper({ locked, onFinish }: { locked: boolean; onFinish: () => void }) {
	const { t: translate } = useLingui();
	const [current, setCurrent] = useState<WriteStep>("contact");
	const added = useEditorStore((state) => state.addedSections);
	const available = useCurrentBuilderResumeSelector((resume) => {
		const recentlyAdded = new Set(added);
		return guidedSections.filter((section) => isSectionInUse(resume.data, section, recentlyAdded)).join(" ");
	});
	const sections = available.split(" ");
	const labels = {
		contact: translate({ context: "editor.write.steps.contact", message: "Contact" }),
		experience: translate({ context: "editor.write.steps.experience", message: "Experience" }),
		education: translate({ context: "editor.write.steps.education", message: "Education" }),
		skills: translate({ context: "editor.write.steps.skills", message: "Skills" }),
		summary: translate({ context: "editor.write.steps.summary", message: "Summary" }),
		finish: translate({ context: "editor.write.steps.finish", message: "Finish" }),
	};

	return (
		<div className="grid min-w-0 gap-2">
			<nav
				aria-label={t({ context: "editor.write.steps.navigation", message: "CV writing steps" })}
				className="min-w-0 overflow-x-auto rounded-lg bg-chrome p-1"
				data-slot="write-stepper"
			>
				<ol className="flex w-max min-w-full gap-1">
					{(["contact", ...guidedSections, "finish"] as const).map((step) => (
						<li key={step} className="grid flex-auto">
							<Button
								size="editor-step"
								variant={current === step ? "control" : "quiet"}
								className="aria-[current=step]:border-accent aria-[current=step]:bg-accent-soft aria-[current=step]:text-accent-text"
								aria-current={current === step ? "step" : undefined}
								disabled={locked && step !== "contact" && step !== "finish" && !sections.includes(step)}
								onClick={() => {
									if (step === "finish") return onFinish();
									setCurrent(step);
									if (step === "contact") revealSelectionInPanel({ kind: "header" }, { focus: true });
									else if (sections.includes(step))
										revealSelectionInPanel({ kind: "section", sectionId: step }, { focus: true });
								}}
							>
								{labels[step]}
							</Button>
						</li>
					))}
				</ol>
			</nav>
			{current !== "contact" && !locked && !sections.includes(current) && <AddSectionAction type={current} />}
		</div>
	);
}
