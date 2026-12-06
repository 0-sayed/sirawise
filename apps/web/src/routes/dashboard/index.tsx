import type { DocumentsSearch } from "@/features/documents/documents-page";
import { createFileRoute, redirect, stripSearchParams, useLocation, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import z from "zod";
import { useDialogStore } from "@/dialogs/store";
import { cvIntentSchema } from "@/features/documents/cv-intent";
import { DocumentsPage } from "@/features/documents/documents-page";
import { client } from "@/libs/orpc/client";

const defaults = { type: "all", q: "", tags: [], public: false, sort: "edited" } satisfies DocumentsSearch;

export const Route = createFileRoute("/dashboard/")({
	validateSearch: z.object({
		type: z.enum(["all", "resume", "letter"]).default("all").catch("all"),
		q: z.string().default("").catch(""),
		tags: z.array(z.string()).default([]).catch([]),
		public: z.boolean().default(false).catch(false),
		sort: z.enum(["edited", "name", "created"]).default("edited").catch("edited"),
		// Without one, the page uses the last view picked on this device.
		view: z.enum(["grid", "list"]).optional().catch(undefined),
		// Older links opened letters here; they open in the letter editor now.
		letter: z.string().optional().catch(undefined),
		cvIntent: cvIntentSchema.optional().catch(undefined),
	}),
	search: { middlewares: [stripSearchParams(defaults)] },
	beforeLoad: async ({ search, context, location, preload }) => {
		if (search.letter) {
			throw redirect({ to: "/builder/letter/$coverLetterId", params: { coverLetterId: search.letter }, replace: true });
		}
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
			if (!workspace.welcomeCompletedAt) throw redirect({ to: "/dashboard/welcome", replace: true });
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
		const params = new URLSearchParams(location.searchStr);
		if (!userId || !params.has("cvIntent")) {
			handledLocation.current = undefined;
			return;
		}
		if (handledLocation.current === location.href) return;
		handledLocation.current = location.href;
		if (search.cvIntent) {
			useDialogStore.getState().openDialog("document.new", { intent: search.cvIntent });
			void client.career.personalWorkspace.completeWelcome({}).catch(() => {
				// This entry can continue even when the welcome preference cannot be saved.
			});
		}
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
			search={search}
			onSearchChange={(patch) =>
				void navigate({
					resetScroll: false,
					search: (previous: DocumentsSearch) => ({ ...previous, ...patch }),
					replace: true,
				})
			}
		/>
	);
}
