import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/libs/orpc/client";

export const userInsightsAccessOptions = () => ({
	...orpc.userInsights.access.queryOptions(),
	staleTime: 0,
	retry: false as const,
});

export function useUserInsightsAccess(enabled = true) {
	return useQuery({ ...userInsightsAccessOptions(), enabled }).data === true;
}
