import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { SectionCard, SectionCardHeader, SectionCardRow } from "@reactive-resume/ui/components/section-card";
import { listReviewDrafts, type ReviewDraftSummary } from "./review-draft";
import { useUiLocale } from "@/features/locale/provider";

export function ResumeImportDrafts({ ownerId }: { ownerId: string }) {
	const { locale } = useUiLocale();
	const title = useId();
	const [listed, setListed] = useState<{ ownerId: string; drafts: ReviewDraftSummary[] }>();
	const drafts = listed?.ownerId === ownerId ? listed.drafts : [];

	useEffect(() => {
		let active = true;
		let expiry: ReturnType<typeof setTimeout> | undefined;
		const show = (rows: ReviewDraftSummary[]) => {
			if (!active) return;
			const now = Date.now();
			const retained = rows.filter(({ expiresAt }) => expiresAt > now);
			setListed({ ownerId, drafts: retained });
			const next = retained.at(-1);
			if (next) expiry = setTimeout(() => show(retained), next.expiresAt - now);
		};
		void listReviewDrafts(ownerId).then(show, () => show([]));
		return () => {
			active = false;
			clearTimeout(expiry);
		};
	}, [ownerId]);

	if (!drafts.length) return null;
	return (
		<SectionCard aria-labelledby={title}>
			<SectionCardHeader>
				<h2 id={title} className="type-section">
					<Trans context="review.import.unfinishedTitle">Unfinished imports</Trans>
				</h2>
			</SectionCardHeader>
			<p className="type-meta text-ink-2">
				<Trans context="review.import.retention">
					Drafts stay on this device for 24 hours after you start reviewing.
				</Trans>
			</p>
			<ul className="grid gap-2">
				{drafts.map(({ flowId, fileName }) => {
					const fileLabel = `${title}-${flowId}`;
					return (
						<li key={flowId}>
							<SectionCardRow className="flex-wrap">
								<bdi id={fileLabel} dir="auto" className="min-w-0 type-label wrap-anywhere">
									{fileName}
								</bdi>
								<Link
									to="/dashboard/import/$flowId"
									params={{ flowId }}
									search={{ locale }}
									aria-describedby={fileLabel}
									className={buttonVariants({ variant: "secondary" })}
								>
									<Trans context="review.import.resumeDraft">Resume import</Trans>
								</Link>
							</SectionCardRow>
						</li>
					);
				})}
			</ul>
		</SectionCard>
	);
}
