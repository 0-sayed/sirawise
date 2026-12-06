import type { IconName } from "@reactive-resume/ui/components/icon";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { BackNavigation } from "@reactive-resume/ui/components/back-navigation";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { PageHeader } from "@/components/layout/page-header";

type Page = {
	to:
		| "/dashboard/settings/account"
		| "/dashboard/settings/preferences"
		| "/dashboard/settings/ai"
		| "/dashboard/settings/privacy";
	icon: IconName;
	label: () => string;
};

// Six pages became three, each with one job (README §5.9).
const SETTINGS_PAGES: Page[] = [
	{
		to: "/dashboard/settings/privacy",
		icon: "shield-check",
		label: () => t({ message: "Privacy & data", context: "privacy.navigation.data" }),
	},
	{
		to: "/dashboard/settings/account",
		icon: "user-circle",
		label: () => t({ message: "Account", context: "account.settings.accountTab" }),
	},
	{
		to: "/dashboard/settings/preferences",
		icon: "sliders-horizontal",
		label: () => t({ message: "Preferences", context: "account.preferences.title" }),
	},
];

export const Route = createFileRoute("/dashboard/settings")({ component: RouteComponent });

function RouteComponent() {
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	const path = pathname.replace(/\/$/, "");
	const isRoot = path === "/dashboard/settings";
	const selected = path === "/dashboard/settings/delete-account" ? "/dashboard/settings/privacy" : path;
	const current = SETTINGS_PAGES.find((page) => page.to === selected);

	return (
		<div className="settings-content grid min-w-0 gap-6 max-sm:gap-4">
			<PageHeader
				backOnlyOnMobile
				title={current?.label() ?? t({ message: "Settings", context: "account.navigation.settings" })}
				back={
					!isRoot ? (
						<BackNavigation render={<Link to="/dashboard/settings" />}>
							<Trans context="account.navigation.settings">Settings</Trans>
						</BackNavigation>
					) : undefined
				}
			/>
			<nav
				aria-label={t({ message: "Settings", context: "account.navigation.settings" })}
				className="min-w-0 border-b border-line [view-transition-name:settings-nav] max-sm:hidden"
			>
				<div className="flex flex-wrap gap-1 pb-2">
					{SETTINGS_PAGES.map((page) => (
						<Link
							key={page.to}
							to={page.to}
							aria-current={page.to === selected ? "page" : undefined}
							className={buttonVariants({ variant: page.to === selected ? "secondary-accent" : "quiet" })}
						>
							<Icon name={page.icon} size={20} />
							{page.label()}
						</Link>
					))}
				</div>
			</nav>

			<div className="grid min-w-0 gap-8">
				<Outlet />
			</div>
		</div>
	);
}
