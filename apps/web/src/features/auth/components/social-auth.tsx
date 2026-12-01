import type { RouterOutput } from "@/libs/orpc/client";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearch } from "@tanstack/react-router";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { toast } from "@reactive-resume/ui/components/toast";
import { cn } from "@reactive-resume/utils/style";
import { useAuthCopy } from "../copy.generated";
import { getAuthRedirectOptions, getGoogleSignInOptions, getOAuthPasskeyOptions, isOAuthRedirect } from "../redirect";
import { authClient } from "@/libs/auth/client";
import { ENTER_CLASS } from "@/libs/motion";
import { orpc } from "@/libs/orpc/client";
import { sessionQueryKey } from "@/libs/root-context";

type SocialAuthProps = { intent?: "sign-in" | "sign-up"; showEmailDivider?: boolean };

export function SocialAuth({ intent = "sign-in", showEmailDivider = true }: SocialAuthProps) {
	const { data: discovered = {}, isLoading } = useQuery(orpc.auth.providers.list.queryOptions());
	const { callbackURL } = useSearch({ from: "/auth" });
	const copy = useAuthCopy();
	const providers: SocialAuthButtonsProps["providers"] = {
		...(discovered.google ? { google: discovered.google } : {}),
		...(intent === "sign-in" && discovered.passkey ? { passkey: discovered.passkey } : {}),
	};
	// Available providers have no known shape before discovery. Do not invent workspace-loading content in auth.
	if (isLoading || Object.keys(providers).length === 0) return null;

	const buttons = <SocialAuthButtons providers={providers} callbackURL={callbackURL} />;
	return (
		<>
			{intent === "sign-up" && buttons}
			{showEmailDivider && (
				<div className="flex items-center gap-x-2">
					<hr className="flex-1" />
					<span className="type-metadata font-medium">
						{intent === "sign-up" ? (
							copy("auth.signUp.emailDivider")
						) : (
							<Trans context="Choose to authenticate with a social provider (Google, GitHub, etc.) instead of email and password">
								or continue with
							</Trans>
						)}
					</span>
					<hr className="flex-1" />
				</div>
			)}
			{intent === "sign-in" && buttons}
		</>
	);
}

type SocialAuthButtonsProps = {
	providers: RouterOutput["auth"]["providers"]["list"];
};

function SocialAuthButtons({ providers, callbackURL }: SocialAuthButtonsProps & { callbackURL?: string }) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const copy = useAuthCopy();

	const runSignIn = async (
		fn: () => Promise<{ data?: unknown; error: { message?: string | undefined } | null }>,
		isPasskey = false,
	) => {
		const toastId = toast.add({ type: "loading", description: t`Signing in...` });
		const { data, error } = await fn();
		if (error) {
			toast.add({
				type: "error",
				description:
					error.message ||
					t({
						comment: "Fallback toast when sign-in fails without an error message",
						message: "Failed to sign in. Please try again.",
					}),
				id: toastId,
			});
			return;
		}
		toast.close(toastId);
		if (isOAuthRedirect(data)) return;
		await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
		if (isPasskey) void router.navigate(getAuthRedirectOptions(callbackURL));
		else await router.invalidate();
	};

	return (
		<div className={cn(ENTER_CLASS, "grid gap-4")}>
			{providers.google && (
				<Button
					size="lg"
					variant="secondary"
					onClick={() =>
						runSignIn(() => authClient.signIn.social({ provider: "google", ...getGoogleSignInOptions(callbackURL) }))
					}
				>
					{copy("common.auth.continueWithGoogle")}
				</Button>
			)}
			{providers.passkey && (
				<Button
					size="lg"
					variant="secondary"
					onClick={() =>
						runSignIn(
							() => authClient.signIn.passkey({ autoFill: false, ...getOAuthPasskeyOptions(callbackURL) }),
							true,
						)
					}
				>
					<Icon name="fingerprint" />
					<Trans comment="Label for passkey sign-in button">Passkey</Trans>
				</Button>
			)}
		</div>
	);
}
