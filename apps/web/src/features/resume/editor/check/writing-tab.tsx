import { Trans } from "@lingui/react/macro";
import { Alert, AlertDescription, AlertTitle } from "@reactive-resume/ui/components/alert";
import { Icon } from "@reactive-resume/ui/components/icon";
import { ResumeReviewWorkspace, useResumeReviewSummary } from "../proposals/review-panel";
import { QuerySkeleton } from "@/components/query-skeleton";
import { StartPlanUsage } from "@/features/usage/start-plan-usage";

export function WritingTab() {
	const summary = useResumeReviewSummary();
	return (
		<div className="grid min-w-0 gap-4">
			{summary.state !== "off" && <StartPlanUsage authenticated />}
			{summary.state === "loading" ? (
				<QuerySkeleton shape="rows" label={<Trans>Loading assistant availability…</Trans>} />
			) : summary.state === "off" ? (
				<Alert variant="info">
					<Icon name="info" />
					<AlertTitle>
						<Trans>The assistant is currently unavailable</Trans>
					</AlertTitle>
					<AlertDescription>
						<Trans>You can keep writing and exporting.</Trans>
					</AlertDescription>
				</Alert>
			) : (
				<ResumeReviewWorkspace />
			)}
		</div>
	);
}
