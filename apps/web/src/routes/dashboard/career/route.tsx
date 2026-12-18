import type { IconName } from "@reactive-resume/ui/components/icon";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { createFileRoute, Link, Outlet, useMatchRoute } from "@tanstack/react-router";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Tabs, TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { DashboardBodyPanel, PageHeader } from "@/components/layout/page-header";

export const Route = createFileRoute("/dashboard/career")({
	component: CareerLayout,
});

type Place = {
	to:
		| "/dashboard/career"
		| "/dashboard/career/coach/{-$conversationId}"
		| "/dashboard/career/knowledge/facts"
		| "/dashboard/career/offers";
	match: string;
	icon: IconName;
	label: string;
};

/** Career: Today, Coach, Knowledge and Offers under one header. The selected place's underline slides between them. */
function CareerLayout() {
	const matchRoute = useMatchRoute();
	const places: Place[] = [
		{ to: "/dashboard/career", match: "/dashboard/career/", icon: "tray", label: t`Today` },
		{
			to: "/dashboard/career/coach/{-$conversationId}",
			match: "/dashboard/career/coach",
			icon: "sparkle",
			label: t`Coach`,
		},
		{
			to: "/dashboard/career/knowledge/facts",
			match: "/dashboard/career/knowledge",
			icon: "books",
			label: t`Knowledge`,
		},
		{ to: "/dashboard/career/offers", match: "/dashboard/career/offers", icon: "scales", label: t`Offers` },
	];
	if (matchRoute({ to: "/dashboard/career/information", fuzzy: true })) return <Outlet />;
	const current = places.find((place) => matchRoute({ to: place.match, fuzzy: place.match !== "/dashboard/career/" }));

	return (
		<div className="contents">
			<PageHeader title={<Trans>Career</Trans>}>
				<Tabs value={current?.to ?? null} className="max-w-full min-w-0 overflow-x-auto">
					<TabsList size="toolbar" variant="track" aria-label={t`Career`}>
						{places.map((place) => (
							<TabsTrigger
								key={place.to}
								value={place.to}
								nativeButton={false}
								render={<Link to={place.to} aria-current={place === current ? "page" : undefined} />}
							>
								<Icon name={place.icon} size={18} />
								{place.label}
							</TabsTrigger>
						))}
					</TabsList>
				</Tabs>
			</PageHeader>
			<DashboardBodyPanel aria-label={current?.label ?? t`Career`} className="lg:flex lg:flex-col">
				<Outlet />
			</DashboardBodyPanel>
		</div>
	);
}
