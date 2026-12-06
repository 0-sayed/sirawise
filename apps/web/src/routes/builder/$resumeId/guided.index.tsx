import { createFileRoute, redirect } from "@tanstack/react-router";
import { firstGuidedStep } from "@/features/resume/guided/step-model";

export const Route = createFileRoute("/builder/$resumeId/guided/")({
	beforeLoad: ({ params, search }) => {
		throw redirect({
			to: "/builder/$resumeId/guided/$step",
			params: { ...params, step: firstGuidedStep },
			search,
			replace: true,
		});
	},
});
