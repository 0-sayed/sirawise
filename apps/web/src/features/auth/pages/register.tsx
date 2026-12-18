import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { FieldError } from "@reactive-resume/ui/components/field-error";
import { Input } from "@reactive-resume/ui/components/input";
import { AuthErrorSummary } from "../components/auth-error-summary";
import { AuthHeading } from "../components/auth-heading";
import { SocialAuth } from "../components/social-auth";
import { useAuthCopy } from "../copy.generated";
import { authErrorField, validAuthEmail, authErrorMessage } from "../errors";
import { safeCallbackURL, verificationCallback } from "../redirect";
import { PasswordInput } from "@/components/input/password-input";
import { useUiLocale } from "@/features/locale/provider";
import { authClient } from "@/libs/auth/client";

export function RegisterPage({ disableEmailAuth }: { disableEmailAuth: boolean }) {
	const copy = useAuthCopy();
	const { locale } = useUiLocale();
	const { callbackURL, reauthenticate } = useSearch({ from: "/auth" });
	const navigate = useNavigate();
	const [value, setValue] = useState({ email: "", password: "" });
	const [consent, setConsent] = useState(false);
	const consentControl = useRef<HTMLElement>(null);
	const submitting = useRef(false);
	const [errorField, setErrorField] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitting.current) return;
		setError(null);
		setErrorField(null);
		const email = value.email.trim();
		const code = !validAuthEmail(email)
			? "INVALID_EMAIL"
			: value.password.length < 8
				? "PASSWORD_TOO_SHORT"
				: value.password.length > 64
					? "PASSWORD_TOO_LONG"
					: null;
		if (code) {
			setError(authErrorMessage(code));
			const field = authErrorField(code);
			setErrorField(field);
			document.getElementById(`register-${field}`)?.focus();
			return;
		}
		if (!consent) {
			setErrorField("consent");
			setError(t`Accept the terms to continue.`);
			consentControl.current?.focus();
			return;
		}
		if (!event.currentTarget.checkValidity()) return;
		submitting.current = true;
		setPending(true);
		try {
			const result = await authClient.signUp.email({
				email,
				password: value.password,
				name: copy("auth.signUp.accountLabel"),
				uiLocale: locale,
				callbackURL: verificationCallback(email, callbackURL, locale),
			});
			if (result.error) {
				setError(authErrorMessage(result.error.code));
				setErrorField(authErrorField(result.error.code));
				return;
			}
			await navigate({
				to: "/auth/verify-email",
				search: { email, callbackURL: safeCallbackURL(callbackURL, locale), locale },
				replace: true,
			});
		} catch {
			setError(authErrorMessage(undefined));
		} finally {
			submitting.current = false;
			setPending(false);
		}
	}
	return (
		<>
			<AuthHeading description={copy("auth.signUp.subtitle")}>{copy("auth.signUp.title")}</AuthHeading>
			<AuthErrorSummary message={errorField ? null : error} />
			{!disableEmailAuth && (
				<form noValidate className="grid gap-3" onSubmit={submit}>
					<label className="grid gap-1.5 type-label">
						{copy("auth.email.label")}
						<Input
							className="font-normal"
							id="register-email"
							aria-invalid={errorField === "email" || undefined}
							aria-describedby={errorField === "email" ? "register-email-error" : undefined}
							name="email"
							dir="ltr"
							type="email"
							autoComplete="email"
							required
							value={value.email}
							onChange={(e) => setValue({ ...value, email: e.target.value })}
						/>
						<FieldError id="register-email-error">{errorField === "email" ? error : null}</FieldError>
					</label>
					<label className="grid gap-1.5 type-label">
						<span id="register-password-label">{copy("common.fields.password")}</span>
						<PasswordInput
							id="register-password"
							aria-invalid={errorField === "password" || undefined}
							aria-labelledby="register-password-label"
							aria-describedby={
								errorField === "password" ? "register-password-hint register-password-error" : "register-password-hint"
							}
							name="password"
							autoComplete="new-password"
							required
							minLength={8}
							maxLength={64}
							value={value.password}
							onChange={(e) => setValue({ ...value, password: e.target.value })}
						/>
						<span id="register-password-hint" className="type-metadata font-normal text-ink-3">
							{copy("auth.signUp.passwordHint")}
						</span>
						<FieldError id="register-password-error">{errorField === "password" ? error : null}</FieldError>
					</label>
					<div>
						<label className="flex min-h-11 items-center gap-2 type-body text-ink-2">
							<Checkbox
								ref={consentControl}
								required
								name="consent"
								checked={consent}
								aria-invalid={errorField === "consent" || undefined}
								aria-describedby={errorField === "consent" ? "register-consent-error" : undefined}
								onCheckedChange={(checked) => {
									setConsent(checked);
									if (checked && errorField === "consent") {
										setErrorField(null);
										setError(null);
									}
								}}
							/>
							<span className="min-w-0 wrap-anywhere">{copy("auth.signUp.consent")}</span>
						</label>
						<FieldError id="register-consent-error">{errorField === "consent" ? error : null}</FieldError>
						<Link
							to="/privacy-and-terms"
							search={{ locale, tab: "terms" }}
							target="_blank"
							rel="noopener"
							className={buttonVariants({ variant: "link", size: "link-touch" })}
						>
							{copy("auth.signUp.legalLink")}
						</Link>
					</div>
					<Button type="submit" loading={pending} size="lg">{t`Sign up`}</Button>
				</form>
			)}
			<SocialAuth intent="sign-up" showEmailDivider={!disableEmailAuth} />
			<p className="flex flex-wrap items-center gap-x-2 border-t border-line type-body text-ink-2">
				<span>
					<Trans>Already have an account?</Trans>
				</span>
				<Link
					className={buttonVariants({ variant: "link", size: "link-touch" })}
					to="/auth/login"
					search={{ callbackURL, reauthenticate, locale }}
				>
					<Trans>Sign in</Trans>
				</Link>
			</p>
		</>
	);
}
