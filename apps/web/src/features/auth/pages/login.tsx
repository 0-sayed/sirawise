import type { UiLocale } from "@reactive-resume/utils/locale";
import type { QueryClient } from "@tanstack/react-query";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useSelector } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import z from "zod";
import { Alert, AlertDescription } from "@reactive-resume/ui/components/alert";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { FormControl, FormItem, FormLabel, FormMessage } from "@reactive-resume/ui/components/form";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { toast } from "@reactive-resume/ui/components/toast";
import { AuthErrorSummary } from "../components/auth-error-summary";
import { AuthHeading } from "../components/auth-heading";
import { SocialAuth } from "../components/social-auth";
import { useAuthCopy } from "../copy.generated";
import { authExistingPasswordError, authErrorField, validAuthEmail, authErrorMessage } from "../errors";
import {
	getAuthRedirectOptions,
	getOAuthCreationOptions,
	getOAuthPasskeyOptions,
	getOAuthSignInOptions,
	isOAuthRedirect,
	safeCallbackURL,
} from "../redirect";
import { PasswordInput } from "@/components/input/password-input";
import { useUiLocale } from "@/features/locale/provider";
import { authClient } from "@/libs/auth/client";
import { orpc } from "@/libs/orpc/client";
import { sessionQueryKey } from "@/libs/root-context";
import { useAppForm } from "@/libs/tanstack-form";

const formSchema = z.object({
	identifier: z
		.string()
		.trim()
		.toLowerCase()
		.refine((value) => !value.includes("@") || validAuthEmail(value), {
			error: () => authErrorMessage("INVALID_EMAIL"),
		}),
	password: z.string().min(6, { error: authExistingPasswordError }).max(64, { error: authExistingPasswordError }),
});

type Props = {
	disableEmailAuth: boolean;
	disableSignups: boolean;
	allowGuestLogin: boolean;
};

type SubmitLoginOptions = {
	onError: (code: string | undefined) => void;
	value: z.infer<typeof formSchema>;
	callbackURL: string | undefined;
	locale: UiLocale;
	navigate: ReturnType<typeof useNavigate>;
	queryClient: QueryClient;
};

async function submitLogin({ value, callbackURL, locale, navigate, queryClient, onError }: SubmitLoginOptions) {
	const toastId = toast.add({ type: "loading", description: t`Signing in...` });

	try {
		const isEmail = value.identifier.includes("@");
		const creation = getOAuthCreationOptions(callbackURL);

		const result = isEmail
			? await authClient.signIn.email({
					email: value.identifier,
					password: value.password,
					...(creation ? {} : getOAuthSignInOptions(callbackURL)),
				})
			: await authClient.signIn.username({
					username: value.identifier,
					password: value.password,
					...(creation ? {} : getOAuthSignInOptions(callbackURL)),
				});

		if (result.error) {
			toast.close(toastId);
			if (result.error.code === "EMAIL_NOT_VERIFIED" && isEmail) {
				await navigate({
					to: "/auth/verify-email",
					search: { email: value.identifier, callbackURL, locale },
					replace: true,
				});
				return;
			}
			onError(result.error.code);
			return;
		}

		const requiresTwoFactor =
			result.data &&
			typeof result.data === "object" &&
			"twoFactorRedirect" in result.data &&
			result.data.twoFactorRedirect;

		if (requiresTwoFactor) {
			toast.close(toastId);
			// The auth client's two-factor hook already started the document redirect.
			return;
		}

		toast.close(toastId);
		if (isOAuthRedirect(result.data)) return;
		if (result.data?.user && result.data.user.uiLocale !== locale) {
			await authClient.updateUser({ uiLocale: locale }).catch(() => undefined);
		}
		if (creation) {
			const continuation = await authClient.oauth2.continue(creation);
			if (continuation.error) {
				onError(continuation.error.code);
				return;
			}
			if (isOAuthRedirect(continuation.data)) return;
		}
		queryClient.clear();
		await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
		// The destination loads the session. Reloading sign-in first would also redirect to the callback.
		void navigate(getAuthRedirectOptions(callbackURL));
	} catch {
		toast.close(toastId);
		onError(undefined);
	}
}

