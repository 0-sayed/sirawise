import type { DocumentSummary } from "./filter";
import { t } from "@lingui/core/macro";
import { use } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { documentCardLayout } from "@reactive-resume/ui/components/document-card-layout";
import { Icon } from "@reactive-resume/ui/components/icon";
import { displayDocumentName } from "@reactive-resume/utils/string";
import { DocumentFamilyContext, FamilyLink } from "./cv-kind";
import { isResumeCopy } from "./filter";

type DocumentDetailsProps = { document: DocumentSummary };

/** Saved document language stays independent of the interface language. */
export function DocumentLanguage({ document, plain = false }: DocumentDetailsProps & { plain?: boolean }) {
	const locale = document.metadata?.locale;
	if (!locale) return null;
	let language: string;
	let name: string | undefined;
	try {
		language = new Intl.Locale(locale).language;
		name = new Intl.DisplayNames([locale], { type: "language" }).of(language);
	} catch {
		return null;
	}
	if (plain) return <bdi dir="auto">{name}</bdi>;
	return (
		<Badge
			variant="outline"
			aria-label={
				language === "ar"
					? t({ message: "Arabic", context: "letter.card.language" })
					: language === "en"
						? t({ message: "English", context: "letter.card.language" })
						: name
			}
		>
			{name}
		</Badge>
	);
}

export function getDocumentFact(document: DocumentSummary, main?: DocumentSummary) {
	const job = [document.application?.role, document.application?.company].filter(Boolean).join(" · ");
	if (job) return { kind: "job", name: job } as const;
	if (document.type !== "letter" && !isResumeCopy(document)) return;
	const name = document.baseResumeName ?? main?.name;
	if (name) return { kind: "source", name: displayDocumentName(name), id: main?.id } as const;
}

export function DocumentApplication({
	document,
	layout,
	hideSource,
}: DocumentDetailsProps & { layout?: "row"; hideSource?: boolean | undefined }) {
	const context = use(DocumentFamilyContext);
	const main =
		document.type === "letter"
			? context?.letterRoots?.get(document.id)
			: document.baseResumeId
				? context?.families.get(document.baseResumeId)?.main
				: undefined;
	const fact = getDocumentFact(document, main);
	if (hideSource && fact?.kind === "source") return null;
	if (!fact) return layout === "row" ? <span className="sr-only">{t`Not linked`}</span> : null;
	return (
		<>
			<span data-slot="document-application" className={documentCardLayout.fact} title={fact.name}>
				{fact.kind === "source" && <Icon name="copy" aria-hidden="true" />}
				{fact.kind === "source" ? (
					<FamilyLink id={fact.id === context?.activeFamily ? undefined : fact.id} compact>
						{fact.name}
					</FamilyLink>
				) : (
					<bdi dir="auto" className="truncate">
						{fact.name}
					</bdi>
				)}
			</span>
			{document.type === "letter" && main && fact.kind !== "source" && !hideSource && (
				<FamilyLink id={main.id} compact>
					{displayDocumentName(main.name)}
				</FamilyLink>
			)}
		</>
	);
}

export function DocumentMetadata({ document, showLanguage = true }: DocumentDetailsProps & { showLanguage?: boolean }) {
	return (
		<div data-slot="document-badges" className={documentCardLayout.metadata}>
			{showLanguage && <DocumentLanguage document={document} />}
			{document.type === "letter" && document.letterStatus && (
				<Badge variant="neutral">
					{document.letterStatus === "sent" && <Icon name="lock" size={12} />}
					{document.letterStatus === "sent" ? t({ message: "Sent", context: "letter.card.status" }) : t`Draft`}
				</Badge>
			)}
		</div>
	);
}
