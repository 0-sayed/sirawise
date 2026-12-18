import type { StartUsageView } from "@reactive-resume/schema/ai-usage";
import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { Alert, AlertActions, AlertDescription, AlertTitle } from "@reactive-resume/ui/components/alert";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { getAllowanceFailure, getAllowanceModel } from "@/features/usage/allowance-limit";
import { client } from "@/libs/orpc/client";

export { baseCvLimitMessage } from "./creation-error";

type BaseCvLimitNoticeProps = {
	error?: unknown;
	usage?: StartUsageView | undefined;
	description?: ReactNode;
	busy?: boolean;
	fallbackToDocuments?: boolean;
	onOpen: (id: string) => void;
	onJobCopy?: (id: string) => void;
	onReplace?: (id: string) => void;
	replaceDisabled?: boolean;
	children?: ReactNode;
};

export function BaseCvLimitNotice({
	error,
	usage,
	description,
	busy,
	fallbackToDocuments,
	onOpen,
	onJobCopy,
	onReplace,
	replaceDisabled,
	children,
}: BaseCvLimitNoticeProps) {
	const model = getAllowanceModel("BASE_CV_LIMIT", usage, getAllowanceFailure(error)?.allowance);
	const [resumes, setResumes] = useState<Array<{ id: string; name: string }>>([]);
	const [selected, setSelected] = useState("");
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	useEffect(() => {
		const controller = new AbortController();
		void client.resume
			.list({}, { signal: controller.signal })
			.then((items) => {
				if (controller.signal.aborted) return;
				const bases = items.filter((item) => item.variantKind === "base");
				setResumes(bases);
				setSelected(bases[0]?.id ?? "");
				if (bases.length === 0) setFailed(true);
			})
			.catch(() => {
				if (!controller.signal.aborted) setFailed(true);
			});
		return () => controller.abort();
	}, [attempt]);
	return (
		<Alert variant="default" role="alert">
			<Icon name="file-text" />
			<AlertTitle>{model.title}</AlertTitle>
			<AlertDescription>
				<p>{model.description}</p>
				<p>{model.nextStep}</p>
				{description && <p>{description}</p>}
			</AlertDescription>
			{resumes.length > 1 && (
				<NativeSelect
					aria-label={t({ context: "documents.baseCvLimit.existing", message: "Existing CV" })}
					value={selected}
					onChange={(event) => setSelected(event.target.value)}
					disabled={busy}
				>
					{resumes.map((resume) => (
						<option key={resume.id} value={resume.id} dir="auto">
							{resume.name}
						</option>
					))}
				</NativeSelect>
			)}
			{failed && (
				<p>
					<Trans context="documents.baseCvLimit.loadExisting">Could not load your existing CV. Try again.</Trans>
				</p>
			)}
			<AlertActions>
				{onReplace && (
					<Button
						variant="secondary"
						disabled={busy || replaceDisabled || !selected}
						onClick={() => onReplace(selected)}
					>
						<Trans context="review.import.replaceExisting">Replace existing main CV</Trans>
					</Button>
				)}
				{children}
				<Button disabled={busy || !selected} onClick={() => onOpen(selected)}>
					<Trans context="documents.baseCvLimit.openExisting">Open existing CV</Trans>
				</Button>
				{onJobCopy && (
					<Button variant="secondary" disabled={busy || !selected} onClick={() => onJobCopy(selected)}>
						<Trans context="documents.baseCvLimit.jobCopy">Make a copy for a job</Trans>
					</Button>
				)}
				{fallbackToDocuments && !selected && (
					<a href="/dashboard" className={buttonVariants({ variant: "secondary" })}>
						<Trans context="editor.navigation.documentsTitle">My documents</Trans>
					</a>
				)}
				{failed && (
					<Button
						variant="secondary"
						disabled={busy}
						onClick={() => {
							setFailed(false);
							setAttempt((value) => value + 1);
						}}
					>
						<Trans>Try again</Trans>
					</Button>
				)}
				<a href="/help" className={buttonVariants({ variant: "metadata-link", size: "link-touch" })}>
					<Trans context="help.page.title">Help and contact</Trans>
				</a>
			</AlertActions>
		</Alert>
	);
}