export function LoginPage({ disableEmailAuth, disableSignups, allowGuestLogin }: Props) {
	const router = useRouter();
	const search = useSearch({ from: "/auth" });
	const verification = useLocation({ select: (location) => location.state });
	const verified = "verifiedEmailNotice" in verification && verification.verifiedEmailNotice === true;
	const verifiedEmail =
		verified && "verifiedEmail" in verification && typeof verification.verifiedEmail === "string"
			? verification.verifiedEmail
			: "";
	const { locale } = useUiLocale();
	const { reauthenticate, reason } = search;
	const callbackURL = safeCallbackURL(search.callbackURL, locale);
	const copy = useAuthCopy();
	const [failure, setFailure] = useState<{ code: string | undefined } | null>(null);
	const code = failure?.code;
	const error = failure ? authErrorMessage(code) : null;
	const field = authErrorField(code);
	const errorField = field === "email" || field === "username" ? "identifier" : field;
	const recoveryField =
		errorField ?? (code === "INVALID_EMAIL_OR_PASSWORD" || code === "INVALID_USERNAME_OR_PASSWORD" ? "password" : null);
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	const hasStartedConditionalPasskeyRef = useRef(false);

	const { data: providers = {} } = useQuery(orpc.auth.providers.list.queryOptions());

	const form = useAppForm({
		defaultValues: { identifier: verifiedEmail, password: "" },
		validators: { onSubmit: formSchema },
		onSubmitInvalid: ({ value }) => {
			setFailure(null);
			const field = formSchema.shape.identifier.safeParse(value.identifier).success
				? "login-password"
				: "login-identifier";
			document.getElementById(field)?.focus();
		},
		onSubmit: async ({ value }) => {
			setFailure(null);
			await submitLogin({
				value,
				callbackURL,
				locale,
				navigate,
				queryClient,
				onError: (code) => setFailure({ code }),
			});
		},
	});

	const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);

	const guestSignIn = useMutation({
		mutationFn: async () => {
			const { error } = await authClient.signIn.anonymous();
			if (error) throw new Error(error.message);
			await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
			await router.invalidate();
			void navigate(getAuthRedirectOptions(callbackURL));
		},
		onError: (error) =>
			toast.add({ type: "error", description: error.message || t`Couldn't continue as a guest. Please try again.` }),
	});

	useEffect(() => {
		if (!("passkey" in providers)) return;
		if (!("PublicKeyCredential" in window)) return;
		if (!PublicKeyCredential.isConditionalMediationAvailable) return;
		if (hasStartedConditionalPasskeyRef.current) return;

		hasStartedConditionalPasskeyRef.current = true;

		void PublicKeyCredential.isConditionalMediationAvailable().then(async (isAvailable) => {
			if (!isAvailable) return;

			const { data, error } = await authClient.signIn.passkey({
				autoFill: true,
				...getOAuthPasskeyOptions(callbackURL),
			});
			if (error || isOAuthRedirect(data)) return;

			await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
			void navigate(getAuthRedirectOptions(callbackURL));
		});
	}, [providers, navigate, callbackURL, queryClient]);

	return (
		<>
			<AuthHeading description={copy("editor.documents.subtitle")}>{copy("common.navigation.signIn")}</AuthHeading>
			{verified && (
				<Alert role="status" variant="success">
					<Icon name="check-circle" />
					<h2 className="type-label">{copy("auth.verifyEmail.success")}</h2>
				</Alert>
			)}
			{reason && (
				<Alert role="status" variant={reason === "passwordChanged" ? "success" : "warn"}>
					<Icon
						name={reason === "passwordChanged" ? "check-circle" : reason === "sessionExpired" ? "warning" : "clock"}
					/>
					<h2 className="type-label">
						{copy(
							reason === "passwordChanged"
								? "auth.password.changedTitle"
								: reason === "sessionExpired"
									? "auth.session.expiredTitle"
									: "auth.verifyEmail.error.expiredTitle",
						)}
					</h2>
					<AlertDescription>
						{copy(
							reason === "passwordChanged"
								? "auth.password.changedHint"
								: reason === "sessionExpired"
									? "auth.session.expiredHint"
									: "auth.verifyEmail.expiryHint",
						)}
					</AlertDescription>
				</Alert>
			)}
			<AuthErrorSummary message={error} field={recoveryField ? `login-${recoveryField}` : undefined} />

			{!disableEmailAuth && (
				<form
					noValidate
					className="grid gap-3"
					onSubmit={(event) => {
						event.preventDefault();
						event.stopPropagation();
						void form.handleSubmit();
					}}
				>
					<form.Field name="identifier">
						{(field) => (
							<FormItem className="gap-1.5" hasError={field.state.meta.isTouched && field.state.meta.errors.length > 0}>
								<FormLabel htmlFor="login-identifier" id="login-identifier-label" className="type-label text-ink">
									{copy("auth.email.label")}
								</FormLabel>
								<FormControl
									aria-invalid={
										(!!error && errorField === "identifier") ||
										(field.state.meta.isTouched && field.state.meta.errors.length > 0) ||
										undefined
									}
									render={
										<Input
											id="login-identifier"
											aria-labelledby="login-identifier-label"
											aria-errormessage={error && errorField === "identifier" ? "login-identifier-error" : undefined}
											autoComplete="section-login username webauthn"
											className="lowercase"
											dir="ltr"
											name={field.name}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(event) => field.handleChange(event.target.value)}
										/>
									}
								/>
								<FormMessage errors={field.state.meta.errors} />
							</FormItem>
						)}
					</form.Field>

					<form.Field name="password">
						{(field) => (
							<FormItem
								className="grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5"
								hasError={field.state.meta.isTouched && field.state.meta.errors.length > 0}
							>
								<FormLabel htmlFor="login-password" id="login-password-label" className="type-label text-ink">
									<Trans comment="Label for password input on login form">Password</Trans>
								</FormLabel>
								<div className="col-span-full row-start-2 grid gap-1.5">
									<FormControl
										aria-invalid={
											(!!error && errorField === "password") ||
											(field.state.meta.isTouched && field.state.meta.errors.length > 0) ||
											undefined
										}
										render={
											<PasswordInput
												id="login-password"
												aria-errormessage={error && errorField === "password" ? "login-password-error" : undefined}
												aria-labelledby="login-password-label"
												minLength={6}
												maxLength={64}
												autoComplete="section-login current-password"
												name={field.name}
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={(event) => field.handleChange(event.target.value)}
											/>
										}
									/>
									<FormMessage errors={field.state.meta.errors} />
								</div>
								<div className="col-start-2 row-start-1 grid h-0 content-center justify-self-end">
									<Button
										variant="link"

										nativeButton={false}
										size="link-touch"
										render={
											<Link to="/auth/forgot-password" search={{ locale }}>
												{copy("auth.signIn.forgotPassword")}
											</Link>
										}
									/>
								</div>
							</FormItem>
						)}
					</form.Field>

					<Button type="submit" size="lg" disabled={isSubmitting}>
						{copy("common.navigation.signIn")}
					</Button>
				</form>
			)}

			<SocialAuth />
			{!disableSignups && (
				<div className="flex flex-wrap items-center gap-x-2 border-t border-line type-body text-ink-2">
					{copy("auth.signIn.createAccountHint")}
					<Link
						to="/auth/register"
						search={{ callbackURL, reauthenticate, locale }}
						className={buttonVariants({ variant: "link", size: "link-touch" })}
					>
						{copy("auth.signUp.title")}
					</Link>
				</div>
			)}

			{allowGuestLogin && (
				<Button
					type="button"
					variant="secondary"
					className="w-full"
					loading={guestSignIn.isPending}
					onClick={() => guestSignIn.mutate()}
				>
					<Trans>Continue as guest</Trans>
				</Button>
			)}
		</>
	);
}
