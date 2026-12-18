import { Trans } from "@lingui/react/macro";
import { createFileRoute, Link } from "@tanstack/react-router";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { PublicShell } from "@/features/help/public-shell";
export const Route = createFileRoute("/deletion-requested")({ component: DeletionRequestedPage });
function DeletionRequestedPage() {
	const { locale } = Route.useRouteContext();
	return (
		<PublicShell
			focused
			statusPage
			title={<Trans context="privacy.deletion.requestedTitle">What happens after requesting account deletion?</Trans>}
		>
			<p>
				<Trans context="workspace.privacy.c4f7d23573b7">
					When your deletion request is accepted, you lose access on all devices. Deletion may take time. We send a
					separate confirmation when it is complete.
				</Trans>
			</p>
			<p>
				<Trans context="workspace.privacy.1ae0761f13c8">
					This page does not confirm whether we received your request.
				</Trans>
			</p>
			<Link to="/help" search={{ locale }} className={buttonVariants({ variant: "link", size: "link-touch" })}>
				<Trans>Contact support</Trans>
			</Link>
		</PublicShell>
	);
}
