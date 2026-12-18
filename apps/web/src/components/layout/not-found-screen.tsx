import type { ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { Link, useRouteContext } from "@tanstack/react-router";
import { Button } from "@reactive-resume/ui/components/button";
import { PageFailure, PageFailureCard } from "./error-screen";
import { AppShell } from "@/routes/dashboard/-components/app-shell";

export function RouteRecovery({ title, description }: { title: ReactNode; description: ReactNode }) {
	const { t } = useLingui();
	const { locale, session } = useRouteContext({ from: "__root__" });
	if (session?.user.emailVerified)
		return (
			<AppShell contentLabel={t`Workspace content`}>
				<PageFailureCard title={title} description={description}>
					<Button nativeButton={false} role="link" render={<Link to="/dashboard" activeOptions={{ exact: true }} />}>
						<Trans>Back to my documents</Trans>
					</Button>
				</PageFailureCard>
			</AppShell>
		);

	return (
		<main id="main-content">
			<PageFailure title={title} description={description}>
				<Button nativeButton={false} role="link" render={<Link to="/" search={{ locale }} />}>
					<Trans>Home</Trans>
				</Button>
			</PageFailure>
		</main>
	);
}

export function NotFoundScreen() {
	return (
		<RouteRecovery
			title={<Trans>Page not found</Trans>}
			description={<Trans>This link may be incomplete or out of date.</Trans>}
		/>
	);
}
