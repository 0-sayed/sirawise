import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { QuerySkeleton } from "@/components/query-skeleton";
import { useAssistantCopy } from "@/features/assistant/copy.generated";
import { orpc } from "@/libs/orpc/client";

export function AiUsageMeter({ remaining }: { remaining?: number | null | undefined }) {
	const { t } = useLingui();
	const copy = useAssistantCopy();
	const usage = useQuery({
		...orpc.ai.usage.get.queryOptions(),
		enabled: remaining === undefined,
		retryOnMount: false,
	});
	const balance = remaining === undefined ? usage.data?.operations.remaining : remaining;
	if (balance === undefined && !usage.isError) return <QuerySkeleton inline shape="badge" label={t`Loading`} />;

	return (
		<p className="type-metadata text-ink-2" role="status">
			{balance === null ? (
				<Trans>Unlimited AI operations</Trans>
			) : (
				copy("billing.usage.remainingOperations", { remaining: balance ?? t`Not available` })
			)}
		</p>
	);
}
