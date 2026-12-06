import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect, useLayoutEffect } from "react";
import z from "zod";
import { proposalTargetSchema } from "@reactive-resume/schema/resume/ai-review";
import { useSkeletonLoading } from "@reactive-resume/ui/components/skeleton";
import { QuerySkeleton, RouteSkeleton } from "@/components/query-skeleton";
import { useBuilderResumeUpdateSubscription, useResumeCleanup, useResumeStore } from "@/features/resume/builder/draft";
import { clearCheckCache } from "@/features/resume/editor/check/check-cache";
import { useReadinessLifecycle } from "@/features/resume/editor/check/use-readiness";
import { EDITOR_MODES, useEditorStore } from "@/features/resume/editor/store";
import { guidedSteps } from "@/features/resume/guided/step-model";
import { orpc } from "@/libs/orpc/client";
import { formatPageTitle } from "@/libs/route-titles";
import { createNoindexFollowMeta } from "@/libs/seo";

const searchSchema = z.object({
	guidedStep: z.enum(guidedSteps).optional().catch(undefined),
	source: proposalTargetSchema.optional().catch(undefined),
	// Write is the default and stays out of the URL.
	mode: z.enum(EDITOR_MODES).optional().catch(undefined),
	// Opens History on this version, read-only; Applications' "Open" on what was sent links here.
	version: z.string().optional().catch(undefined),
	// Opens the assistant on a conversation ("new" for a fresh one), or on a question to send (⌘K Ask).
	assistant: z.string().optional().catch(undefined),
	ask: z.string().max(2_000).optional().catch(undefined),
	// Prepare for next step keeps the application clicked, even when a base resume serves several jobs.
	applicationId: z.string().optional().catch(undefined),
	// The file a resume was just imported from; Write says what came in until it's dismissed.
	imported: z.string().max(255).optional().catch(undefined),
});

export const Route = createFileRoute("/builder/$resumeId")({
	component: RouteComponent,
	// Keep the previous route visible while this CV loads during navigation.
	pendingMs: Infinity,
	pendingComponent: () => <RouteSkeleton shape="editor" />,
	validateSearch: searchSchema,
	beforeLoad: ({ context, location, params }) => {
		if (!context.session)
			throw redirect({
				to: "/auth/login",
				search: { locale: context.locale, callbackURL: location.href },
				replace: true,
			});
		const guidedPath = `/builder/${params.resumeId}/guided`;
		const guided = location.pathname === guidedPath || location.pathname.startsWith(`${guidedPath}/`);
		if (guided && context.session.user.isAnonymous) throw redirect({ to: "/builder/$resumeId", params, replace: true });
		if (guided && !context.session.user.emailVerified)
			throw redirect({
				to: "/auth/verify-email",
				search: { locale: context.locale, email: context.session.user.email, callbackURL: location.href },
				replace: true,
			});
		return { session: context.session };
	},
	loader: async ({ params, context }) => {
		const resume = await context.queryClient.ensureQueryData(
			orpc.resume.getById.queryOptions({ input: { id: params.resumeId } }),
		);

		return { name: resume.name };
	},
	head: ({ loaderData }) => ({
		meta: loaderData
			? [{ title: formatPageTitle(loaderData.name) }, createNoindexFollowMeta()]
			: [createNoindexFollowMeta()],
	}),
});

function RouteComponent() {
	const { resumeId } = Route.useParams();
	const { session } = Route.useRouteContext();
	const { data: resume } = useSuspenseQuery(orpc.resume.getById.queryOptions({ input: { id: resumeId } }));
	const initializeResumeStore = useResumeStore((state) => state.initialize);
	const mergeResumeMetadata = useResumeStore((state) => state.mergeResumeMetadata);
	const isReady = useResumeStore((state) => state.isReady);
	const initializedResumeId = useResumeStore((state) => state.resumeId);
	const ownerId = useResumeStore((state) => state.ownerId);
	const isInitialized = isReady && initializedResumeId === resumeId && ownerId === session.user.id;

	useResumeCleanup();
	useBuilderResumeUpdateSubscription();

	useEffect(() => {
		if (isInitialized) return;
		initializeResumeStore(resume, session.user.id);
	}, [initializeResumeStore, isInitialized, resume, session.user.id]);

	useEffect(() => {
		mergeResumeMetadata(resume);
	}, [
		mergeResumeMetadata,
		resume.id,
		resume.name,
		resume.slug,
		resume.tags,
		resume.isLocked,
		resume.isPublic,
		resume.showDownloadButtons,
		resume.hasPassword,
		resume.updatedAt,
		resume,
	]);

	const skeletonWait1 = useSkeletonLoading(!isInitialized);
	if (skeletonWait1.pending || !isInitialized) return <QuerySkeleton shape="editor" />;

	return <BuilderWorkspace key={resumeId} />;
}

function BuilderWorkspace() {
	useReadinessLifecycle();
	const resetEditor = useEditorStore((state) => state.reset);
	useLayoutEffect(() => {
		const sync = () => {
			const state = useResumeStore.getState();
			const identity =
				state.ownerId && state.resumeId && state.acknowledgedUpdatedAt
					? {
							ownerId: state.ownerId,
							resumeId: state.resumeId,
							baseRevision: state.acknowledgedUpdatedAt.toISOString(),
							editGeneration: state.editGeneration,
						}
					: null;
			useEditorStore.getState().setIdentity(identity);
			if (state.saveStatus === "conflict" || state.recoveryDraft) {
				useEditorStore.getState().setDrawerOpen(true);
				useEditorStore.getState().setMobileView("write");
			}
		};
		sync();
		return useResumeStore.subscribe(sync);
	}, []);
	// Selection, zoom and open sheets belong to one document.
	useEffect(
		() => () => {
			clearCheckCache();
			resetEditor();
		},
		[resetEditor],
	);

	return <Outlet />;
}
