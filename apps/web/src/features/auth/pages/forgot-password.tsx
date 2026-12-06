import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { BackNavigation } from "@reactive-resume/ui/components/back-navigation";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { AuthErrorSummary } from "../components/auth-error-summary";
import { AuthHeading } from "../components/auth-heading";
import { useAuthCopy } from "../copy.generated";
import { validAuthEmail, authErrorMessage } from "../errors";
import { authClient } from "@/libs/auth/client";

export function ForgotPasswordPage() {
	const copy = useAuthCopy();
	const [email, setEmail] = useState("");
	const [submitted, setSubmitted] = useState(false);
	const [pending, setPending] = useState(false);
	const [invalidEmail, setInvalidEmail] = useState(false);
	const [error, setError] = useState<string | null>(null);
	async function requestReset() {
		setError(null);
		setInvalidEmail(false);
		if (!validAuthEmail(email)) {
			setInvalidEmail(true);
			setError(authErrorMessage("INVALID_EMAIL"));
			return;
		}
		setPending(true);
		try {
			const result = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: "/auth/reset-password" });
			if (result.error) {
				setInvalidEmail(result.error.code === "INVALID_EMAIL");
				setError(authErrorMessage(result.error.code));
				return;
			}
			setSubmitted(true);
		} catch {
			setError(authErrorMessage(undefined));
		} finally {
			setPending(false);
		}
	}
	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		await requestReset();
	}
	return (
		<>
			<AuthHeading
				description={
					submitted ? (
						<span className="flex items-start gap-2">
							<Icon name="envelope-simple" className="shrink-0 text-accent-text" />
							<span className="min-w-0">{copy("auth.reset.sentHint", { email: `\u2066${email}\u2069` })}</span>
						</span>
					) : (
						copy("auth.reset.requestHint")
					)
				}
			>
				{copy(submitted ? "auth.reset.sentTitle" : "auth.reset.title")}
			</AuthHeading>
			<AuthErrorSummary message={error} field={!submitted && invalidEmail ? "reset-email" : undefined} />
			{!submitted && (
				<form className="grid gap-3" onSubmit={submit}>
					<label className="grid gap-1.5 type-label">
						{copy("auth.email.label")}
						<Input
							className="font-normal"
							id="reset-email"
							aria-invalid={invalidEmail || undefined}
							aria-errormessage={invalidEmail ? "reset-email-error" : undefined}
							type="email"
							name="email"
							dir="ltr"
							autoComplete="email"
							required
							value={email}
							onChange={(e) => setEmail(e.target.value)}
						/>
					</label>
					<Button type="submit" loading={pending} size="lg" className="sm:justify-self-start">
						{copy("auth.reset.sendLink")}
					</Button>
				</form>
			)}
			{submitted ? (
				<div className="flex flex-wrap gap-2">
					<Button variant="secondary" size="lg" loading={pending} onClick={() => void requestReset()}>
						{copy("auth.verifyEmail.resend")}
					</Button>
					<Link to="/auth/login" className={buttonVariants({ size: "lg" })}>
						{copy("auth.navigation.backToSignIn")}
					</Link>
				</div>
			) : (
				<BackNavigation className="justify-self-start" render={<Link to="/auth/login" />}>
					{copy("auth.navigation.backToSignIn")}
				</BackNavigation>
			)}
		</>
	);
}
