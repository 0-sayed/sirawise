import { t } from "@lingui/core/macro";
import { createFileRoute, redirect } from "@tanstack/react-router";
import z from "zod";
import { cvIntentSchema } from "@/features/documents/cv-intent";
import { CvStart } from "@/features/resume/guided/start";
import { formatPageTitle } from "@/libs/route-titles";
import { createNoindexFollowMeta } from "@/libs/seo";

export const Route = createFileRoute("/cv/start")({
	validateSearch: z.object({ cvIntent: cvIntentSchema.optional().catch(undefined) }),
	beforeLoad: ({ context }) => {
		if (context.session?.user.isAnonymous) throw redirect({ to: "/dashboard", replace: true });
	},
	component: StartPage,
	head: () => ({
		meta: [
			{ title: formatPageTitle(t({ context: "onboarding.method.title", message: "How would you like to start?" })) },
			createNoindexFollowMeta(),
		],
	}),
});

function StartPage() {
	const { cvIntent } = Route.useSearch();
	return <CvStart intent={cvIntent} />;
}
