import type { DocumentsSearch } from "@/features/documents/documents-page";
import { createFileRoute, redirect, stripSearchParams, useLocation, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import z from "zod";
import { useDialogStore } from "@/dialogs/store";
import { cvIntentSchema } from "@/features/documents/cv-intent";
import { DocumentsPage } from "@/features/documents/documents-page";
import { documentViews } from "@/features/documents/library-layout";
import { listReviewDrafts } from "@/features/resume/import/review-draft";
import { client } from "@/libs/orpc/client";

const defaults = { type: "all", kind: "all", q: "", tags: [], public: false, sort: "edited" } satisfies DocumentsSearch;

export const Route = createFileRoute("/dashboard/")({
	validateSearch: z.object({
		type: z.enum(["all", "resume", "letter"]).default("all").catch("all"),
		q: z.string().default("").catch(""),
		kind: z.enum(["all", "main", "copies"]).default("all").catch("all"),
		family: z.string().min(1).max(200).optional().catch(undefined),
		tags: z.array(z.string()).default([]).catch([]),
		public: z.boolean().default(false).catch(false),
		sort: z.enum(["edited", "name", "created"]).default("edited").catch("edited"),
		// Without one, the page uses the last view picked on this device.
		view: z.enum(documentViews).optional().catch(undefined),
		// Older links opened letters here; they open in the letter editor now.
		letter: z.string().optional().catch(undefined),
		cvIntent: cvIntentSchema.optional().catch(undefined),
	}),
	search: { middlewares: [stripSearchParams(defaults)] },
	beforeLoad: async ({ search, context, location, preload }) => {
		if (search.letter) {
			throw redirect({ to: "/builder/letter/$coverLetterId", params: { coverLetterId: search.letter }, replace: true });
		}
		if (search.cvIntent === "create")
			throw redirect({
				to: "/cv/start",
				search: { locale: context.locale, cvIntent: "create" },
				state: location.state,
				replace: true,
			});
		const params = new URLSearchParams(location.searchStr);
		params.delete("locale");
		params.delete("cvIntent");
		const userId = context.session?.user.id;
		const handledForAccount =
			userId && "cvIntentAccountId" in location.state && location.state.cvIntentAccountId === userId;
		if (
			!preload &&
			context.session?.user.emailVerified &&
			!search.cvIntent &&
			!handledForAccount &&
			params.size === 0 &&
			!location.hash
		) {
			const workspace = await client.career.personalWorkspace.state({});
			if (!workspace.welcomeCompletedAt && !workspace.hasResume) {
				const drafts = await listReviewDrafts(context.session.user.id).catch(() => []);
				if (!drafts.length) throw redirect({ to: "/dashboard/welcome", state: location.state, replace: true });
			}
		}
	},
	component: RouteComponent,
});

function RouteComponent() {
	const search = Route.useSearch();
	const navigate = Route.useNavigate();
	const router = useRouter();
	const location = useLocation();
	const { session } = Route.useRouteContext();
	const userId = session?.user.emailVerified ? session.user.id : undefined;
	const handledLocation = useRef<string | undefined>(undefined);

	useEffect(() => {
		// The dashboard can stay mounted while a destination route is loading.
		if (location.pathname !== "/dashboard" && location.pathname !== "/dashboard/") return;
		const params = new URLSearchParams(location.searchStr);
		if (!userId || !params.has("cvIntent")) {
			handledLocation.current = undefined;
			return;
		}
		if (handledLocation.current === location.href) return;
		handledLocation.current = location.href;
		if (search.cvIntent === "improve") useDialogStore.getState().openDialog("document.new", { intent: "improve" });
		params.delete("cvIntent");
		const query = params.size ? `?${params}` : "";
		const hash = location.hash ? `#${location.hash}` : "";
		router.history.replace(`${location.pathname}${query}${hash}`, {
			...location.state,
			...(search.cvIntent ? { cvIntentAccountId: userId } : {}),
		});
	}, [location, router, search.cvIntent, userId]);

	return (
		<DocumentsPage
			accountName={session.user.name}
			importOwnerId={session.user.id}
			search={search}
			onSearchChange={(patch) =>
				void navigate({
					resetScroll: false,
					search: (previous: DocumentsSearch) => ({ ...previous, ...patch }),
					replace: !("family" in patch),
				})
			}
		/>
	);
}
