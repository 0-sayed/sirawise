import { t } from "@lingui/core/macro";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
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
	const [invalid, setInvalid] = useState(false);
	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		if (password !== confirmation) {
			setError(t`Passwords do not match.`);
			return;
		}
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
			<AuthErrorSummary message={error} field={invalid ? undefined : "confirm-password"} />
			{invalid ? (
				<Link to="/auth/forgot-password" className={buttonVariants({ size: "lg", className: "sm:justify-self-start" })}>
					{copy("auth.reset.sendLink")}
				</Link>
			) : (
				<form className="grid gap-3" onSubmit={submit}>
					<label className="grid gap-1.5 type-label">
						{copy("auth.password.newLabel")}
						<PasswordInput
							name="password"
							autoComplete="new-password"
							required
							minLength={8}
							maxLength={64}
							value={password}
							onChange={(e) => setPassword(e.target.value)}
						/>
						<span className="type-metadata font-normal text-ink-3">{copy("auth.password.requirementsHint")}</span>
					</label>
					<label className="grid gap-1.5 type-label">
						{copy("auth.password.confirmLabel")}
						<PasswordInput
							id="confirm-password"
							name="confirmation"
							autoComplete="new-password"
							required
							minLength={8}
							maxLength={64}
							value={confirmation}
							onChange={(e) => setConfirmation(e.target.value)}
						/>
					</label>
					<Button type="submit" loading={pending} size="lg" className="sm:justify-self-start">
						{copy("auth.password.save")}
					</Button>
				</form>
			)}
		</>
	);
}
