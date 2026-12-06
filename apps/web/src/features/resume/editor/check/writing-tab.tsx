import { Trans } from "@lingui/react/macro";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { ResumeReviewWorkspace, useResumeReviewSummary } from "../proposals/review-panel";
import { QuerySkeleton } from "@/components/query-skeleton";
import { useAssistantCopy } from "@/features/assistant/copy.generated";
import { StartPlanUsage } from "@/features/usage/start-plan-usage";

export function WritingTab() {
	const summary = useResumeReviewSummary();
	const copy = useAssistantCopy();
	return (
		<div className="grid min-w-0 gap-4">
			<StartPlanUsage authenticated showLimit={summary.state === "off"} />
			{summary.state === "loading" ? (
				<QuerySkeleton shape="rows" label={<Trans>Loading assistant availability…</Trans>} />
			) : summary.state === "off" ? (
				<EmptyState
					icon="sparkle"
					density="compact"
					title={copy("review.assistant.status.disabled")}
					description={copy("review.assistant.disabledHint")}
				/>
			) : (
				<ResumeReviewWorkspace />
			)}
		</div>
	);
}
