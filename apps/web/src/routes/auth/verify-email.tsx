import { createFileRoute, redirect } from "@tanstack/react-router";
import { VerifyEmailPage } from "@/features/auth/pages/verify-email";
import {
	cvIntentCallbackLocale,
	safeCallbackURL,
	verificationDestination,
	verificationSearchSchema,
} from "@/features/auth/redirect";

export const Route = createFileRoute("/auth/verify-email")({
	validateSearch: verificationSearchSchema,
	beforeLoad: ({ context, search }) => {
		const locale = search.locale ?? cvIntentCallbackLocale(search.callbackURL);
		const callbackURL = safeCallbackURL(search.callbackURL, locale);
		if (context.flags.disableEmailAuth)
			throw redirect({ to: "/auth/login", search: { callbackURL, locale }, replace: true });
		if (search.done && !search.error) {
			if (context.session?.user.emailVerified && !context.session.user.isAnonymous) {
				const destination = verificationDestination(callbackURL, locale);
				if (destination.reloadDocument) return { verifiedServerCallback: destination.href };
				throw redirect({ ...destination, state: (previous) => ({ ...previous, verifiedEmailNotice: true }) });
			}
			throw redirect({
				to: "/auth/login",
				search: { callbackURL, ...(locale ? { locale } : {}) },
				state: (previous) => ({ ...previous, verifiedEmailNotice: true, verifiedEmail: search.email }),
				replace: true,
			});
		}
	},
	component: RouteComponent,
});

function RouteComponent() {
	const { verifiedServerCallback } = Route.useRouteContext();
	return <VerifyEmailPage verifiedServerCallback={verifiedServerCallback} />;
}
