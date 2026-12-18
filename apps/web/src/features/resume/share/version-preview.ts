import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/libs/orpc/client";

export function useResumeVersionPreview(resumeId: string, versionId: string | null) {
	const query = useQuery({
		...orpc.resume.getVersion.queryOptions({ input: { resumeId, versionId: versionId ?? "" } }),
		enabled: versionId !== null,
	});
	const loading = query.isPending || query.isFetching;
	const version = versionId !== null && !loading && !query.isError && query.data?.id === versionId ? query.data : null;
	return { version, loading, retry: query.refetch };
}
