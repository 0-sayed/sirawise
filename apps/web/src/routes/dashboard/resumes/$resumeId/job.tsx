import { createFileRoute } from "@tanstack/react-router";
import { JobTargetPage } from "@/features/career/job-target-page";
import { cvWorkflowSearch } from "@/features/resume/variants/workflow-navigation";
export const Route = createFileRoute("/dashboard/resumes/$resumeId/job")({
	component: Page,
	validateSearch: cvWorkflowSearch,
});
function Page() {
	const { resumeId } = Route.useParams();
	const { origin } = Route.useSearch();
	return <JobTargetPage resumeId={resumeId} origin={origin} />;
}
