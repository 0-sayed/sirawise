import { t } from "@lingui/core/macro";
import { createFileRoute, redirect } from "@tanstack/react-router";
import z from "zod";
import { cvIntentCallback, cvIntentSchema } from "@/features/documents/cv-intent";
import { CvStart } from "@/features/resume/guided/start";
import { formatPageTitle } from "@/libs/route-titles";
import { createNoindexFollowMeta } from "@/libs/seo";

export const Route = createFileRoute("/cv/start")({
	validateSearch: z.object({ cvIntent: cvIntentSchema.optional().catch(undefined) }),
	beforeLoad: ({ context, search }) => {
		if (!context.session?.user.isAnonymous) return;
		const { flags, locale } = context;
		const to = flags.disableSignups || flags.disableEmailAuth ? "/auth/login" : "/auth/register";
		const callbackURL = search.cvIntent ? cvIntentCallback(search.cvIntent, locale) : "/cv/start";
		throw redirect({ to, search: { locale, callbackURL }, replace: true });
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
