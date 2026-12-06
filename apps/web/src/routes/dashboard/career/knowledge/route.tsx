import type { IconName } from "@reactive-resume/ui/components/icon";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, useMatchRoute } from "@tanstack/react-router";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { cn } from "@reactive-resume/utils/style";
import { orpc } from "@/libs/orpc/client";

export const Route = createFileRoute("/dashboard/career/knowledge")({
	component: KnowledgeLayout,
});

type Section = {
	to:
		| "/dashboard/career/knowledge/facts"
		| "/dashboard/career/knowledge/stories/{-$storyId}"
		| "/dashboard/career/knowledge/preferences";
	match: string;
	icon: IconName;
	label: string;
	count?: number | undefined;
};

/** Knowledge: facts, stories and preferences. A sticky subnav at md and up, a segmented row above on phones. */
function KnowledgeLayout() {
	const matchRoute = useMatchRoute();
	const facts = useQuery(orpc.career.facts.queryOptions({ input: { applicationId: null, all: true } }));
	const stories = useQuery(orpc.career.stories.queryOptions({ input: { applicationId: null } }));
	const sections: Section[] = [
		{
			to: "/dashboard/career/knowledge/facts",
			match: "/dashboard/career/knowledge/facts",
			icon: "list-checks",
			label: t`Facts`,
			count: facts.data?.filter((fact) => fact.status !== "forgotten").length,
		},
		{
			to: "/dashboard/career/knowledge/stories/{-$storyId}",
			match: "/dashboard/career/knowledge/stories",
			icon: "book-open",
			label: t`Stories`,
			count: stories.data?.length,
		},
		{
			to: "/dashboard/career/knowledge/preferences",
			match: "/dashboard/career/knowledge/preferences",
			icon: "sliders-horizontal",
			label: t({
				message: "Preferences",
				context: "Career preferences: the roles, places, pay and ways of working you want",
			}),
		},
	];

	return (
		<div className="grid min-w-0 items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,4fr)]">
			<aside className="grid gap-5 [view-transition-name:knowledge-nav] md:sticky md:top-6">
				<nav aria-label={t`Knowledge`} className="flex flex-wrap gap-1 md:grid">
					{sections.map((section) => {
						const selected = Boolean(matchRoute({ to: section.match, fuzzy: true }));
						return (
							<Button
								key={section.to}
								variant={selected ? "secondary-accent" : "ghost"}
								size="row"
								className={cn("flex-1 justify-start whitespace-normal", selected && "font-semibold")}
								render={<Link to={section.to} aria-current={selected ? "page" : undefined} />}
							>
								<Icon name={section.icon} className="hidden md:block" />
								<span className="md:flex-1">{section.label}</span>
								{section.count !== undefined && (
									<span dir="ltr" className="hidden type-metadata md:inline">
										{section.count}
									</span>
								)}
							</Button>
						);
					})}
				</nav>
				<p className="hidden type-metadata text-ink-3 md:block">
					<Trans>
						Your enabled facts, stories and preferences can be sent to your AI connection when you use coaching tools or
						scheduled interview preparation. In chat, the Knowledge switch controls what is added to each message.
					</Trans>
				</p>
			</aside>
			<div className="min-w-0">
				<Outlet />
			</div>
		</div>
	);
}
