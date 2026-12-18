import type { Entry } from "../editor/write/model";
import type { ImportReviewIssue } from "@reactive-resume/import/plain-text";
import type { MasterFact } from "@reactive-resume/schema/career-master";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { ReactNode } from "react";
import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { ORPCError } from "@orpc/client";
import { produce } from "immer";
import { Fragment, useMemo, useState, useRef, useEffect, useCallback, useId } from "react";
import { buildCareerFactCandidates } from "@reactive-resume/import/career-facts";
import { normalizeImportedText } from "@reactive-resume/import/normalize";
import { formatResumeDates } from "@reactive-resume/schema/resume/dates";
import { Alert, AlertTitle, AlertDescription, AlertActions } from "@reactive-resume/ui/components/alert";
import { Button } from "@reactive-resume/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@reactive-resume/ui/components/dropdown-menu";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SectionCard, SectionCardHeader, SectionCardRow } from "@reactive-resume/ui/components/section-card";
import { StickyActions } from "@reactive-resume/ui/components/sticky-actions";
import { Tabs, TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { useUiLabels } from "@reactive-resume/ui/components/ui-labels";
import { cn } from "@reactive-resume/utils/style";
import { EntryFields } from "../editor/write/entries";
import { TextField, WebsiteField } from "../editor/write/fields";
import {
	addBuiltinSection,
	getEntries,
	resolveSection,
	BUILTIN_SECTION_TYPES,
	describeEntry,
	getPrimaryField,
} from "../editor/write/model";
import { RichTextEditor } from "../editor/write/rich-text-editor";
import { RichText } from "../rich-text";
import { useVariantsCopy } from "../variants/copy.generated";
import { ImportAssistance } from "./ai-assistance-panel";
import { fieldLabel } from "./field-label";
import { reuseConfirmedFacts } from "./reuse-master";
import { createReviewState, type ReviewState } from "./review-draft";
import { SourcePreview } from "./source-preview";
import { BaseCvLimitNotice } from "@/features/documents/base-cv-limit";
import { isBaseCvLimit } from "@/features/documents/creation-error";
import { useConfirm } from "@/hooks/use-confirm";
import { getOrpcErrorMessage } from "@/libs/error-message";
import { client } from "@/libs/orpc/client";
import { getSectionTitle } from "@/libs/resume/section";

/** Repeated text cannot establish which page supplied a fact. */
function uniqueSourcePage(text: string, pages?: { page: number; text: string }[]): number | undefined {
	const matches = pages?.filter((page) => page.text.includes(text));
	return matches?.length === 1 ? matches[0]?.page : undefined;
}

function OrderedReviewItems<T>({
	items,
	render,
}: {
	items: { id: string; value: T; rank: 0 | 1 | 2 }[];
	render: (value: T) => ReactNode;
}) {
	const [expanded, setExpanded] = useState(false);
	const id = useId();
	const ordered = [...items].sort((left, right) => left.rank - right.rank);
	const confirmed = ordered.filter((item) => item.rank === 2);
	return (
		<>
			{ordered.map((item) => (
				<Fragment key={item.id}>
					{item === confirmed[0] && (
						<div className="col-span-full">
							<Button
								variant="secondary"
								aria-expanded={expanded}
								aria-controls={confirmed.map(({ id: key }) => `${id}-${key}`).join(" ")}
								onClick={() => setExpanded(!expanded)}
							>
								{plural(confirmed.length, { one: "# confirmed item", other: "# confirmed items" })}
								<Icon name={expanded ? "arrow-up" : "arrow-down"} />
							</Button>
						</div>
					)}
					<div id={`${id}-${item.id}`} hidden={item.rank === 2 && !expanded}>
						{render(item.value)}
					</div>
				</Fragment>
			))}
		</>
	);
}

export function ImportReview({
	initial,
	flowId,
	sourceName,
	docxSourceText,
	pages,
	flaggedPages,
	partial,
	issues,
	signal,
	onBack,
	onDiscard,
	closing = false,
	onSaved,
	file,
	state,
	onCheckpoint,
	onOpenExisting,
}: {
	initial: ResumeData;
	flowId: string;
	sourceName?: string | undefined;
	docxSourceText?: string | undefined;
	pages?: { page: number; text: string }[] | undefined;
	flaggedPages?: number[] | undefined;
	partial?: boolean | undefined;
	issues?: ImportReviewIssue[] | undefined;
	signal?: AbortSignal | undefined;
	onBack: () => void;
	onDiscard?: () => void;
	closing?: boolean;
	onSaved: (id: string) => void;
	file?: File | undefined;
	state?: ReviewState | undefined;
	onCheckpoint?: ((state: ReviewState) => Promise<void>) | undefined;
	onOpenExisting?: ((id: string) => void) | undefined;
}) {
	const wordSource = docxSourceText !== undefined;
	const ask = useConfirm();
	const copy = useVariantsCopy();
	const panelId = useId();
	const [aiReview, setAiReview] = useState(state?.aiReview);
	const [data, setData] = useState(state?.data ?? initial);
	const [reused, setReused] = useState<MasterFact[]>(state?.reused ?? []);
	const [confirmed, setConfirmed] = useState<Record<string, string>>(state?.confirmed ?? {});
	const [resolvedIssues, setResolvedIssues] = useState<Record<number, boolean>>(state?.resolvedIssues ?? {});
	const [reviewed, setReviewed] = useState<Record<string, string>>(state?.reviewed ?? {});
	const [active, setActive] = useState(state?.active ?? "basics");
	const [assistanceOpen, setAssistanceOpen] = useState(false);
	const actionsTrigger = useRef<HTMLButtonElement>(null);
	const afterActionsClose = useRef<(() => void) | null>(null);
	const [view, setView] = useState("information");
	const [sourcePage, setSourcePage] = useState(1);
	const [sourceJump, setSourceJump] = useState<{ page: number | undefined; issue: ImportReviewIssue | undefined }>();
	const sourcePanel = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!sourceJump) return;
		const target = sourcePanel.current?.querySelector<HTMLElement>("[data-import-source-target]");
		target?.scrollIntoView({ block: sourceJump.page === undefined ? "center" : "start" });
		target?.focus({ preventScroll: true });
	}, [sourceJump]);
	const [editing, setEditing] = useState<string | null>(null);
	const [fieldEdit, setFieldEdit] = useState<{ entry: Entry; changed: string[] } | null>(null);
	const [reviewedPdfPages, setReviewedPdfPages] = useState(state?.reviewedPdfPages ?? []);
	const revision = useRef(state?.revision);
	const confirmationFlow = useRef(state?.confirmationFlow ?? flowId);
	const submission = useRef(state?.submission);
	const [submittedFacts, setSubmittedFacts] = useState(state?.submission?.acceptedFacts.length ?? null);
	const submitted = submittedFacts !== null;
	const [needsReconciliation, setNeedsReconciliation] = useState(state?.needsReconciliation ?? false);
	const [changedMasterFacts, setChangedMasterFacts] = useState<string[]>(state?.changedMasterFacts ?? []);
	const lifetime = useRef(new AbortController());
	useEffect(() => {
		const controller = new AbortController();
		lifetime.current = controller;
		return () => controller.abort();
	}, []);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const recoveryButton = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (needsReconciliation && error) recoveryButton.current?.focus();
	}, [needsReconciliation, error]);
	const [baseCvLimit, setBaseCvLimit] = useState<{ error: unknown; saveCareer: boolean } | null>(null);
	const [factsSaved, setFactsSaved] = useState(false);
	const [undoData, setUndoData] = useState<ResumeData | null>(null);
	const snapshot = useCallback(
		(): ReviewState => ({
			...createReviewState(data, flowId),
			confirmed,
			resolvedIssues,
			...(reviewedPdfPages.length ? { reviewedPdfPages } : {}),
			reviewed,
			active,
			reused,
			confirmationFlow: confirmationFlow.current,
			needsReconciliation,
			changedMasterFacts,
			...(aiReview ? { aiReview } : {}),
			...(revision.current !== undefined ? { revision: revision.current } : {}),
			...(submission.current ? { submission: submission.current } : {}),
		}),
		[
			data,
			flowId,
			confirmed,
			resolvedIssues,
			reviewedPdfPages,
			reviewed,
			active,
			reused,
			needsReconciliation,
			changedMasterFacts,
			aiReview,
		],
	);
	useEffect(() => {
		if (onCheckpoint)
			void onCheckpoint(snapshot()).catch(() => setError(t`Could not keep this review on this device. Try again.`));
	}, [onCheckpoint, snapshot]);
	const candidates = useMemo(
		() => buildCareerFactCandidates(data, { kind: "manual", id: flowId, quote: "" }),
		[data, flowId],
	);
	const write = (change: (draft: ResumeData) => void) => {
		setFactsSaved(false);
		setUndoData(data);
		const next = produce(data, change);
		const changed = new Set(
			candidates
				.filter((fact) => {
					const section = resolveSection(data, fact.section);
					return (
						section &&
						JSON.stringify(getEntries(data, section).find((entry) => entry.id === fact.entityId)) !==
							JSON.stringify(getEntries(next, section).find((entry) => entry.id === fact.entityId))
					);
				})
				.map((fact) => `${fact.section}:${fact.entityId}`),
		);
		setConfirmed((current) =>
			Object.fromEntries(Object.entries(current).filter(([key]) => !changed.has(key.slice(0, key.lastIndexOf(":"))))),
		);
		setReviewed((current) =>
			Object.fromEntries(
				Object.entries(current).filter(([key]) => {
					if (key.startsWith("basics-field:")) {
						const field = key.slice("basics-field:".length) as keyof ResumeData["basics"];
						return data.basics[field] === next.basics[field];
					}
					return (
						!changed.has(key) &&
						!(key === "basics" && JSON.stringify(data.basics) !== JSON.stringify(next.basics)) &&
						!(key === "summary" && data.summary.content !== next.summary.content)
					);
				}),
			),
		);
		submission.current = undefined;
		setSubmittedFacts(null);
		setData(next);
	};
	const keyOf = (fact: (typeof candidates)[number]) => `${fact.section}:${fact.entityId}:${fact.field}`;
	const confirmFacts = (facts: typeof candidates) => {
		setConfirmed((current) => {
			const next = { ...current };
			for (const fact of facts) {
				const saved = reused.find((saved) => saved.structured && keyOf(saved.structured) === keyOf(fact));
				if (
					saved &&
					(changedMasterFacts.includes(saved.id) ||
						JSON.stringify(saved.structured?.value) !== JSON.stringify(fact.value))
				)
					continue;
				next[keyOf(fact)] = JSON.stringify(fact.value);
			}
			return next;
		});
	};
	const acceptedCandidates = candidates.filter((fact) => confirmed[keyOf(fact)] === JSON.stringify(fact.value));
	const withSource = (fact: (typeof candidates)[number]) => {
		const value = typeof fact.value === "string" ? fact.value.trim() : fact.value.raw;
		const page = value && !wordSource ? uniqueSourcePage(value, pages) : undefined;
		const wordQuote = value && docxSourceText?.split("\n").find((line) => normalizeImportedText(line).includes(value));
		return {
			...fact,
			source: {
				...fact.source,
				quote: (wordSource ? wordQuote || "" : page ? `PDF page ${page}: ${value}` : (value ?? "")).slice(0, 4000),
			},
		};
	};
	const confirm = async (destination?: NonNullable<ReviewState["submission"]>["destination"], saveCareer = true) => {
		if (busy || closing || needsReconciliation || (reviewRequired && destination?.kind !== "career")) return;
		const controller = lifetime.current;
		const currentSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
		setBusy(true);
		setError(null);
		setFactsSaved(false);
		try {
			if (revision.current === undefined)
				revision.current = (await client.career.master.read({}, { signal: currentSignal })).profileRevision;
			currentSignal.throwIfAborted();
			if (!submission.current)
				submission.current = {
					flowId: confirmationFlow.current,
					name: (data.basics.name.trim() || t`CV`).slice(0, 100),
					data,
					expectedProfileRevision: revision.current,
					acceptedFacts: (saveCareer ? acceptedCandidates : []).map((fact) => ({
						fact: withSource(fact),
						decision: (() => {
							const saved = reused.find(
								(saved) =>
									saved.structured?.section === fact.section &&
									saved.structured.entityId === fact.entityId &&
									saved.structured.field === fact.field &&
									JSON.stringify(saved.structured.value) === JSON.stringify(fact.value),
							);
							return saved
								? {
										kind: "existing" as const,
										id: saved.id,
										expectedRevision: saved.revision,
										expectedDraftRevision: saved.draftRevision,
									}
								: { kind: "new" as const };
						})(),
					})),
				};
			if (destination) submission.current = { ...submission.current, destination };
			setSubmittedFacts(submission.current.acceptedFacts.length);
			await onCheckpoint?.(snapshot());
			currentSignal.throwIfAborted();
			const result = await client.resume.confirmImport(submission.current, { signal: currentSignal });
			currentSignal.throwIfAborted();
			if (result.resumeId) onSaved(result.resumeId);
			else {
				const master = await client.career.master.read({}, { signal: currentSignal });
				currentSignal.throwIfAborted();
				revision.current = master.profileRevision;
				setReused(master.facts.filter((fact) => fact.confirmation === "confirmed"));
				submission.current = undefined;
				confirmationFlow.current = crypto.randomUUID();
				setSubmittedFacts(null);
				setFactsSaved(true);
			}
		} catch (error) {
			if (currentSignal.aborted) return;
			if (isBaseCvLimit(error)) {
				setBaseCvLimit({ error, saveCareer: (submission.current?.acceptedFacts.length ?? 0) > 0 });
				submission.current = undefined;
				setSubmittedFacts(null);
				return;
			}
			if (error instanceof ORPCError && error.code === "IMPORT_REVIEW_CONFLICT") {
				submission.current = undefined;
				setSubmittedFacts(null);
				setNeedsReconciliation(true);
				setError(t`Your career information changed. Refresh it to review changes before saving.`);
				return;
			}
			setError(getOrpcErrorMessage(error, { fallback: t`Could not save. Your review is still here. Try again.` }));
		} finally {
			if (!currentSignal.aborted) setBusy(false);
		}
	};
	const replace = async (id: string) => {
		if (busy || !baseCvLimit || reviewRequired) return;
		setBusy(true);
		setError(null);
		try {
			const currentSignal = signal ? AbortSignal.any([signal, lifetime.current.signal]) : lifetime.current.signal;
			const target = await client.resume.getById({ id }, { signal: currentSignal });
			currentSignal.throwIfAborted();
			const name = target.name;
			const approved = await ask(t({ context: "review.import.replaceTitle", message: "Replace this main CV?" }), {
				description: t({
					context: "review.import.replaceDescription",
					message: `The reviewed CV will replace the contents of “${name}”. Its saved history and copies are kept.`,
				}),
				confirmText: t({ context: "review.import.replaceExisting", message: "Replace existing main CV" }),
				variant: "danger",
			});
			setBusy(false);
			if (approved && !currentSignal.aborted)
				await confirm(
					{ kind: "replace", resumeId: id, expectedUpdatedAt: target.updatedAt.toISOString() },
					baseCvLimit.saveCareer,
				);
		} catch {
			setError(
				t({ context: "documents.baseCvLimit.loadExisting", message: "Could not load your existing CV. Try again." }),
			);
			setBusy(false);
		}
	};
	const reuse = async () => {
		const currentSignal = signal ? AbortSignal.any([signal, lifetime.current.signal]) : lifetime.current.signal;
		setBusy(true);
		setError(null);
		try {
			const master = await client.career.master.read({}, { signal: currentSignal });
			currentSignal.throwIfAborted();
			revision.current = master.profileRevision;
			setData((current) => reuseConfirmedFacts(current, master.facts));
			setReused(master.facts.filter((f) => f.confirmation === "confirmed"));
			const accepted: Record<string, string> = {};
			for (const saved of master.facts)
				if (saved.confirmation === "confirmed" && saved.structured)
					accepted[keyOf(saved.structured)] = JSON.stringify(saved.structured.value);
			setConfirmed((current) => ({ ...current, ...accepted }));
		} catch (error) {
			if (currentSignal.aborted) return;
			setError(
				getOrpcErrorMessage(error, { fallback: t`Could not load career information. Your review is still here.` }),
			);
		} finally {
			if (!currentSignal.aborted) setBusy(false);
		}
	};
	const reconcile = async () => {
		const currentSignal = signal ? AbortSignal.any([signal, lifetime.current.signal]) : lifetime.current.signal;
		setBusy(true);
		setError(null);
		try {
			const master = await client.career.master.read({}, { signal: currentSignal });
			currentSignal.throwIfAborted();
			const unchanged = master.facts.filter(
				(saved) =>
					saved.confirmation === "confirmed" &&
					saved.structured &&
					reused.some(
						(previous) =>
							previous.id === saved.id && JSON.stringify(previous.structured) === JSON.stringify(saved.structured),
					),
			);
			setConfirmed((current) => {
				const next = { ...current };
				for (const previous of reused)
					if (previous.structured && !unchanged.some((saved) => saved.id === previous.id))
						delete next[keyOf(previous.structured)];
				return next;
			});
			setChangedMasterFacts(
				reused.filter((old) => !unchanged.some((saved) => saved.id === old.id)).map((old) => old.id),
			);
			// Keep prior values as the CV-only boundary; only unchanged facts receive fresh link revisions.
			setReused((previous) => previous.map((old) => unchanged.find((saved) => saved.id === old.id) ?? old));
			revision.current = master.profileRevision;
			confirmationFlow.current = crypto.randomUUID();
			setNeedsReconciliation(false);
		} catch (error) {
			if (!currentSignal.aborted)
				setError(
					getOrpcErrorMessage(error, { fallback: t`Could not load career information. Your review is still here.` }),
				);
		} finally {
			if (!currentSignal.aborted) setBusy(false);
		}
	};
	const sections = [...BUILTIN_SECTION_TYPES, ...data.customSections.map((section) => section.id)]
		.map((id) => resolveSection(data, id))
		.filter((section) => section !== null)
		.filter((section) => getEntries(data, section).length > 0);
	const groups = ["basics", ...(data.summary.content ? ["summary"] : []), ...sections.map((section) => section.id)];
	const selected = groups.includes(active) ? active : "basics";
	const fingerprint = (id: string) => {
		const section = resolveSection(data, id);
		return JSON.stringify(
			id === "basics" ? data.basics : id === "summary" ? data.summary : section ? getEntries(data, section) : [],
		);
	};
	const entryKey = (section: string, id: string) => `${section}:${id}`;
	const issueSection = (issue: ImportReviewIssue) =>
		issue.section ?? (["position", "company", "dates", "description"].includes(issue.field) ? "experience" : "basics");
	const issueEntryIndex = (issue: ImportReviewIssue) => {
		if (issue.entryIndex !== undefined) return issue.entryIndex;
		return initial.sections.experience.items.findIndex((entry) => {
			const value = (entry as unknown as Record<string, unknown>)[issue.field];
			return (
				typeof value === "string" &&
				value.trim().length > 0 &&
				(issue.source.includes(value) || value.includes(issue.source))
			);
		});
	};
	const isReviewed = (id: string) => {
		if (id === "basics" || id === "summary") return reviewed[id] === fingerprint(id);
		const section = resolveSection(data, id);
		return (
			!!section &&
			getEntries(data, section).every((entry) => reviewed[entryKey(id, entry.id)] === JSON.stringify(entry))
		);
	};
	const resolveUncertainty = (section: string, entryId: string, field: string) => {
		const entryIndex =
			section === "experience" ? initial.sections.experience.items.findIndex((entry) => entry.id === entryId) : -1;
		setResolvedIssues((current) => {
			const next = { ...current };
			issues?.forEach((issue, index) => {
				if (
					issue.field === field &&
					issueSection(issue) === section &&
					(section !== "experience" || issueEntryIndex(issue) === entryIndex)
				)
					next[index] = true;
			});
			return next;
		});
	};
	const focusNextReviewItem = () => {
		requestAnimationFrame(() => {
			const panel = document.getElementById(`${panelId}-information`);
			if (!panel) return;
			const fields = panel.querySelectorAll<HTMLElement>(
				"[data-uncertain] input, [data-uncertain] textarea, [data-uncertain] button",
			);
			const attention = Array.from(fields).find(
				(element) =>
					!element.closest("[hidden]") && !element.matches(":disabled") && element.checkVisibility?.() !== false,
			);
			const sectionApproval = panel.querySelector<HTMLElement>("[data-confirm-section]:not(:disabled)");
			const nextSection = panel
				.closest("fieldset")
				?.querySelector<HTMLElement>("[data-review-section-pending]:not([aria-selected=true])");
			const disclosure = panel.querySelector<HTMLElement>("[aria-expanded='false']");
			(attention ?? sectionApproval ?? nextSection ?? disclosure)?.focus({ preventScroll: true });
		});
	};
	const confirmField = (section: string, entryId: string, field: string) => {
		resolveUncertainty(section, entryId, field);
		if (section === "basics") {
			const value = data.basics[field as keyof ResumeData["basics"]];
			setReviewed((current) => ({ ...current, [`basics-field:${field}`]: JSON.stringify(value) }));
		}
		focusNextReviewItem();
		confirmFacts(
			candidates.filter((fact) => fact.section === section && fact.entityId === entryId && fact.field === field),
		);
	};
	const uncertain = (field: string, _value: unknown, section = "basics", entryId = "") =>
		issues?.some(
			(issue, index) =>
				!resolvedIssues[index] &&
				issueSection(issue) === section &&
				(section !== "experience" ||
					issueEntryIndex(issue) === initial.sections.experience.items.findIndex((entry) => entry.id === entryId)) &&
				issue.field === field,
		) ?? false;
	const aiUncertain = (section: string, entry: { id: string }, field?: string) => {
		const key = entryKey(section, entry.id);
		if (!aiReview || reviewed[key] === JSON.stringify(entry)) return false;
		return (
			aiReview.appliedChanges?.some(
				(change) => change.section === section && change.entryId === entry.id && (!field || change.field === field),
			) ||
			aiReview.earlierFieldKeys?.some((earlier) =>
				field ? earlier === `${key}:${field}` : earlier.startsWith(`${key}:`),
			) ||
			false
		);
	};
	const missing = (value: unknown) => typeof value !== "string" || !value.trim();
	const entryUncertain = (section: string, entry: { id: string }) => {
		const resolved = resolveSection(data, section);
		const required = resolved && getPrimaryField(resolved.type);
		const fields = entry as unknown as Record<string, unknown>;
		return (
			(!!required && missing(fields[required])) ||
			aiUncertain(section, entry) ||
			Object.entries(fields).some(([field, value]) => uncertain(field, value, section, entry.id)) ||
			(resolved?.type === "experience" && missing(fields.position))
		);
	};
	const accept = (ids: string[], safeOnly = false) => {
		const next = { ...reviewed };
		const accepted: typeof candidates = [];
		for (const id of ids) {
			if (safeOnly && (partial || unreviewedPdfPages.length)) continue;
			if (documentReview && openIssues.some(({ issue }) => issueSection(issue) === id) && !safeOnly) continue;
			if (id === "basics" || id === "summary") {
				if (
					safeOnly &&
					id === "basics" &&
					(missing(data.basics.name) || Object.entries(data.basics).some(([field, value]) => uncertain(field, value)))
				)
					continue;
				next[id] = fingerprint(id);
				continue;
			}
			const section = sections.find((section) => section.id === id);
			if (!section) continue;
			for (const entry of getEntries(data, section)) {
				if (safeOnly && entryUncertain(id, entry)) continue;
				next[entryKey(id, entry.id)] = JSON.stringify(entry);
				accepted.push(...candidates.filter((fact) => fact.section === id && fact.entityId === entry.id));
			}
		}
		setReviewed(next);
		confirmFacts(accepted);
	};
	const acceptEntry = (section: string, entry: { id: string }) => {
		if (documentReview && unresolvedEntry(section, entry.id)) return;
		setReviewed((current) => ({ ...current, [entryKey(section, entry.id)]: JSON.stringify(entry) }));
		confirmFacts(candidates.filter((fact) => fact.section === section && fact.entityId === entry.id));
	};
	const reviewedCount = groups.filter(isReviewed).length;
	const total = groups.length;
	const documentReview = Boolean(wordSource || partial || pages?.length);
	const unreviewedPdfPages = wordSource ? [] : (flaggedPages ?? []).filter((page) => !reviewedPdfPages.includes(page));
	const openIssues = (issues ?? []).flatMap((issue, index) => {
		if (resolvedIssues[index]) return [];
		const section = issueSection(issue);
		if (!documentReview && isReviewed(section)) return [];
		const entryId =
			section === "experience" ? initial.sections.experience.items[issueEntryIndex(issue)]?.id : undefined;
		const entry = entryId ? data.sections.experience.items.find((item) => item.id === entryId) : undefined;
		if (entryId && !entry) return [];
		const fields: Partial<Record<ImportReviewIssue["field"], unknown>> | undefined =
			section === "basics" ? data.basics : entry;
		const value = displayValue(issue.field, fields?.[issue.field], data).trim();
		return [{ issue, index, value }];
	});
	const unresolvedEntry = (section: string, entryId: string) =>
		openIssues.some(
			({ issue }) =>
				issueSection(issue) === section && initial.sections.experience.items[issueEntryIndex(issue)]?.id === entryId,
		);
	const reviewRequired =
		documentReview && (reviewedCount < total || unreviewedPdfPages.length > 0 || openIssues.length > 0);
	const discard = async () => {
		if (
			await ask(t({ context: "review.import.discardTitle", message: "Discard import draft?" }), {
				description: t({
					context: "review.import.discardDescription",
					message: "The original file and your review edits will be removed from this device.",
				}),
				confirmText: t({ context: "review.import.discardDraft", message: "Discard draft" }),
				variant: "danger",
			})
		)
			onDiscard?.();
	};
	const uiLabels = useUiLabels();
	const selectedSection = sections.find((section) => section.id === selected);
	const nextEntry =
		reviewRequired && selectedSection
			? getEntries(data, selectedSection).find(
					(entry) =>
						reviewed[entryKey(selected, entry.id)] !== JSON.stringify(entry) &&
						(!documentReview || !unresolvedEntry(selected, entry.id)),
				)
			: undefined;
	const confirmSectionDisabled =
		isReviewed(selected) || (documentReview && openIssues.some(({ issue }) => issueSection(issue) === selected));
	const savingCareer = (submittedFacts ?? acceptedCandidates.length) > 0;
	const hasOpenIssues = openIssues.length > 0;
	const itemsLeft = total - reviewedCount + unreviewedPdfPages.length + openIssues.length;
	const blockersId = `${panelId}-save-blockers`;
	const editField = (issue: ImportReviewIssue | undefined, stage: boolean) => {
		const field = issue?.field ?? "name";
		const section = issue ? issueSection(issue) : "basics";
		const entryIndex = issue && section === "experience" ? issueEntryIndex(issue) : -1;
		const entryId = entryIndex >= 0 ? initial.sections.experience.items[entryIndex]?.id : undefined;
		setActive(section);
		const entry = data.sections.experience.items.find((item) => item.id === entryId);
		setFieldEdit(stage && entry ? { entry, changed: [] } : null);
		setEditing(entryId ? entryKey(section, entryId) : null);
		setView("information");
		requestAnimationFrame(() => {
			const entrySelector = entryId ? `[data-import-entry="${entryId}"] ` : "";
			const target = document.querySelector<HTMLElement>(
				`${entrySelector}[data-entry-field="${field}"], ${entrySelector}[data-import-field="${field}"]`,
			);
			if (!target) return;
			target.scrollIntoView({ block: "center" });
			const input = target.matches("input, textarea, button, select")
				? target
				: target.querySelector<HTMLElement>(
						'[contenteditable="true"], input:not([disabled]), textarea:not([disabled]), button:not([disabled]), select:not([disabled])',
					);
			input?.focus({ preventScroll: true });
		});
	};
	const reviewFirstIssue = () => editField(openIssues[0]?.issue, documentReview);
	const showSource = (page: number | undefined, issue?: ImportReviewIssue) => {
		if (page !== undefined) setSourcePage(page);
		setView("source");
		setSourceJump({ page, issue });
	};
	const sectionTitle = (id: string) =>
		id === "basics"
			? t`Basic information`
			: data.customSections.find((section) => section.id === id)?.title ||
				getSectionTitle(resolveSection(data, id)?.type ?? "summary");
	const sourceFor = (section: string, id: string, field: string) => {
		const original =
			section === "basics"
				? initial.basics
				: section === "summary"
					? initial.summary
					: getEntries(
							initial,
							resolveSection(initial, section) ?? { id: section, kind: "builtin", type: "experience" },
						).find((entry) => entry.id === id);
		const value = original && (original as unknown as Record<string, unknown>)[field];
		const text =
			typeof value === "string"
				? value.replace(/<[^>]*>/g, " ").trim()
				: value && typeof value === "object" && "raw" in value && typeof value.raw === "string"
					? value.raw
					: "";
		return text && !wordSource ? uniqueSourcePage(text, pages) : undefined;
	};
	const sourceTag = (page: number | undefined) =>
		page ? (
			<Button variant="metadata-link" size="link-touch" onClick={() => showSource(page)}>
				<Trans>PDF page {page}</Trans>
			</Button>
		) : null;
	return (
		<StickyActions
			docked
			hint={
				<>
					{error && (
						<Alert variant="error" density="compact">
							<Icon name="warning-circle" />
							<AlertTitle>
								<Trans>Something went wrong</Trans>
							</AlertTitle>
							<AlertDescription>
								<p>{error}</p>
							</AlertDescription>
							<AlertActions>
								<Button
									variant="secondary"
									ref={recoveryButton}
									disabled={busy || closing}
									onClick={() => (needsReconciliation ? void reconcile() : void confirm())}
								>
									{needsReconciliation ? (
										<Trans>Refresh career information for review</Trans>
									) : (
										<Trans>Try again</Trans>
									)}
								</Button>
							</AlertActions>
						</Alert>
					)}
					{reviewRequired && (
						<ul id={blockersId} aria-live="polite" className="type-meta text-ink-2">
							{reviewedCount < total && (
								<li>
									<Trans context="review.import.pendingSections">Review the remaining sections.</Trans>
								</li>
							)}
							{hasOpenIssues && (
								<li>
									<Trans context="review.import.pendingFields">Resolve the highlighted fields.</Trans>
								</li>
							)}
							{unreviewedPdfPages.length > 0 && (
								<li>
									<Trans context="review.import.pendingPages">Confirm the flagged PDF pages.</Trans>
								</li>
							)}
						</ul>
					)}
				</>
			}
			actions={
				<>
					<Button
						loading={busy}
						variant={reviewRequired ? "secondary" : "primary"}
						disabled={closing || !!baseCvLimit || needsReconciliation || reviewRequired}
						aria-describedby={reviewRequired ? blockersId : undefined}
						onClick={() => void confirm()}
					>
						{savingCareer ? (
							<Trans context="review.import.saveAndContinue">Create CV and save career information</Trans>
						) : (
							<Trans context="review.import.createOnly">Create CV only</Trans>
						)}
					</Button>
					{documentReview && !reviewRequired && !submitted && savingCareer && (
						<Button
							variant="secondary"
							disabled={busy || closing || !!baseCvLimit || needsReconciliation}
							onClick={() => void confirm(undefined, false)}
						>
							<Trans context="review.import.createOnly">Create CV only</Trans>
						</Button>
					)}
				</>
			}
		>
			<header className="grid gap-2">
				<div className="flex items-start justify-between gap-2">
					<h1 className="type-title-s">
						<Trans context="review.import.title">Review imported information</Trans>
					</h1>
					<DropdownMenu
						onOpenChangeComplete={(open) => {
							if (open) return;
							// Restore focus to the menu trigger before another overlay opens.
							const action = afterActionsClose.current;
							afterActionsClose.current = null;
							action?.();
						}}
					>
						<DropdownMenuTrigger
							render={
								<Button ref={actionsTrigger} variant="control" size="toolbar" aria-label={uiLabels.moreActions} />
							}
						>
							<Icon name="dots-three" />
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuItem disabled={busy || closing} onClick={onBack}>
								<Trans context="review.import.leaveDraft">Leave and resume later</Trans>
							</DropdownMenuItem>
							{pages && (
								<DropdownMenuItem
									disabled={busy || closing || submitted}
									onClick={() => {
										afterActionsClose.current = () => setAssistanceOpen(true);
									}}
								>
									<Trans context="review.import.help.expand">Open text assistance</Trans>
								</DropdownMenuItem>
							)}
							{onDiscard && (
								<>
									<DropdownMenuSeparator />
									<DropdownMenuItem
										variant="destructive"
										disabled={busy || closing}
										onClick={() => {
											afterActionsClose.current = () => void discard();
										}}
									>
										<Trans context="review.import.discardDraft">Discard draft</Trans>
									</DropdownMenuItem>
								</>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
				<p role="status" aria-label={t`Review progress`} className="type-label">
					{plural(itemsLeft, { one: "# item left", other: "# items left" })}
				</p>
			</header>
			{partial && (
				<Alert variant="warn">
					<Icon name="warning-circle" />
					<AlertTitle>
						<Trans context="review.import.title">Review imported information</Trans>
					</AlertTitle>
					<AlertDescription>
						<Trans>
							Only part of this file could be read. Review every section and add missing information before saving.
						</Trans>
					</AlertDescription>
					<AlertActions>
						<Button
							variant="secondary"
							onClick={() => {
								reviewFirstIssue();
							}}
						>
							<Trans>Review now</Trans>
						</Button>
					</AlertActions>
				</Alert>
			)}
			<fieldset disabled={busy || closing || submitted} className="grid min-w-0 gap-4">
				<Tabs
					value={selected}
					onValueChange={(id) => {
						setActive(String(id));
						setView("information");
					}}
					className="min-w-0"
				>
					<TabsList aria-label={t`Review sections`} variant="track" size="toolbar" layout="wrap">
						{groups.map((id) => (
							<TabsTrigger
								key={id}
								id={`${panelId}-section-${id}`}
								aria-controls={`${panelId}-information`}
								onClick={() => setView("information")}
								value={id}
								data-review-section-pending={!isReviewed(id) ? "" : undefined}
							>
								{isReviewed(id) && <Icon name="check-circle" />}
								{sectionTitle(id)}
							</TabsTrigger>
						))}
					</TabsList>
				</Tabs>
				{pages && (
					<fieldset disabled={busy || closing || submitted} className="min-w-0">
						<ImportAssistance
							open={assistanceOpen}
							onOpenChange={setAssistanceOpen}
							returnFocus={actionsTrigger}
							state={{
								...createReviewState(data, flowId),
								data,
								confirmed,
								reviewed,
								active,
								reused,
								aiReview,
								needsReconciliation,
								changedMasterFacts,
							}}
							flowId={flowId}
							pages={pages}
							sourceKind={wordSource ? "docx" : "pdf"}
							onSourcePage={setSourcePage}
							partial={partial ?? false}
							onChange={(next) => {
								if (busy || closing || submitted) return;
								setData(next.data);
								setConfirmed(next.confirmed);
								setReviewed(next.reviewed);
								setAiReview(next.aiReview);
								confirmationFlow.current = next.confirmationFlow;
								submission.current = next.submission;
								setSubmittedFacts(next.submission?.acceptedFacts.length ?? null);
							}}
						/>
					</fieldset>
				)}
				<Tabs value={view} onValueChange={(value) => setView(String(value))} className="lg:hidden">
					<TabsList variant="track">
						<TabsTrigger id={`${panelId}-information-tab`} aria-controls={`${panelId}-information`} value="information">
							<Trans>Extracted information</Trans>
						</TabsTrigger>
						<TabsTrigger
							id={`${panelId}-source-tab`}
							aria-controls={`${panelId}-source`}
							value="source"
							disabled={!file && !wordSource}
						>
							{wordSource ? <Trans>Word text</Trans> : <Trans>Original PDF</Trans>}
						</TabsTrigger>
					</TabsList>
				</Tabs>
				<div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
					<div
						key={selected}
						role="tabpanel"
						id={`${panelId}-information`}
						aria-labelledby={`${panelId}-section-${selected}`}
						className={cn("grid min-w-0 gap-4", view === "source" && "hidden lg:grid")}
					>
						<SectionCard>
							<SectionCardHeader>
								<h2 className="min-w-0 flex-1 type-section">{sectionTitle(selected)}</h2>
								<Button
									variant={
										isReviewed(selected)
											? "ghost"
											: reviewRequired && !confirmSectionDisabled && !nextEntry
												? "primary"
												: "secondary"
									}
									data-confirm-section=""
									onClick={() => {
										accept([selected]);
										focusNextReviewItem();
									}}
									disabled={confirmSectionDisabled}
								>
									{isReviewed(selected) ? (
										<Trans context="review.fact.status.confirmed">Confirmed</Trans>
									) : (
										<Trans>Confirm section</Trans>
									)}
								</Button>
							</SectionCardHeader>
							{selected === "basics" ? (
								<div className="grid items-start gap-3 sm:grid-cols-2">
									<OrderedReviewItems
										items={(
											[
												["name", t`Full name`],
												["headline", t`Headline`],
												["email", t`Email`],
												["phone", t`Phone`],
												["location", t`Location`],
												["website", t`Website`],
											] as const
										).map(([field, label]) => {
											const flagged =
												uncertain(field, data.basics[field]) || (field === "name" && missing(data.basics[field]));
											const confirmed =
												isReviewed("basics") ||
												reviewed[`basics-field:${field}`] === JSON.stringify(data.basics[field]);
											return { id: field, value: { field, label, flagged }, rank: flagged ? 0 : confirmed ? 2 : 1 };
										})}
										render={({ field, label, flagged }) =>
											field === "website" ? (
												<WebsiteField
													value={data.basics.website}
													onChange={(value) =>
														write((draft) => {
															draft.basics.website = value;
														})
													}
													allowInlineLink={false}
												/>
											) : (
												<div
													key={field}
													data-uncertain={flagged || undefined}
													data-import-field={field}
													tabIndex={flagged ? -1 : undefined}
													className="grid gap-1"
												>
													<TextField
														dir={field === "phone" || field === "email" ? "ltr" : "auto"}
														label={label}
														type={field === "phone" ? "tel" : field === "email" ? "email" : "text"}
														value={data.basics[field]}
														hint={
															flagged && !missing(data.basics[field]) ? (
																<span className="flex flex-wrap items-center gap-2 text-warn-text">
																	<Trans>Please confirm this information</Trans>
																	<Button variant="primary" size="sm" onClick={() => confirmField("basics", "", field)}>
																		<Trans>Confirm</Trans>
																	</Button>
																</span>
															) : (
																sourceTag(sourceFor("basics", "", field))
															)
														}
														onChange={(value) =>
															write((draft) => {
																resolveUncertainty("basics", "", field);
																draft.basics[field] = value;
															})
														}
													/>
												</div>
											)
										}
									/>
								</div>
							) : selected === "summary" ? (
								<OrderedReviewItems
									key="summary"
									items={[{ id: "summary", value: data.summary.content, rank: isReviewed("summary") ? 2 : 1 }]}
									render={(content) => (
										<RichTextEditor
											label={t`Summary`}
											value={content}
											onChange={(value) =>
												write((draft) => {
													draft.summary.content = value;
												})
											}
										/>
									)}
								/>
							) : (
								sections
									.filter((section) => section.id === selected)
									.map((section) => (
										<div key={section.id} className="grid gap-4">
											<OrderedReviewItems
												items={getEntries(data, section).map((entry) => ({
													id: entry.id,
													value: entry,
													rank: entryUncertain(section.id, entry)
														? 0
														: reviewed[entryKey(section.id, entry.id)] === JSON.stringify(entry)
															? 2
															: 1,
												}))}
												render={(entry) => {
													const id = entryKey(section.id, entry.id);
													const title = describeEntry(section.type, entry).title || t`Untitled entry`;
													const required = getPrimaryField(section.type);
													const values = Object.entries(entry).filter(
														([field, value]) =>
															!["id", "hidden", "icon", "iconColor", "level"].includes(field) &&
															(field !== "period" || !("dates" in entry && displayValue("dates", entry.dates, data))) &&
															(uncertain(field, value, section.id, entry.id) ||
																aiUncertain(section.id, entry, field) ||
																(typeof value === "string"
																	? !!value.trim()
																	: typeof value === "object" && value !== null)),
													);
													if (required && !values.some(([field]) => field === required)) values.unshift([required, ""]);
													if (section.type === "experience" && !values.some(([field]) => field === "position"))
														values.unshift(["position", ""]);
													for (const { issue } of openIssues) {
														if (
															issueSection(issue) === section.id &&
															initial.sections.experience.items[issueEntryIndex(issue)]?.id === entry.id &&
															!values.some(([field]) => field === issue.field)
														)
															values.push([issue.field, ""]);
													}
													const staged = fieldEdit?.entry.id === entry.id ? fieldEdit : null;
													return (
														<SectionCardRow
															key={entry.id}
															aria-label={title}
															data-import-entry={entry.id}
															className="grid gap-3"
														>
															<SectionCardHeader>
																<h3 className="min-w-0 flex-1 type-label wrap-anywhere" dir="auto">
																	{title}
																</h3>
																<div className="flex shrink-0 items-center gap-2">
																	<Button
																		variant="ghost"
																		onClick={() => {
																			setFieldEdit(null);
																			setEditing(editing === id ? null : id);
																		}}
																	>
																		<Icon name="pencil-simple" />
																		<Trans>Edit</Trans>
																	</Button>
																	<Button
																		variant="danger-soft"
																		onClick={() =>
																			write((draft) => {
																				const entries = getEntries(draft, section);
																				entries.splice(
																					entries.findIndex((item) => item.id === entry.id),
																					1,
																				);
																			})
																		}
																	>
																		<Icon name="trash" />
																		<Trans>Remove</Trans>
																	</Button>
																</div>
															</SectionCardHeader>
															{editing === id ? (
																<div className="grid gap-3 sm:grid-cols-2">
																	{issues
																		?.map((issue, index) => ({ issue, index }))
																		.filter(
																			({ issue, index }) =>
																				!resolvedIssues[index] &&
																				issueSection(issue) === section.id &&
																				issueEntryIndex(issue) ===
																					initial.sections.experience.items.findIndex((item) => item.id === entry.id) &&
																				values.some(
																					([field, value]) =>
																						field === issue.field && displayValue(field, value, data).trim(),
																				),
																		)
																		.map(({ issue, index }) => (
																			<div
																				key={index}
																				className="col-span-full flex flex-wrap items-center gap-2 rounded-md bg-warn-soft p-3 text-warn-text"
																			>
																				<span className="type-meta">
																					<Trans>Please confirm this information</Trans>
																				</span>
																				<Button
																					variant="primary"
																					size="sm"
																					onClick={() => confirmField(section.id, entry.id, issue.field)}
																				>
																					<Trans>Confirm</Trans>
																				</Button>
																			</div>
																		))}
																	<EntryFields
																		type={section.type}
																		entry={staged?.entry ?? entry}
																		page={{ locale: data.metadata.page.locale }}
																		write={(_field, mutate) => {
																			if (staged) {
																				setFieldEdit(
																					(current) =>
																						current && {
																							entry: produce(current.entry, (item) =>
																								mutate(item as unknown as Record<string, unknown>),
																							),
																							changed: [...new Set([...current.changed, _field])],
																						},
																				);
																				return;
																			}
																			resolveUncertainty(section.id, entry.id, _field);
																			write((draft) => {
																				const item = getEntries(draft, section).find((item) => item.id === entry.id);
																				if (item) mutate(item as unknown as Record<string, unknown>);
																			});
																		}}
																	/>
																	{staged && (
																		<div
																			role="group"
																			aria-label={t({ context: "review.import.editField", message: "Edit field" })}
																			className="col-span-full flex flex-wrap justify-end gap-2"
																		>
																			<Button
																				variant="secondary"
																				onClick={() => {
																					setFieldEdit(null);
																					setEditing(null);
																				}}
																			>
																				<Trans>Cancel</Trans>
																			</Button>
																			<Button
																				disabled={!staged.changed.length}
																				onClick={() => {
																					write((draft) => {
																						const entries = getEntries(draft, section);
																						const index = entries.findIndex((item) => item.id === entry.id);
																						if (index >= 0) entries[index] = staged.entry;
																					});
																					for (const field of staged.changed)
																						resolveUncertainty(section.id, entry.id, field);
																					setFieldEdit(null);
																					setEditing(null);
																				}}
																			>
																				<Trans context="review.import.saveField">Save field changes</Trans>
																			</Button>
																		</div>
																	)}
																</div>
															) : (
																<div className="grid gap-3">
																	<OrderedReviewItems
																		items={values.flatMap(([field, value]) => {
																			const display = displayValue(field, value, data);
																			const suggested = aiUncertain(section.id, entry, field);
																			const parserFlagged =
																				uncertain(field, value, section.id, entry.id) ||
																				((field === required ||
																					(section.type === "experience" && field === "position")) &&
																					missing(value));
																			const flagged = parserFlagged || suggested;
																			if (!display && !flagged) return [];
																			const confirmedField =
																				reviewed[id] !== JSON.stringify(entry) &&
																				acceptedCandidates.some(
																					(fact) =>
																						fact.section === section.id &&
																						fact.entityId === entry.id &&
																						fact.field === field,
																				);
																			return [
																				{
																					id: field,
																					value: { field, value, display, flagged, parserFlagged, suggested },
																					rank: flagged ? 0 : confirmedField ? 2 : 1,
																				},
																			];
																		})}
																		render={({ field, value, display, flagged, parserFlagged, suggested }) => {
																			const hasValue = Boolean(display.trim());
																			return (
																				<div
																					key={field}
																					data-uncertain={flagged || undefined}
																					data-import-field={field}
																					tabIndex={flagged ? -1 : undefined}
																					className={cn(
																						"grid gap-1",
																						flagged && "rounded-md bg-warn-soft p-3 text-warn-text",
																					)}
																				>
																					<dl className="grid gap-1">
																						<dt className="type-meta">{fieldLabel(field)}</dt>
																						<dd className="type-body wrap-anywhere text-content-start" dir="auto">
																							{display &&
																							typeof value === "string" &&
																							(field === "description" || field === "content") ? (
																								<RichText
																									html={value}
																									className="space-y-1 field-content-direction"
																									links={false}
																								/>
																							) : (
																								display || <Trans>Missing information</Trans>
																							)}
																						</dd>
																					</dl>
																					{suggested && (
																						<p className="type-meta">{copy("review.import.aiUncertain")}</p>
																					)}
																					{parserFlagged && (hasValue || documentReview) && (
																						<div className="type-meta flex flex-wrap items-center gap-2">
																							{hasValue && <Trans>Please confirm this information</Trans>}
																							{documentReview && (
																								<Button
																									variant="secondary"
																									onClick={() =>
																										editField(
																											openIssues.find(
																												({ issue }) =>
																													issue.field === field &&
																													initial.sections.experience.items[issueEntryIndex(issue)]
																														?.id === entry.id,
																											)?.issue ??
																												(field === "position"
																													? {
																															field,
																															source: "",
																															section: "experience",
																															entryIndex: initial.sections.experience.items.findIndex(
																																(item) => item.id === entry.id,
																															),
																														}
																													: undefined),
																											true,
																										)
																									}
																								>
																									<Trans context="review.import.editField">Edit field</Trans>
																								</Button>
																							)}
																							{hasValue && (
																								<Button
																									variant="primary"
																									size="sm"
																									onClick={() => confirmField(section.id, entry.id, field)}
																								>
																									<Trans>Confirm</Trans>
																								</Button>
																							)}
																						</div>
																					)}
																					{sourceTag(sourceFor(section.id, entry.id, field))}
																				</div>
																			);
																		}}
																	/>
																</div>
															)}
															<Button
																variant={
																	reviewed[id] === JSON.stringify(entry)
																		? "ghost"
																		: nextEntry?.id === entry.id
																			? "primary"
																			: "secondary"
																}
																onClick={() => {
																	acceptEntry(section.id, entry);
																	focusNextReviewItem();
																}}
																disabled={documentReview && unresolvedEntry(section.id, entry.id)}
															>
																{reviewed[id] === JSON.stringify(entry) ? (
																	<Trans context="review.fact.status.confirmed">Confirmed</Trans>
																) : (
																	<Trans>Confirm entry</Trans>
																)}
															</Button>
														</SectionCardRow>
													);
												}}
											/>
										</div>
									))
							)}
						</SectionCard>
						<div className="grid justify-items-start gap-2">
							<Button
								variant="secondary"
								disabled={partial || unreviewedPdfPages.length > 0 || reviewedCount === total}
								onClick={() => accept(groups, true)}
							>
								<Trans>Confirm all remaining</Trans>
							</Button>
							<p className="type-meta text-ink-3">
								<Trans>Highlighted information needs a separate review.</Trans>
							</p>
						</div>
						<div className="flex flex-wrap gap-2">
							{(["experience", "education", "skills", "languages", "certifications"] as const).map((type) => (
								<Button
									key={type}
									variant="secondary-accent"
									onClick={() => {
										let id: string | null = null;
										write((draft) => {
											id = addBuiltinSection(draft, type);
										});
										setActive(type);
										setEditing(`${type}:${id}`);
									}}
								>
									<Icon name="plus" />
									{getSectionTitle(type)}
								</Button>
							))}
						</div>
						{undoData && (
							<Button
								variant="ghost"
								onClick={() => {
									setData(undoData);
									setUndoData(null);
								}}
							>
								<Icon name="arrow-counter-clockwise" />
								<Trans>Undo</Trans>
							</Button>
						)}
						<Button variant="secondary" disabled={reused.length > 0} onClick={() => void reuse()}>
							<Trans>Use confirmed career information</Trans>
						</Button>
					</div>
					<div className="grid min-w-0 gap-4 lg:sticky lg:top-4">
						{(file || wordSource) && (
							<div
								ref={sourcePanel}
								role="tabpanel"
								id={`${panelId}-source`}
								aria-labelledby={`${panelId}-source-tab`}
								className={cn("min-w-0", view !== "source" && "hidden lg:block")}
							>
								{docxSourceText !== undefined ? (
									<SourcePreview
										kind="docx"
										fileName={sourceName ?? file?.name ?? ""}
										text={docxSourceText}
										issue={sourceJump?.issue}
									/>
								) : (
									file && (
										<SourcePreview
											kind="pdf"
											file={file}
											page={sourcePage}
											onPage={setSourcePage}
											highlighted={sourceJump?.page === sourcePage}
											onConfirmPage={
												unreviewedPdfPages.includes(sourcePage)
													? () => setReviewedPdfPages((reviewed) => [...reviewed, sourcePage])
													: undefined
											}
										/>
									)
								)}
							</div>
						)}
						<p className="type-body text-ink-2">
							{wordSource ? (
								<Trans>
									Review each section beside the original Word text. Highlighted information needs checking.
								</Trans>
							) : (
								<Trans context="review.import.subtitle">
									Review each section beside the original PDF. Highlighted information needs checking.
								</Trans>
							)}
						</p>
						{sourceName && (
							<p className="type-meta wrap-anywhere text-ink-3" dir="auto">
								{sourceName}
							</p>
						)}

						{(hasOpenIssues || unreviewedPdfPages.length > 0) && (
							<Alert variant="warn">
								<Icon name="warning-circle" />
								<AlertTitle>
									<Trans context="review.import.title">Review imported information</Trans>
								</AlertTitle>
								<AlertDescription>
									{wordSource ? (
										<Trans>Compare the highlighted fields with the original Word text.</Trans>
									) : (
										documentReview && (
											<Trans context="review.import.compareOriginal">
												Compare the highlighted fields with the original PDF.
											</Trans>
										)
									)}
									{hasOpenIssues && (
										<ul className="grid gap-2">
											{openIssues.map(({ issue, index, value }) => {
												const page = wordSource
													? undefined
													: (issue.sourcePage ?? (issue.source ? uniqueSourcePage(issue.source, pages) : undefined));
												return (
													<li key={index} className="flex flex-wrap items-center gap-2">
														<span>
															{fieldLabel(issue.field)}:{" "}
															<span dir="auto">{value || <Trans>Missing information</Trans>}</span>
														</span>
														<Button variant="secondary" onClick={() => editField(issue, true)}>
															<Trans context="review.import.editField">Edit field</Trans>
														</Button>
														{(wordSource || (file && page)) && (
															<Button variant="secondary" onClick={() => showSource(page, issue)}>
																{wordSource ? (
																	<Trans>View original Word document</Trans>
																) : (
																	<Trans context="review.import.viewOriginal">View original PDF</Trans>
																)}
															</Button>
														)}
													</li>
												);
											})}
										</ul>
									)}
									{unreviewedPdfPages.map((page) => (
										<div key={page} className="flex flex-wrap items-center gap-2">
											<Trans context="review.import.checkPage">Check the information from PDF page {page}.</Trans>
											<Button variant="secondary" onClick={() => showSource(page)}>
												<Trans context="review.import.viewOriginal">View original PDF</Trans>
											</Button>
										</div>
									))}
								</AlertDescription>
								{!documentReview && (
									<AlertActions>
										<Button
											variant="secondary"
											onClick={() => {
												reviewFirstIssue();
											}}
										>
											<Trans>Review now</Trans>
										</Button>
									</AlertActions>
								)}
							</Alert>
						)}

						{!documentReview && (
							<p className="type-meta text-ink-3">
								<Trans>
									Confirm an entry or section to add its supported facts to your career information. Unreviewed
									information stays in this CV only.
								</Trans>
							</p>
						)}
						{reused.length > 0 && (
							<p className="type-meta text-ink-3">
								<Trans>Changes to reused facts stay in this CV. Update your career information separately.</Trans>
							</p>
						)}
					</div>
				</div>
			</fieldset>
			{!!baseCvLimit && (
				<BaseCvLimitNotice
					error={baseCvLimit.error}
					busy={busy || closing}
					replaceDisabled={needsReconciliation || reviewRequired}
					description={
						<Trans context="review.import.baseCvLimit">
							Your plan includes 1 main CV. Replace your existing main CV, save only confirmed facts to Career
							information, or open your existing CV. Your review is kept.
						</Trans>
					}
					onReplace={(id) => void replace(id)}
					onOpen={(id) => {
						void (async () => {
							await onCheckpoint?.(snapshot());
							onOpenExisting?.(id);
						})().catch(() => setError(t`Could not keep this review on this device. Try again.`));
					}}
				>
					<Button
						variant="secondary"
						disabled={
							busy ||
							closing ||
							needsReconciliation ||
							acceptedCandidates.length === 0 ||
							factsSaved ||
							(partial && reviewedCount < total)
						}
						onClick={() => void confirm({ kind: "career" })}
					>
						<Trans context="review.import.saveFactsOnly">Save confirmed facts only</Trans>
					</Button>
				</BaseCvLimitNotice>
			)}
			{factsSaved && (
				<p role="status" className="type-body text-ink-2">
					<Trans context="review.import.factsSaved">
						Confirmed facts saved to Career information. Your existing CV and import review are kept.
					</Trans>
				</p>
			)}
		</StickyActions>
	);
}

function displayValue(field: string, value: unknown, data: ResumeData): string {
	if (typeof value === "string") return value.replace(/<[^>]*>/g, " ");
	if (field === "dates" && value && typeof value === "object")
		return formatResumeDates(value as Parameters<typeof formatResumeDates>[0], {
			locale: data.metadata.page.locale,
			format: data.metadata.page.dateFormat,
		});
	if (Array.isArray(value))
		return value
			.map((item) =>
				typeof item === "string"
					? item
					: Object.values(item)
							.filter((value) => typeof value === "string")
							.join(" · "),
			)
			.join(" · ");
	if (value && typeof value === "object" && "url" in value) return String(value.url);
	return "";
}
