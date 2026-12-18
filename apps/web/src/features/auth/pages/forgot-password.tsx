import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ActionGroup } from "@reactive-resume/ui/components/action-group";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { FieldError } from "@reactive-resume/ui/components/field-error";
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
			document.getElementById("reset-email")?.focus();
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
			<AuthErrorSummary message={invalidEmail && !submitted ? null : error} />
			{!submitted && (
				<form noValidate className="grid gap-3" onSubmit={submit}>
					<label className="grid gap-1.5 type-label">
						{copy("auth.email.label")}
						<Input
							className="font-normal"
							id="reset-email"
							aria-invalid={invalidEmail || undefined}
							aria-describedby={invalidEmail ? "reset-email-error" : undefined}
							type="email"
							name="email"
							dir="ltr"
							autoComplete="email"
							required
							value={email}
							onChange={(e) => setEmail(e.target.value)}
						/>
						<FieldError id="reset-email-error">{invalidEmail ? error : null}</FieldError>
					</label>
					<ActionGroup tone="inherit">
						<Button type="submit" loading={pending} size="lg" className="w-full">
							{copy("auth.reset.sendLink")}
						</Button>
						<Link
							to="/auth/login"
							className={buttonVariants({ variant: "secondary", size: "lg", className: "w-full" })}
						>
							{copy("auth.navigation.backToSignIn")}
						</Link>
					</ActionGroup>
				</form>
			)}
			{submitted ? (
				<ActionGroup responsive="fit" tone="inherit">
					<Button size="lg" loading={pending} onClick={() => void requestReset()}>
						{copy("auth.verifyEmail.resend")}
					</Button>
					<Link to="/auth/login" className={buttonVariants({ variant: "secondary", size: "lg" })}>
						{copy("auth.navigation.backToSignIn")}
					</Link>
				</ActionGroup>
			) : null}
		</>
	);
}
