import { createFileRoute, redirect } from "@tanstack/react-router";
import { GuidedShell } from "@/features/resume/guided/guided-shell";
import { GuidedReviewDownload } from "@/features/resume/guided/review-download";
import { firstGuidedStep, parseGuidedStep } from "@/features/resume/guided/step-model";

export const Route = createFileRoute("/builder/$resumeId/guided/$step")({
	beforeLoad: ({ params, search }) => {
		if (!parseGuidedStep(params.step))
			throw redirect({
				to: "/builder/$resumeId/guided/$step",
				params: { ...params, step: firstGuidedStep },
				search,
				replace: true,
			});
	},
	component: GuidedPage,
});

function GuidedPage() {
	const step = parseGuidedStep(Route.useParams().step) ?? firstGuidedStep;
	return step === "review" ? <GuidedReviewDownload /> : <GuidedShell step={step} />;
}
