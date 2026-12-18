import { t } from "@lingui/core/macro";
import { createFileRoute, redirect } from "@tanstack/react-router";
import z from "zod";
import { cvIntentCallback, cvIntentSchema } from "@/features/documents/cv-intent";
import { CvStart } from "@/features/resume/guided/start";
import { formatPageTitle } from "@/libs/route-titles";
import { createNoindexFollowMeta } from "@/libs/seo";

export const Route = createFileRoute("/cv/start")({
	validateSearch: z.object({ cvIntent: cvIntentSchema.optional().catch(undefined) }),
	beforeLoad: ({ context, search, location }) => {
		const { flags, locale } = context;
		const user = context.session?.user;
		const intent = search.cvIntent;
		if (!intent && !user?.isAnonymous) return;
		const callbackURL = intent ? cvIntentCallback(intent, locale) : "/cv/start";
		if (!user || user.isAnonymous) {
			const to =
				flags.disableSignups || flags.disableEmailAuth || (!user && flags.allowGuestLogin)
					? "/auth/login"
					: "/auth/register";
			throw redirect({ to, search: { locale, callbackURL }, replace: true });
		}
		if (!user.emailVerified)
			throw redirect({ to: "/auth/verify-email", search: { locale, callbackURL, email: user.email }, replace: true });
		if (intent === "improve")
			throw redirect({
				to: "/dashboard",
				search: { locale, cvIntent: intent },
				state: location.state,
				replace: true,
			});
	},
	component: StartPage,
	head: ({ match }) => ({
		meta: [
			{
				title: formatPageTitle(
					match.search.cvIntent === "create"
						? t`Build your CV in steps`
						: t({ context: "onboarding.method.title", message: "How would you like to start?" }),
				),
			},
			createNoindexFollowMeta(),
		],
	}),
});

function StartPage() {
	const { cvIntent } = Route.useSearch();
	return <CvStart intent={cvIntent} />;
}
