import { Trans } from "@lingui/react/macro";
import { Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ActionGroup } from "@reactive-resume/ui/components/action-group";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { FieldError } from "@reactive-resume/ui/components/field-error";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { AuthErrorSummary } from "../components/auth-error-summary";
import { AuthHeading } from "../components/auth-heading";
import { useAuthCopy } from "../copy.generated";
import { authErrorMessage, validAuthEmail } from "../errors";
import { verificationCallback } from "../redirect";
import { useUiLocale } from "@/features/locale/provider";
import { authClient } from "@/libs/auth/client";

export function VerifyEmailPage({ verifiedServerCallback }: { verifiedServerCallback?: string | undefined }) {
	const copy = useAuthCopy();
	if (!verifiedServerCallback) return <EmailVerificationRecovery />;
	return (
		<>
			<AuthHeading>{copy("auth.verifyEmail.success")}</AuthHeading>
			<Button render={<a href={verifiedServerCallback} />} nativeButton={false}>
				<Trans>Continue</Trans>
			</Button>
		</>
	);
}

function EmailVerificationRecovery() {
	const { email, error: tokenError } = useSearch({ from: "/auth/verify-email" });
	const { callbackURL } = useSearch({ from: "/auth" });
	const { locale } = useUiLocale();
	const copy = useAuthCopy();
	const [error, setError] = useState<string | null>(null);
	const [addressInvalid, setAddressInvalid] = useState(false);
	const [enteredEmail, setEnteredEmail] = useState("");
	const [pending, setPending] = useState(false);
	const [remaining, setRemaining] = useState(0);
	useEffect(() => {
		if (!remaining) return;
		const timer = setTimeout(() => setRemaining((value) => value - 1), 1000);
		return () => clearTimeout(timer);
	}, [remaining]);
	async function resend() {
		const address = email ?? enteredEmail.trim();
		setAddressInvalid(false);
		if (!validAuthEmail(address)) {
			setAddressInvalid(true);
			document.getElementById("verify-email-address")?.focus();
			setError(authErrorMessage("INVALID_EMAIL"));
			return;
		}
		setPending(true);
		setError(null);
		try {
			const result = await authClient.sendVerificationEmail({
				email: address,
				callbackURL: verificationCallback(address, callbackURL, locale),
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
			<div className="grid size-11 place-items-center rounded-full bg-accent-soft text-accent-text">
				<Icon name={tokenError ? "clock" : "envelope-simple"} size={24} />
			</div>
			<AuthHeading
				description={
					email
						? copy(tokenError ? "auth.verifyEmail.error.expiredHint" : "auth.verifyEmail.sentToHint", {
								email: `\u2066${email}\u2069`,
							})
						: copy("auth.verifyEmail.securityHint")
				}
			>
				{copy(tokenError ? "auth.verifyEmail.error.expiredTitle" : "auth.verifyEmail.title")}
			</AuthHeading>
			<AuthErrorSummary message={addressInvalid ? null : error} />
			<div className="grid gap-1 type-metadata text-ink-2">
				<h2 className="type-label">{copy("auth.verifyEmail.deliveryTitle")}</h2>
				<div className="grid gap-1">
					<p>{copy("auth.verifyEmail.deliveryHint")}</p>
					<p>{copy("auth.verifyEmail.expiryHint")}</p>
					<p>
						{copy("auth.verifyEmail.existingAccountHint")}{" "}
						<Link
							className="text-accent-text underline underline-offset-2"
							to="/auth/forgot-password"
							search={{ locale }}
						>
							{copy("auth.verifyEmail.resetPasswordLink")}
						</Link>
						.
					</p>
				</div>
			</div>
			<form
				noValidate
				className="grid gap-3"
				onSubmit={(event) => {
					event.preventDefault();
					void resend();
				}}
			>
				{!email && (
					<label className="grid gap-1.5 type-label">
						{copy("auth.email.label")}
						<Input
							id="verify-email-address"
							aria-invalid={addressInvalid || undefined}
							aria-describedby={addressInvalid ? "verify-email-address-error" : undefined}
							type="email"
							autoComplete="email"
							dir="ltr"
							required
							value={enteredEmail}
							onChange={(event) => setEnteredEmail(event.target.value)}
						/>
						<FieldError id="verify-email-address-error">{addressInvalid ? error : null}</FieldError>
					</label>
				)}
				<ActionGroup responsive="fit" tone="inherit">
					<Button type="submit" size="lg" loading={pending} disabled={remaining > 0}>
						<Icon name="arrows-clockwise" />
						{copy("auth.verifyEmail.resend")}
						{remaining > 0 ? ` (${remaining})` : ""}
					</Button>
					<Link
						to="/auth/login"
						search={{ callbackURL, locale }}
						className={buttonVariants({ variant: "secondary", size: "lg" })}
					>
						{copy("auth.navigation.backToSignIn")}
					</Link>
				</ActionGroup>
			</form>
			<div aria-live="polite" className="type-body text-ink-2 empty:hidden">
				{remaining > 0 && <Trans>Verification email requested. Check your inbox.</Trans>}
			</div>
			<div className="border-t border-line">
				<Link
					to="/auth/register"
					search={{ callbackURL, locale }}
					className={buttonVariants({ variant: "link", size: "link-touch", className: "flex-wrap justify-start" })}
				>
					<span className="font-normal text-ink-2">{copy("auth.verifyEmail.wrongAddress")}</span>
					{copy("auth.verifyEmail.changeAddress")}
				</Link>
			</div>
		</>
	);
}
