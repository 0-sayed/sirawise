import { createFileRoute, redirect } from "@tanstack/react-router";
import { VerifyEmailPage } from "@/features/auth/pages/verify-email";
import {
	cvIntentCallbackLocale,
	getAuthRedirectOptions,
	safeCallbackURL,
	verificationSearchSchema,
} from "@/features/auth/redirect";

export const Route = createFileRoute("/auth/verify-email")({
	validateSearch: verificationSearchSchema,
	beforeLoad: ({ context, search }) => {
		if (context.flags.disableEmailAuth) throw redirect({ to: "/auth/login", replace: true });
		if (search.done && !search.error) {
			const locale = search.locale ?? cvIntentCallbackLocale(search.callbackURL);
			const callbackURL = safeCallbackURL(search.callbackURL, locale);
			if (context.session) throw redirect(getAuthRedirectOptions(callbackURL));
			throw redirect({
				to: "/auth/login",
				search: { callbackURL, ...(locale ? { locale } : {}) },
				replace: true,
			});
		}
	},
	component: VerifyEmailPage,
});
