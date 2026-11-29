import { Trans } from "@lingui/react/macro";
import { Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BackNavigation } from "@reactive-resume/ui/components/back-navigation";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { AuthErrorSummary } from "../components/auth-error-summary";
import { AuthHeading } from "../components/auth-heading";
import { useAuthCopy } from "../copy.generated";
import { authErrorMessage } from "../errors";
import { verificationCallback } from "../redirect";
import { useUiLocale } from "@/features/locale/provider";
import { authClient } from "@/libs/auth/client";

export function VerifyEmailPage() {
	const { email, error: tokenError } = useSearch({ from: "/auth/verify-email" });
	const { callbackURL } = useSearch({ from: "/auth" });
	const { locale } = useUiLocale();
	const copy = useAuthCopy();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [remaining, setRemaining] = useState(0);
	useEffect(() => {
		if (!remaining) return;
		const timer = setTimeout(() => setRemaining((value) => value - 1), 1000);
		return () => clearTimeout(timer);
	}, [remaining]);
	async function resend() {
		if (!email) return;
		setPending(true);
		setError(null);
		try {
			const result = await authClient.sendVerificationEmail({
				email,
				callbackURL: verificationCallback(email, callbackURL, locale),
			});
			if (result.error) {
				setError(authErrorMessage(result.error.code));
				return;
			}
			setRemaining(60);
		} catch {
			setError(authErrorMessage(undefined));
		} finally {
			setPending(false);
		}
	}
	return (
		<>
			<div className="grid size-14 place-items-center self-center rounded-full bg-accent-soft text-accent-text">
				<Icon name={tokenError ? "clock" : "envelope-simple"} size={24} />
			</div>
			<div className="space-y-1 text-center">
				<AuthHeading>{copy(tokenError ? "auth.verifyEmail.error.expiredTitle" : "auth.verifyEmail.title")}</AuthHeading>
				<p className="type-body wrap-anywhere text-ink-2">
					{email
						? copy(tokenError ? "auth.verifyEmail.error.expiredHint" : "auth.verifyEmail.sentToHint", {
								email: `\u2066${email}\u2069`,
							})
						: copy("auth.verifyEmail.securityHint")}
				</p>
			</div>
			<AuthErrorSummary message={error} />
			<div className="grid gap-1 rounded-xl bg-info-soft p-4 type-body text-info-text">
				<h2 className="flex items-center gap-1.5 font-semibold">
					<Icon name="info" size={16} />
					{copy("auth.verifyEmail.deliveryTitle")}
				</h2>
				<p>{copy("auth.verifyEmail.deliveryHint")}</p>
				<p>{copy("auth.verifyEmail.expiryHint")}</p>
			</div>
			{email && (
				<Button variant="secondary" size="lg" onClick={() => void resend()} loading={pending} disabled={remaining > 0}>
					<Icon name="arrows-clockwise" size={18} />
					{copy("auth.verifyEmail.resend")}
					{remaining > 0 ? ` (${remaining})` : ""}
				</Button>
			)}
			<div aria-live="polite" className="type-body text-ink-2">
				{remaining > 0 && <Trans>Verification email requested. Check your inbox.</Trans>}
			</div>
			<BackNavigation render={<Link to="/auth/login" search={{ callbackURL, locale }} />}>
				{copy("auth.navigation.backToSignIn")}
			</BackNavigation>
			<Link
				to="/auth/register"
				search={{ callbackURL, locale }}
				className={buttonVariants({ variant: "link", size: "link-touch" })}
			>
				<span className="font-normal text-ink-2">{copy("auth.verifyEmail.wrongAddress")}</span>
				{copy("auth.verifyEmail.changeAddress")}
			</Link>
		</>
	);
}
