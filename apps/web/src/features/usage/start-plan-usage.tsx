import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { Alert, AlertActions, AlertTitle } from "@reactive-resume/ui/components/alert";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { Skeleton } from "@reactive-resume/ui/components/skeleton";
import { AllowanceLimitNotice } from "./allowance-limit";
import { QuerySkeleton } from "@/components/query-skeleton";
import { usePublicCopy } from "@/features/public-copy";
import { orpc } from "@/libs/orpc/client";

type StartPlanUsageProps = { authenticated: boolean; showLimit?: boolean };

export function StartPlanUsage({ authenticated, showLimit = false }: StartPlanUsageProps) {
	const copy = usePublicCopy();
	const titleId = useId();
	const usage = useQuery({ ...orpc.ai.usage.get.queryOptions(), enabled: authenticated, retryOnMount: false });
	const balance = usage.data;
	const title = (
		<p className="flex flex-wrap items-center gap-2 type-label text-accent-text">
			<Icon name="check-circle" />
			<span id={titleId}>
				<Trans>Start plan</Trans>
			</span>
			<span aria-hidden="true">·</span>
			{copy("landing.pricing.free.name")}
			<span aria-hidden="true">·</span>
			{copy("landing.pricing.free.pdf")}
		</p>
	);
	if (!authenticated) return title;

	const used = balance?.baseCvs.used;
	const limit = balance?.baseCvs.limit;
	const remaining = balance?.operations.remaining;
	return (
		<SectionCard variant="compact" aria-labelledby={titleId}>
			{title}
			{usage.isError ? (
				<Alert variant="error">
					<Icon name="warning-circle" />
					<AlertTitle>
						<Trans>Start usage is unavailable.</Trans>
					</AlertTitle>
					<AlertActions>
						<Button variant="secondary" disabled={usage.isFetching} onClick={() => void usage.refetch()}>
							<Trans>Retry</Trans>
						</Button>
					</AlertActions>
				</Alert>
			) : (
				<QuerySkeleton
					loading={!balance}
					label={<Trans>Loading Start usage…</Trans>}
					fallback={
						<div className="flex flex-wrap gap-x-3 gap-y-1 type-metadata">
							<Skeleton className="h-lh w-32" />
							<Skeleton className="h-lh w-32" />
						</div>
					}
				>
					{balance && (
						<div role="status" className="flex flex-wrap gap-x-3 gap-y-1 type-metadata text-ink-2">
							<span>
								{balance.baseCvs.limit === null ? (
									<Trans>Unlimited CVs</Trans>
								) : (
									<Trans>
										{used} of {limit} base CVs used
									</Trans>
								)}
							</span>
							<span>
								{balance.operations.remaining === null ? (
									<Trans>Unlimited AI operations</Trans>
								) : (
									<Trans>{remaining} AI operations left</Trans>
								)}
							</span>
						</div>
					)}
				</QuerySkeleton>
			)}
			{showLimit &&
				!usage.isError &&
				balance &&
				remaining === 0 &&
				(balance.operations.reserved > 0 ? (
					<AllowanceLimitNotice reason="AI_CONCURRENCY_LIMIT" />
				) : (
					<AllowanceLimitNotice reason="AI_OPERATIONS_LIMIT" usage={balance} />
				))}
		</SectionCard>
	);
}
