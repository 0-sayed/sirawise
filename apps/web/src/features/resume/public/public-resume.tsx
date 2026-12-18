import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Navigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { useCopyToClipboard } from "usehooks-ts";
import { ActionFeedback } from "@reactive-resume/ui/components/action-feedback";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { useSkeletonLoading } from "@reactive-resume/ui/components/skeleton";
import { toast } from "@reactive-resume/ui/components/toast";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { PdfViewer } from "./pdf-viewer";
import { ResumeReflow } from "./resume-reflow";
import { PageFailure } from "@/components/layout/error-screen";
import { QuerySkeleton } from "@/components/query-skeleton";
import { useResumeExport } from "@/features/resume/export/use-resume-export";
import { CopyLinkButton } from "@/features/resume/share/copy-link-button";
import { orpc } from "@/libs/orpc/client";

const publicResumeRoute = getRouteApi("/$username/$slug");

export function PublicResumeRoute() {
	const { username, slug } = publicResumeRoute.useParams();
	const { flags, locale } = publicResumeRoute.useRouteContext();

	const { data: resume, error, refetch } = useQuery(orpc.resume.getBySlug.queryOptions({ input: { username, slug } }));
	if (error instanceof ORPCError) {
		if (error.code === "NEED_PASSWORD")
			return <Navigate to="/auth/resume-password" search={{ redirect: `/${username}/${slug}`, locale }} replace />;
		if (error.code === "NOT_FOUND") return <SharedResumeUnavailable />;
	}
	if (error)
		return (
			<main id="main-content">
				<PageFailure
					title={<Trans>Something went wrong</Trans>}
					description={<Trans>We couldn’t open this page.</Trans>}
				>
					<Button onClick={() => void refetch()}>
						<Trans>Try again</Trans>
					</Button>
				</PageFailure>
			</main>
		);
	return <PublicResumePage resume={resume} username={username} slug={slug} flags={flags} />;
}

type PublicResumePageProps = {
	resume: { id?: string; name: string; slug: string; data: ResumeData; showDownloadButtons?: boolean } | undefined;
	username: string;
	slug: string;
	flags: { disableSignups: boolean };
	isRoot?: boolean;
};

/**
 * The shared resume, for recruiters: no app chrome, the owner's name leads, and Download PDF is the one action. On
 * phones it reflows into readable text with Download pinned; with downloads off, Download is gone and printing shows
 * a note instead of the page.
 */
export function PublicResumePage({ resume, username, slug, flags, isRoot = false }: PublicResumePageProps) {
	const publicResume = useMemo(() => ({ username, slug }), [slug, username]);
	const { onDownloadPDF, isExporting, downloadState } = useResumeExport(
		resume,
		resume ? { publicResumePdf: { publicResume } } : {},
	);
	const phone = useBreakpoint() === "mobile";
	const [, copy] = useCopyToClipboard();

	const skeletonWait1 = useSkeletonLoading(!resume);
	if (skeletonWait1.pending || !resume) return <QuerySkeleton shape="preview" />;

	const { basics } = resume.data;
	const downloads = resume.showDownloadButtons !== false;
	const subtitle = [basics.headline, basics.location].filter(Boolean).join(" · ");

	const share = async () => {
		const title = basics.name || resume.name;
		if (typeof navigator.share === "function") {
			try {
				await navigator.share({ title, url: window.location.href });
			} catch {
				// Closing the share sheet isn't an error.
			}
			return;
		}
		await copy(window.location.href);
		toast.add({ description: t`Link copied` });
	};

	const download = (
		<Button
			onClick={() => void onDownloadPDF()}
			aria-busy={isExporting || undefined}
			disabled={isExporting}
			aria-label={t`Download PDF`}
			size={phone ? "lg" : "default"}
			className={phone ? "flex-1" : undefined}
		>
			<ActionFeedback
				state={downloadState}
				label={t`Download PDF`}
				pendingLabel={t`Preparing…`}
				readyLabel={t`PDF ready`}
			/>
		</Button>
	);

	const credit = (
		<footer className="flex shrink-0 justify-center border-t border-line bg-chrome px-4 py-3 type-metadata text-ink-3 print:hidden">
			{flags.disableSignups ? (
				<Trans>Made with Sirawise, free and open source</Trans>
			) : (
				<a href={isRoot ? "/dashboard" : "/"} className="underline-offset-2 hover:text-ink hover:underline">
					<Trans>Made with Sirawise, free and open source</Trans>
				</a>
			)}
		</footer>
	);

	return (
		<div className="flex min-h-svh flex-col bg-stage md:h-svh print:block print:h-auto print:min-h-0 print:bg-white">
			{/* Printing is part of downloading: when the owner turns downloads off, print shows this note. */}
			{!downloads && (
				<p className="hidden p-8 text-center text-sm print:block">
					<Trans>Printing is turned off for this resume.</Trans>
				</p>
			)}

			<div className={downloads ? "contents" : "contents print:hidden"}>
				{phone ? (
					<>
						<main id="main-content" className="flex-1">
							<h1 className="sr-only">{basics.name || resume.name}</h1>
							<ResumeReflow data={resume.data} />
							{credit}
						</main>
						<div className="sticky bottom-0 flex gap-2 border-t border-line bg-surface px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] print:hidden">
							{downloads && download}
							<Button
								variant="ghost"
								size="icon-lg"
								className={downloads ? undefined : "flex-1"}
								aria-label={t`Share`}
								onClick={() => void share()}
							>
								<Icon name="export" size={22} />
								{!downloads && <Trans>Share</Trans>}
							</Button>
						</div>
					</>
				) : (
					<>
						<header className="flex shrink-0 items-center gap-3 border-b border-line bg-chrome px-4 py-2 print:hidden">
							<div className="grid min-w-0 flex-1">
								<h1 dir="auto" className="truncate type-section">
									{basics.name || resume.name}
								</h1>
								{subtitle && (
									<p dir="auto" className="truncate type-metadata text-ink-3">
										{subtitle}
									</p>
								)}
							</div>
							<CopyLinkButton
								url={window.location.href}
								label={t({ message: "Copy link", context: "resume.public.copyLink" })}
								icon="link-simple-horizontal"
							/>
							{downloads && download}
						</header>
						<main
							id="main-content"
							tabIndex={-1}
							aria-label={basics.name || resume.name}
							className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain px-4 py-4 print:overflow-visible print:p-0"
						>
							<div className="mx-auto w-full max-w-4xl bg-paper shadow-e2 print:max-w-full print:shadow-none">
								<PdfViewer data={resume.data} className="block w-full" publicResume={publicResume} />
							</div>
						</main>
						{credit}
					</>
				)}
			</div>
		</div>
	);
}

/** A share that loaded may become unavailable while the reader is on the page. */
function SharedResumeUnavailable() {
	return (
		<main id="main-content" className="grid min-h-svh place-items-center bg-sunken px-6 text-center">
			<div className="grid max-w-sm gap-2">
				<h1 className="type-title">
					<Trans>This resume isn't shared right now.</Trans>
				</h1>
				<p className="type-body text-ink-2">
					<Trans>If someone sent you this link, ask them for a new one.</Trans>
				</p>
			</div>
		</main>
	);
}
