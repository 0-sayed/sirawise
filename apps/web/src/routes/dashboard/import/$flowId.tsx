import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AlertTitle, AlertDescription, AlertActions } from "@reactive-resume/ui/components/alert";
import { BackNavigation } from "@reactive-resume/ui/components/back-navigation";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { prepareFirstCvCelebration } from "@/features/documents/first-cv-celebration";
import { useNewDocumentsStore } from "@/features/documents/new-documents";
import { ImportReview } from "@/features/resume/import/review";
import {
	readReviewDraft,
	removeReviewDraft,
	updateReviewDraft,
	type ReviewDraft,
	type ReviewState,
} from "@/features/resume/import/review-draft";
import { client, orpc } from "@/libs/orpc/client";
import { formatPageTitle } from "@/libs/route-titles";

export const Route = createFileRoute("/dashboard/import/$flowId")({
	loader: ({ params, context }) => readReviewDraft({ ownerId: context.session.user.id, flowId: params.flowId }),
	gcTime: 0,
	preload: false,
	component: ReviewPage,
	head: () => ({
		meta: [{ title: formatPageTitle(t({ context: "review.import.title", message: "Review imported information" })) }],
	}),
});

function ReviewPage() {
	const draft = Route.useLoaderData();
	const { session } = Route.useRouteContext();
	const { flowId } = Route.useParams();
	// Guard cached loader data as well as the IndexedDB lookup when the authenticated owner changes.
	const scopedDraft = draft?.ownerId === session.user.id && draft.flowId === flowId ? draft : null;
	return (
		<ReviewSession key={`${session.user.id}:${flowId}:${scopedDraft?.expiresAt ?? "missing"}`} draft={scopedDraft} />
	);
}

type CloseReview = { kind: "leave" | "discard" } | { kind: "saved"; resumeId: string };

function ReviewSession({ draft }: { draft: ReviewDraft | null }) {
	const { i18n } = useLingui();
	const uiLocale = i18n.locale === "ar-SA" ? "ar-SA" : "en-US";
	const { session, queryClient } = Route.useRouteContext();
	const { flowId } = Route.useParams();
	const navigate = Route.useNavigate();
	const queue = useRef<Promise<void>>(Promise.resolve());
	const current = useRef(draft);
	const closed = useRef(false);
	const mounted = useRef(true);
	const linked = useRef(false);
	const [failedClose, setFailedClose] = useState<CloseReview | null>(null);
	const [closing, setClosing] = useState(false);
	const [celebrateCreated] = useState(() => prepareFirstCvCelebration(queryClient));
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);
	const checkpoint = useCallback((state: ReviewState) => {
		if (!current.current || closed.current) return Promise.reject(new Error("Import review closed"));
		const next = { ...current.current, state };
		current.current = next;
		const pending = queue.current.catch(() => {}).then(() => updateReviewDraft(next));
		queue.current = pending;
		return pending;
	}, []);
	const close = async (action: CloseReview) => {
		if (closed.current) return;
		closed.current = true;
		setClosing(true);
		setFailedClose(null);
		try {
			await queue.current.catch(async () => {
				if (action.kind === "leave" && current.current) {
					queue.current = updateReviewDraft(current.current);
					await queue.current;
				}
			});
			const destination = action.kind === "saved" ? action.resumeId : undefined;
			const applicationId = current.current?.applicationId;
			if (destination && applicationId && !linked.current) {
				await client.documents.linkApplication({ type: "resume", id: destination, applicationId });
				linked.current = true;
				void queryClient.invalidateQueries({ queryKey: orpc.applications.key() });
			}
			if (action.kind !== "leave") await removeReviewDraft({ ownerId: session.user.id, flowId });
			if (!mounted.current) return;
			if (destination) {
				void queryClient.invalidateQueries({ queryKey: orpc.documents.key() });
				useNewDocumentsStore.getState().markNew(destination);
				void navigate({
					to: "/builder/$resumeId",
					params: { resumeId: destination },
					search: { mode: "write", locale: uiLocale },
					replace: true,
				});
			} else void navigate({ to: "/dashboard", replace: true });
		} catch {
			closed.current = false;
			if (mounted.current) {
				setClosing(false);
				setFailedClose(action);
			}
		}
	};
	return (
		<>
			{failedClose && (
				<Alert variant="error">
					<Icon name="warning-circle" />
					<AlertTitle>
						<Trans>Something went wrong</Trans>
					</AlertTitle>
					<AlertDescription>
						<Trans>Could not close this review. Try again.</Trans>
					</AlertDescription>
					<AlertActions>
						<Button variant="secondary" onClick={() => void close(failedClose)}>
							<Trans>Retry</Trans>
						</Button>
					</AlertActions>
				</Alert>
			)}
			{draft ? (
				<ImportReview
					key={`${session.user.id}:${flowId}`}
					initial={draft.initial}
					state={draft.state}
					flowId={flowId}
					file={draft.file}
					sourceName={draft.file.name}
					pages={draft.pages}
					docxSourceText={draft.docxSourceText}
					flaggedPages={draft.flaggedPages}
					partial={draft.partial}
					issues={draft.issues}
					onCheckpoint={checkpoint}
					onOpenExisting={(resumeId) => {
						void navigate({
							to: "/builder/$resumeId",
							params: { resumeId },
							search: { mode: "write", locale: uiLocale },
						});
					}}
					closing={closing || failedClose?.kind === "saved"}
					onBack={() => void close({ kind: "leave" })}
					onDiscard={() => void close({ kind: "discard" })}
					onSaved={(id) => {
						celebrateCreated();
						void close({ kind: "saved", resumeId: id });
					}}
				/>
			) : (
				<Alert variant="warn">
					<Icon name="warning-circle" />
					<AlertTitle>
						<Trans context="review.import.title">Review imported information</Trans>
					</AlertTitle>
					<AlertDescription>
						<Trans>This import review has expired or is unavailable on this device. Choose your file again.</Trans>
					</AlertDescription>
					<AlertActions>
						<BackNavigation render={<Link to="/dashboard" replace search={{ locale: uiLocale }} />}>
							<Trans>Back to documents</Trans>
						</BackNavigation>
						<Link
							to="/dashboard"
							search={{ cvIntent: "improve", locale: uiLocale }}
							replace
							className={buttonVariants()}
						>
							<Trans>Choose another file</Trans>
						</Link>
					</AlertActions>
				</Alert>
			)}
		</>
	);
}
