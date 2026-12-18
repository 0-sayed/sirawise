import { createFileRoute } from "@tanstack/react-router";
import { LanguageVersions } from "@/features/resume/variants/language-versions";
import { cvWorkflowSearch } from "@/features/resume/variants/workflow-navigation";
export const Route = createFileRoute("/dashboard/resumes/$resumeId/languages")({
	component: Page,
	validateSearch: cvWorkflowSearch,
});
function Page() {
	const { resumeId } = Route.useParams();
	const { origin } = Route.useSearch();
	return <LanguageVersions resumeId={resumeId} origin={origin} />;
}
