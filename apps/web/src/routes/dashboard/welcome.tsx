import { createFileRoute, redirect } from "@tanstack/react-router";
import { WelcomePage } from "@/features/career/welcome";
import { client } from "@/libs/orpc/client";

export const Route = createFileRoute("/dashboard/welcome")({
	beforeLoad: async ({ context, location, preload }) => {
		if (preload) return;
		const workspace = await client.career.personalWorkspace.state({});
		if (workspace.hasResume)
			throw redirect({ to: "/dashboard", search: { locale: context.locale }, state: location.state, replace: true });
	},
	component: WelcomePage,
});
