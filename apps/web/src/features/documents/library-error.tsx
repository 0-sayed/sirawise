import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Button } from "@reactive-resume/ui/components/button";
import { PageFailureCard } from "@/components/layout/error-screen";

export function LibraryError({
	retrying,
	onRetry,
	trash = false,
}: {
	retrying: boolean;
	onRetry: () => void;
	trash?: boolean;
}) {
	return (
		<PageFailureCard
			title={trash ? <Trans>Couldn’t load Trash</Trans> : <Trans>Couldn’t load documents</Trans>}
			description={<Trans>Please try again.</Trans>}
		>
			<Button loading={retrying} onClick={onRetry}>
				<Trans>Try again</Trans>
			</Button>
			{trash && (
				<Button variant="secondary" nativeButton={false} render={<Link to="/dashboard" />}>
					<Trans>Back to my documents</Trans>
				</Button>
			)}
		</PageFailureCard>
	);
}
