import type { DocumentsSearch } from "./documents-page";
import type { DocumentKindFilter, DocumentSummary, documentFamilies } from "./filter";
import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { createContext, use } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { displayDocumentName } from "@reactive-resume/utils/string";
import { cn } from "@reactive-resume/utils/style";
import { isResumeCopy } from "./filter";

type Families = ReturnType<typeof documentFamilies>;

export function familyCounts(copies: number, letters: number) {
	const copyCount = String(copies);
	const letterCount = String(letters);
	return [
		copies > 0 && plural(copies, { one: `${copyCount} copy`, other: `${copyCount} copies` }),
		letters > 0 && plural(letters, { one: `${letterCount} letter`, other: `${letterCount} letters` }),
	]
		.filter(Boolean)
		.join(" · ");
}

export const DocumentFamilyContext = createContext<{
	families: Families;
	letterRoots?: ReadonlyMap<string, DocumentSummary>;
	activeFamily?: string | undefined;
	kind: DocumentKindFilter;
	openFamily: (id: string) => void;
} | null>(null);

export function CvKind({
	document,
	compact,
	families,
}: {
	document: DocumentSummary;
	compact?: boolean;
	families?: Families;
}) {
	const context = use(DocumentFamilyContext);
	const index = families ?? context?.families;
	const main = t({ context: "documents.cvKind.main", message: "Main CV" });
	const family = index?.get(document.id);
	if (document.type === "resume" && document.variantKind === "base") {
		if (context?.activeFamily) return null;
		const copies = family?.copies.length ?? 0;
		const letters = family?.letters.length ?? 0;
		if (!copies && !letters && !(compact && !index)) return null;
		const showMain = context?.kind !== "main";
		const label = [showMain ? main : null, familyCounts(copies, letters)].filter(Boolean).join(" · ");
		if (compact || !context)
			return (
				<Badge variant="neutral" title={label}>
					{label}
				</Badge>
			);
		return (
			<Button
				variant="utility"
				size="chip"
				className="relative z-10"
				title={label}
				aria-label={label}
				onClick={(event) => {
					event.stopPropagation();
					context.openFamily(document.id);
				}}
			>
				{copies > 0 && letters > 0 ? (
					<>
						<span className="@max-xs/document-card:hidden">{label}</span>
						<span className="hidden @max-xs/document-card:inline" aria-hidden="true">
							{showMain ? `${main} · ` : ""}
							{copies + letters}
						</span>
					</>
				) : (
					label
				)}
			</Button>
		);
	}

	const letter = document.type === "letter";
	if (!letter && !isResumeCopy(document)) return null;
	const related = letter
		? [...(index?.values() ?? [])].find(({ letters }) => letters.some(({ id }) => id === document.id))
		: document.baseResumeId
			? index?.get(document.baseResumeId)
			: undefined;
	const baseResumeName = displayDocumentName(document.baseResumeName ?? related?.main.name ?? "");
	const showSource =
		!context?.activeFamily &&
		(letter || context?.kind !== "copies") &&
		Boolean(baseResumeName || !letter || document.sourceResumeId);
	const sourceId = compact ? undefined : related?.main.id;
	const reason =
		document.variantKind === "language" ? (
			<Trans context="documents.cvKind.language">In another language</Trans>
		) : !letter && !document.application ? (
			<Trans context="documents.cvKind.job">For a job</Trans>
		) : null;

	if (!showSource && !reason) return null;
	return (
		<span className={cn("min-w-0 type-metadata text-ink-2", compact ? "truncate" : "wrap-anywhere")}>
			{showSource &&
				(baseResumeName ? (
					letter ? (
						<Trans context="documents.family.letterSource">
							For <FamilyLink id={sourceId}>{baseResumeName}</FamilyLink>
						</Trans>
					) : (
						<Trans context="documents.cvKind.source">
							Copy of <FamilyLink id={sourceId}>{baseResumeName}</FamilyLink>
						</Trans>
					)
				) : !letter ? (
					<Trans context="documents.cvKind.copy">Copy</Trans>
				) : null)}
			{showSource && !related && <Trans context="documents.family.sourceUnavailable"> (main CV unavailable)</Trans>}
			{showSource && reason && " · "}
			{reason}
		</span>
	);
}

export function FamilyLink({
	id,
	children,
	compact = false,
}: {
	id?: string | undefined;
	children?: React.ReactNode;
	compact?: boolean;
}) {
	if (!id) return <bdi dir="auto">{children}</bdi>;
	return (
		<Link
			from="/dashboard/"
			to="."
			search={(previous: DocumentsSearch) => ({ ...previous, type: "all", kind: "all", family: id })}
			className={cn(
				"touch-target relative z-10 rounded-sm underline underline-offset-4 focus-visible:focus-outline",
				compact && "block min-w-0 truncate",
			)}
			onClick={(event) => event.stopPropagation()}
		>
			<bdi dir="auto">{children}</bdi>
		</Link>
	);
}

export function cvPickerLabel(document: DocumentSummary, families: Families) {
	const title = displayDocumentName(document.name);
	const name = `\u2068${title}\u2069`;
	if (document.variantKind === "base") {
		const family = families.get(document.id);
		const counts = family ? familyCounts(family.copies.length, family.letters.length) : "";
		return counts
			? `${t({ context: "documents.cvKind.pickerMain", message: `${name} · Main CV` })} · ${counts}`
			: title;
	}
	if (!isResumeCopy(document)) return title;
	const reason =
		document.variantKind === "job"
			? t({ context: "documents.cvKind.job", message: "For a job" })
			: t({ context: "documents.cvKind.language", message: "In another language" });
	if (!document.baseResumeName)
		return t({ context: "documents.cvKind.pickerCopy", message: `${name} · Copy · ${reason}` });
	const main = `\u2068${displayDocumentName(document.baseResumeName)}\u2069`;
	return t({ context: "documents.cvKind.pickerSource", message: `${name} · Copy of ${main} · ${reason}` });
}
