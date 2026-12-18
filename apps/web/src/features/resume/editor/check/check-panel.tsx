import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { EditorPanel, EditorPanelHeader, EditorPanelBody } from "@reactive-resume/ui/components/editor-panel";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Tabs, TabsContent, TabsCount, TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { resolveUiLocale } from "@reactive-resume/utils/locale";
import { useResumeReviewSummary } from "../proposals/review-panel";
import { useEditorStore, type ReviewTab } from "../store";
import { JobComparisonLink } from "./job-match";
import { useCheckPanelScroll } from "./panel-scroll";
import { useParserQuery } from "./parser-view";
import { pdfFindingKey } from "./pdf-findings";
import { ReviewFindings } from "./review-findings";
import { reviewTabs } from "./review-tabs";
import { useCheck } from "./use-check";
import { useReadiness } from "./use-readiness";
import { WritingTab } from "./writing-tab";
import { guideCopy } from "@/features/ats-guide/copy";
import { ATS_GUIDE_ROUTE } from "@/features/ats-guide/links";
import { SeverityFilter } from "@/features/review/severity-filter";

export function CheckPanel({
	phone = false,
	active = true,
	sharedRetry = false,
}: {
	phone?: boolean;
	active?: boolean;
	sharedRetry?: boolean;
}) {
	const { i18n } = useLingui();
	const check = useCheck();
	const { results, pdfReport } = useReadiness();
	const ai = useResumeReviewSummary();
	const tab = useEditorStore((state) => state.reviewTab);
	const pageView = useEditorStore((state) => state.pageView);
	const parser = useParserQuery(sharedRetry && tab === "ats" && pageView === "parser");
	const showDescription = tab === "writing" || (tab === "ats" && results.pdf.state !== "failed");
	const showFilters =
		tab === "writing" ||
		(tab === "ats" && !!pdfReport && (results.pdf.state === "complete" || results.pdf.state === "partial"));
	const filter = useEditorStore((state) => state.reviewFilters[tab]);
	const reviewReturn = useEditorStore((state) => state.exportHistorySession?.reviewReturn ?? false);
	const { ref, onScroll } = useCheckPanelScroll(active);
	if (!check) return null;
	const current = results.pdf.state === "complete" || results.pdf.state === "partial";
	const ignored = check.data.metadata.check?.ignored ?? [];
	const count =
		current && pdfReport
			? [...pdfReport.findings, ...pdfReport.tips].filter((finding) => !ignored.includes(pdfFindingKey(finding))).length
			: null;
	return (
		<Tabs
			value={tab}
			className="contents"
			onValueChange={(value) => useEditorStore.getState().setReviewTab(value as ReviewTab)}
		>
			<EditorPanel className="h-full" role="region" aria-label={t`Review findings`}>
				<EditorPanelHeader className="border-b-0">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2 className="type-title-s">
							<Trans>Review your CV</Trans>
						</h2>
						<Link
							to={ATS_GUIDE_ROUTE}
							search={{ locale: resolveUiLocale({ requested: i18n.locale }) }}
							className={buttonVariants({ variant: "link", size: "sm" })}
						>
							{i18n._(guideCopy.title)}
						</Link>
						{phone && (
							<Button variant="secondary" onClick={() => useEditorStore.getState().setMobileView("page")}>
								<Trans>Show CV</Trans>
							</Button>
						)}
						{reviewReturn && (
							<Button
								variant="secondary"
								onClick={() => {
									useEditorStore.getState().setExportHistoryReview(false);
									requestAnimationFrame(() =>
										document.getElementById("export-review-button")?.focus({ preventScroll: true }),
									);
								}}
							>
								<Trans>Back to Download</Trans>
							</Button>
						)}
					</div>
				</EditorPanelHeader>
				<TabsList variant="editor-section" aria-label={t`Review sections`}>
					<TabsTrigger
						data-review-tab="ats"
						aria-label={`${i18n._(reviewTabs[0].label)}${count !== null ? ` ${count}` : ""}`}
						value="ats"
						aria-busy={results.pdf.state === "checking" || undefined}
					>
						<Icon name={reviewTabs[0].icon} />
						<span data-review-label>{i18n._(guideCopy.atsShort)}</span>{" "}
						{count !== null ? (
							<TabsCount>{count}</TabsCount>
						) : results.pdf.state === "checking" ? (
							<Icon name="spinner" className="animate-spin motion-reduce:animate-none" />
						) : null}
					</TabsTrigger>
					<TabsTrigger
						data-review-tab="writing"
						aria-label={`${i18n._(reviewTabs[1].label)} ${check.issues.length}`}
						value="writing"
					>
						<Icon name={reviewTabs[1].icon} />
						<span data-review-label>{i18n._(guideCopy.dataShort)}</span> <TabsCount>{check.issues.length}</TabsCount>
					</TabsTrigger>
					<TabsTrigger
						data-review-tab="ai"
						aria-label={`${i18n._(reviewTabs[2].label)}${ai.pendingCount === 0 ? "" : ` ${ai.pendingCount ?? t`AI unavailable`}`}`}
						value="ai"
					>
						<Icon name={reviewTabs[2].icon} />
						<span data-review-label className="@max-xs:hidden">
							{i18n._(reviewTabs[2].label)}
						</span>
						<span data-review-compact-label className="hidden @max-xs:inline">
							{i18n._(guideCopy.aiShort)}
						</span>
						{ai.pendingCount ? <TabsCount>{ai.pendingCount}</TabsCount> : null}
					</TabsTrigger>
				</TabsList>
				<EditorPanelHeader>
					{showDescription && (
						<p id="review-tab-description" className="type-metadata text-ink-2">
							{i18n._(guideCopy[tab === "ats" ? "atsDescription" : "dataDescription"])}
						</p>
					)}
					<div className="flex flex-wrap items-center justify-between gap-2">
						{showFilters && (
							<SeverityFilter
								label={t`Severity filter`}
								value={filter}
								onChange={(value) => useEditorStore.getState().setReviewFilter(tab, value)}
								counts={
									Object.fromEntries(
										(["blocker", "warning", "tip"] as const).map((severity) => [
											severity,
											tab === "ats"
												? current && pdfReport
													? [...pdfReport.findings, ...pdfReport.tips].filter(
															(finding) => !ignored.includes(pdfFindingKey(finding)) && finding.severity === severity,
														).length
													: 0
												: check.issues.filter(
														(issue) => (issue.finding.severity === "info" ? "tip" : "warning") === severity,
													).length,
										]),
									) as Record<"blocker" | "warning" | "tip", number>
								}
							/>
						)}
						<JobComparisonLink />
					</div>
				</EditorPanelHeader>
				<EditorPanelBody ref={ref} onScroll={onScroll} tabIndex={-1} aria-label={t`Findings list`}>
					<TabsContent value={tab} aria-describedby={showDescription ? "review-tab-description" : undefined}>
						{tab === "ai" ? (
							<WritingTab />
						) : (
							<ReviewFindings
								tab={tab}
								onPdfRetry={
									sharedRetry && pageView === "parser" && parser.isError ? () => void parser.refetch() : undefined
								}
							/>
						)}
					</TabsContent>
				</EditorPanelBody>
			</EditorPanel>
		</Tabs>
	);
}
