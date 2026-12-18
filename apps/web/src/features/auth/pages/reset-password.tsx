import { t } from "@lingui/core/macro";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { FieldError } from "@reactive-resume/ui/components/field-error";
import { AuthErrorSummary } from "../components/auth-error-summary";
import { AuthHeading } from "../components/auth-heading";
import { useAuthCopy } from "../copy.generated";
import { authErrorMessage } from "../errors";
import { PasswordInput } from "@/components/input/password-input";
import { authClient } from "@/libs/auth/client";

export function ResetPasswordPage({ token }: { token: string }) {
	const copy = useAuthCopy();
	const navigate = useNavigate();
	const router = useRouter();
	const queryClient = useQueryClient();
	const [password, setPassword] = useState("");
	const [confirmation, setConfirmation] = useState("");
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
	const [invalid, setInvalid] = useState(false);
	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		const invalidPassword = password.length < 8 || password.length > 64;
		const invalidConfirmation = confirmation.length < 8 || confirmation.length > 64;
		if (invalidPassword || invalidConfirmation || password !== confirmation) {
			const field = invalidPassword ? "new-password" : "confirm-password";
			const message =
				invalidPassword || invalidConfirmation ? authErrorMessage("PASSWORD_TOO_SHORT") : t`Passwords do not match.`;
			setFieldError({ field, message });
			document.getElementById(field)?.focus();
			return;
		}
		setFieldError(null);
		setPending(true);
		try {
			const result = await authClient.resetPassword({ token, newPassword: password });
			if (result.error) {
				setError(authErrorMessage(result.error.code));
				if (result.error.code === "INVALID_TOKEN" || result.error.code === "TOKEN_EXPIRED") setInvalid(true);
				return;
			}
			queryClient.clear();
			await router.invalidate();
			await navigate({ to: "/auth/login", search: { reason: "passwordChanged" }, replace: true });
		} catch {
			setError(authErrorMessage(undefined));
		} finally {
			setPending(false);
		}
	}
	return (
		<>
			<AuthHeading description={copy("auth.password.newHint")}>{copy("auth.password.newLabel")}</AuthHeading>
			<AuthErrorSummary message={error} />
			{invalid ? (
				<Link to="/auth/forgot-password" className={buttonVariants({ size: "lg", className: "sm:justify-self-start" })}>
					{copy("auth.reset.sendLink")}
				</Link>
			) : (
				<form noValidate className="grid gap-3" onSubmit={submit}>
					<label className="grid gap-1.5 type-label">
						{copy("auth.password.newLabel")}
						<PasswordInput
							id="new-password"
							aria-invalid={fieldError?.field === "new-password" || undefined}
							aria-describedby={fieldError?.field === "new-password" ? "new-password-error" : undefined}
							name="password"
							autoComplete="new-password"
							required
							minLength={8}
							maxLength={64}
							value={password}
							onChange={(e) => setPassword(e.target.value)}
						/>
						<FieldError id="new-password-error">
							{fieldError?.field === "new-password" ? fieldError.message : null}
						</FieldError>
						<span className="type-metadata font-normal text-ink-3">{copy("auth.password.requirementsHint")}</span>
					</label>
					<label className="grid gap-1.5 type-label">
						{copy("auth.password.confirmLabel")}
						<PasswordInput
							id="confirm-password"
							aria-invalid={fieldError?.field === "confirm-password" || undefined}
							aria-describedby={fieldError?.field === "confirm-password" ? "confirm-password-error" : undefined}
							name="confirmation"
							autoComplete="new-password"
							required
							minLength={8}
							maxLength={64}
							value={confirmation}
							onChange={(e) => setConfirmation(e.target.value)}
						/>
						<FieldError id="confirm-password-error">
							{fieldError?.field === "confirm-password" ? fieldError.message : null}
						</FieldError>
					</label>
					<Button type="submit" loading={pending} size="lg">
						{copy("auth.password.save")}
					</Button>
				</form>
			)}
		</>
	);
}
