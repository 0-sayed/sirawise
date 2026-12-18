import type { DialogProps } from "../store";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import z from "zod";
import { Button } from "@reactive-resume/ui/components/button";
import {
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@reactive-resume/ui/components/dialog";
import { FormControl, FormDescription, FormItem, FormLabel, FormMessage } from "@reactive-resume/ui/components/form";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { Input } from "@reactive-resume/ui/components/input";
import { toast } from "@reactive-resume/ui/components/toast";
import { buildDocumentName } from "@reactive-resume/utils/file";
import { generateRandomName } from "@reactive-resume/utils/string";
import { useDialogStore } from "../store";
import { ChipInput } from "@/components/input/chip-input";
import { BaseCvLimitNotice } from "@/features/documents/base-cv-limit";
import { isBaseCvLimit } from "@/features/documents/creation-error";
import { usePatchResume } from "@/features/resume/builder/draft";
import { useFormBlocker } from "@/hooks/use-form-blocker";
import { getResumeErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";
import { useAppForm, withForm } from "@/libs/tanstack-form";

const maxNameLength = 64;
const formSchema = z.object({
	id: z.string(),
	name: z.string().min(1).max(maxNameLength),
	tags: z.array(z.string()),
});

type FormValues = z.infer<typeof formSchema>;

const defaultValues: FormValues = {
	id: "",
	name: "",
	tags: [],
};

export function UpdateResumeDialog({ data }: DialogProps<"resume.update">) {
	const closeDialog = useDialogStore((state) => state.closeDialog);
	const patchResume = usePatchResume();
	const params = useParams({ strict: false }) as { resumeId?: string };

	const { mutate: updateResume, isPending } = useMutation(orpc.resume.update.mutationOptions());

	const form = useAppForm({
		defaultValues: {
			id: data.id,
			name: data.name,
			tags: data.tags,
		},
		validators: { onSubmit: formSchema },
		onSubmit: ({ value }) => {
			const toastId = toast.add({ type: "loading", description: t`Updating your resume...` });

			updateResume(value, {
				onSuccess: (updated) => {
					if (params.resumeId === updated.id) {
						patchResume((draft) => {
							draft.name = updated.name;
							draft.slug = updated.slug;
							draft.tags = updated.tags;
							draft.isLocked = updated.isLocked;
							draft.isPublic = updated.isPublic;
							draft.hasPassword = updated.hasPassword;
						});
					}

					toast.add({ type: "success", description: t`Your resume has been updated.`, id: toastId });
					closeDialog();
				},
				onError: (error) => {
					toast.add({ type: "error", description: getResumeErrorMessage(error), id: toastId });
				},
			});
		},
	});

	const { requestClose } = useFormBlocker(form);

	return (
		<DialogContent>
			<DialogHeader>
				<DialogTitle className="flex items-center gap-x-2">
					<Icon name="pencil-simple" size={16} />
					<Trans>Rename CV</Trans>
				</DialogTitle>
				<DialogDescription>
					<Trans>Changed your mind? Rename your resume to something more descriptive.</Trans>
				</DialogDescription>
			</DialogHeader>

			<form
				className="space-y-4"
				onSubmit={(event) => {
					event.preventDefault();
					event.stopPropagation();
					void form.handleSubmit();
				}}
			>
				<ResumeForm form={form} />

				<DialogFooter>
					<Button variant="secondary" disabled={isPending} onClick={() => void requestClose()}>
						<Trans>Cancel</Trans>
					</Button>
					<Button type="submit" disabled={isPending}>
						<Trans>Save Changes</Trans>
					</Button>
				</DialogFooter>
			</form>
		</DialogContent>
	);
}

export function DuplicateResumeDialog({ data }: DialogProps<"resume.duplicate">) {
	const navigate = useNavigate();
	const closeDialog = useDialogStore((state) => state.closeDialog);
	const [baseCvLimit, setBaseCvLimit] = useState<unknown>(null);

	const { mutate: duplicateResume, isPending } = useMutation(orpc.resume.duplicate.mutationOptions());
	const copySuffix = ` ${t`(Copy)`}`;
	const baseName = buildDocumentName(data.name)
		.slice(0, maxNameLength - copySuffix.length)
		.replace(/\p{Surrogate}$/u, "")
		.trimEnd();

	const form = useAppForm({
		defaultValues: {
			id: data.id,
			name: `${baseName}${copySuffix}`,
			tags: data.tags,
		},
		validators: { onSubmit: formSchema },
		onSubmit: ({ value }) => {
			const toastId = toast.add({ type: "loading", description: t`Duplicating your resume...` });

			duplicateResume(value, {
				onSuccess: (id) => {
					toast.add({ type: "success", description: t`Your resume has been duplicated.`, id: toastId });
					closeDialog();

					void navigate({ to: "/builder/$resumeId", params: { resumeId: id } });
				},
				onError: (error) => {
					if (isBaseCvLimit(error)) setBaseCvLimit(error);
					toast.add({ type: "error", description: getResumeErrorMessage(error), id: toastId });
				},
			});
		},
	});

	const { requestClose } = useFormBlocker(form);

	return (
		<DialogContent>
			<DialogHeader>
				<DialogTitle className="flex items-center gap-x-2">
					<Icon name="pencil-simple" size={16} />
					<Trans>Duplicate CV</Trans>
				</DialogTitle>
				<DialogDescription>
					<Trans>Duplicate your resume to create a new one, just like the original.</Trans>
				</DialogDescription>
			</DialogHeader>

			<form
				className="space-y-4"
				onSubmit={(event) => {
					event.preventDefault();
					event.stopPropagation();
					void form.handleSubmit();
				}}
			>
				<ResumeForm form={form} />
				{!!baseCvLimit && (
					<BaseCvLimitNotice
						error={baseCvLimit}
						busy={isPending}
						onOpen={(resumeId) => {
							closeDialog();
							void navigate({ to: "/builder/$resumeId", params: { resumeId } });
						}}
					/>
				)}

				<DialogFooter>
					<Button variant="secondary" disabled={isPending} onClick={() => void requestClose()}>
						<Trans>Cancel</Trans>
					</Button>
					<Button type="submit" disabled={isPending || !!baseCvLimit}>
						<Trans>Duplicate</Trans>
					</Button>
				</DialogFooter>
			</form>
		</DialogContent>
	);
}

const ResumeForm = withForm({
	defaultValues,
	render: function ResumeFormRenderer({ form }) {
		const onGenerateName = () => {
			form.setFieldValue("name", generateRandomName());
		};

		return (
			<>
				<form.Field name="name">
					{(field) => (
						<FormItem hasError={field.state.meta.isTouched && field.state.meta.errors.length > 0}>
							<FormLabel>
								<Trans>Name</Trans>
							</FormLabel>
							<div className="flex items-center gap-x-2">
								<FormControl
									render={
										<Input
											dir="auto"
											minLength={1}
											maxLength={64}
											name={field.name}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(event) => field.handleChange(event.target.value)}
										/>
									}
								/>

								<IconButton
									size="toolbar-icon"
									icon="magic-wand"
									label={t`Generate a random name`}
									onClick={onGenerateName}
								/>
							</div>
							<FormMessage errors={field.state.meta.errors} />
							<FormDescription>
								<Trans>Name the resume after the position you are applying for.</Trans>
							</FormDescription>
						</FormItem>
					)}
				</form.Field>

				<form.Field name="tags">
					{(field) => (
						<FormItem hasError={field.state.meta.isTouched && field.state.meta.errors.length > 0}>
							<FormLabel>
								<Trans>Tags</Trans>
							</FormLabel>
							<FormControl
								render={
									<ChipInput
										value={field.state.value}
										onChange={(value) => {
											field.handleChange(value);
										}}
									/>
								}
							/>
							<FormMessage errors={field.state.meta.errors} />
							<FormDescription>
								<Trans>Tags can be used to categorize your resume by keywords.</Trans>
							</FormDescription>
						</FormItem>
					)}
				</form.Field>
			</>
		);
	},
});
