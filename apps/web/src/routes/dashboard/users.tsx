import { createFileRoute, notFound } from "@tanstack/react-router";
import { userInsightsAccessOptions } from "@/features/user-insights/access";

export const Route = createFileRoute("/dashboard/users")({
	beforeLoad: async ({ context }) => {
		if (!(await context.queryClient.fetchQuery(userInsightsAccessOptions()))) {
			throw notFound({ routeId: "/dashboard" });
		}
	},
});
