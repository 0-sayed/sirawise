import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import z from "zod";
import { Button } from "@reactive-resume/ui/components/button";
import { FormControl, FormItem, FormLabel, FormMessage } from "@reactive-resume/ui/components/form";
import { Icon } from "@reactive-resume/ui/components/icon";
import { toast } from "@reactive-resume/ui/components/toast";
import { AuthHeading } from "../components/auth-heading";
import { authExistingPasswordError } from "../errors";
import { PasswordInput } from "@/components/input/password-input";
import { getReadableErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";
import { useAppForm } from "@/libs/tanstack-form";

const formSchema = z.object({
	password: z.string().min(6, { error: authExistingPasswordError }).max(64, { error: authExistingPasswordError }),
});

type ResumePasswordPageProps = {
	username: string;
	slug: string;
	redirectPath: string;
};

export function ResumePasswordPage({ username, slug, redirectPath }: ResumePasswordPageProps) {
	const navigate = useNavigate();
	const passwordInput = useRef<HTMLInputElement>(null);

	const { mutate: verifyPassword, isPending } = useMutation(orpc.resume.verifyPassword.mutationOptions());

	const form = useAppForm({
		defaultValues: { password: "" },
		validators: { onSubmit: formSchema },
		onSubmitInvalid: () => passwordInput.current?.focus(),
		onSubmit: ({ value, formApi }) => {
			const toastId = toast.add({ type: "loading", description: t`Verifying password...` });

			verifyPassword(
				{ username, slug, password: value.password },
				{
					onSuccess: () => {
						toast.close(toastId);
						void navigate({ to: redirectPath, replace: true });
					},
					onError: (error) => {
						if (error instanceof ORPCError && error.code === "INVALID_PASSWORD") {
							toast.close(toastId);
							formApi.setFieldMeta("password", (meta) => ({
								...meta,
								isTouched: true,
								errors: [{ message: t`The password you entered is incorrect` }],
								errorMap: {
									...meta.errorMap,
									onSubmit: { message: t`The password you entered is incorrect` },
								},
							}));
						} else {
							toast.add({
								type: "error",
								description: getReadableErrorMessage(
									error,
									t({
										comment: "Fallback toast when resume password verification fails unexpectedly",
										message: "Failed to verify the password. Please try again.",
									}),
								),
								id: toastId,
							});
						}
					},
				},
			);
		},
	});

	return (
		<>
			<div className="grid gap-2 text-center">
				<AuthHeading>
					<Trans>This resume is password protected</Trans>
				</AuthHeading>

				<div className="type-body text-ink-3">
					<Trans>Enter the password the resume owner shared with you.</Trans>
				</div>
			</div>

			<form
				noValidate
				className="grid gap-4"
				onSubmit={(event) => {
					event.preventDefault();
					event.stopPropagation();
					void form.handleSubmit();
				}}
			>
				<form.Field name="password">
					{(field) => (
						<FormItem hasError={field.state.meta.isTouched && field.state.meta.errors.length > 0}>
							<FormLabel>
								<Trans comment="Label for password input on protected resume access form">Password</Trans>
							</FormLabel>
							<FormControl
								render={
									<PasswordInput
										minLength={6}
										maxLength={64}
										autoComplete="new-password"
										ref={passwordInput}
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

				<Button type="submit" className="w-full" disabled={isPending}>
					<Icon name="lock-open" size={16} />
					<Trans comment="Primary action button label to unlock a password-protected resume">Unlock</Trans>
				</Button>
			</form>
		</>
	);
}
