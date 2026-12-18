import type { DocumentSummary } from "./filter";
import type { LibraryFolder } from "./library-layout";
import { t } from "@lingui/core/macro";
import { Button } from "@reactive-resume/ui/components/button";
import { documentCardLayout } from "@reactive-resume/ui/components/document-card-layout";
import { DropdownMenu, DropdownMenuTrigger } from "@reactive-resume/ui/components/dropdown-menu";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { displayDocumentName } from "@reactive-resume/utils/string";
import { useDocumentsCopy } from "./copy.generated";
import { familyCounts } from "./cv-kind";
import { DocumentMenuItems, useDocumentPdfMenuAction } from "./document-actions";
import { DocumentOpenLink, useOpenDocument } from "./document-open-link";
import { DocumentLanguage } from "./letter-card-content";
import { getStageColor, getStageLabel } from "@/features/applications/stages";
import { useUiLocale } from "@/features/locale/provider";
import { useVariantsCopy } from "@/features/resume/variants/copy.generated";
import { formatInterfaceDate, formatRelativeTime } from "@/libs/locale";

function moreItems(copy: ReturnType<typeof useDocumentsCopy>, copies: number, letters: number) {
	const moreCopies = copy("documents.family.moreCopies", { count: copies });
	const moreLetters = copy("documents.family.moreLetters", { count: letters });
	if (copies && letters) return copy("documents.family.moreBoth", { copies: moreCopies, letters: moreLetters });
	return copies ? moreCopies : letters ? moreLetters : undefined;
}

function letterState(letter: DocumentSummary) {
	if (letter.letterStatus === "sent") return t({ message: "Sent", context: "letter.card.status" });
	return letter.letterStatus === "draft" ? t`Draft` : undefined;
}

export function FolderTab({ folder, name, onOpen }: { folder: LibraryFolder; name: string; onOpen: () => void }) {
	const copy = useDocumentsCopy();
	const counts = familyCounts(folder.copyCount, folder.letterCount);
	return (
		<Button
			variant="primary"
			size="toolbar"
			className={documentCardLayout.folderTab}
			onClick={onOpen}
			aria-label={copy("documents.family.open", { name, counts })}
		>
			<span aria-hidden="true" className={documentCardLayout.folderTabLead}>
				<Icon name="file-text" />
			</span>
			{folder.copyCount > 0 && (
				<span aria-hidden="true">
					<Icon name="copy" /> {folder.copyCount}
				</span>
			)}
			{folder.letterCount > 0 && (
				<span aria-hidden="true">
					<Icon name="envelope-simple" /> {folder.letterCount}
				</span>
			)}
			<Icon name="caret-right" />
		</Button>
	);
}

export function useFamilyDocumentName() {
	const variantCopy = useVariantsCopy();
	return (document: DocumentSummary, mainName: string) => {
		const job = document.variantKind === "language" ? null : document.application;
		if (job?.role.trim()) return job.role.trim();
		if (document.type !== "resume" || document.name.trim() !== mainName.trim())
			return displayDocumentName(document.name, "library");
		if (document.variantKind === "language") {
			if (document.metadata?.locale === "en-US") return variantCopy("language.translation.copyEnglish");
			if (document.metadata?.locale === "ar-SA") return variantCopy("language.translation.copyArabic");
		}
		return t({ message: "Copy", context: "documents.cvKind.copy" });
	};
}

function FolderDocumentOptions({
	document,
	letter,
	disabled,
}: {
	document: DocumentSummary;
	letter: DocumentSummary | undefined;
	disabled?: boolean | undefined;
}) {
	const openDocument = useOpenDocument();
	const pdfDownload = useDocumentPdfMenuAction(document, disabled);
	const letterDownload = useDocumentPdfMenuAction(letter ?? document, disabled);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<IconButton
						icon="dots-three"
						label={t`More actions`}
						aria-description={displayDocumentName(document.name, "library")}
						disabled={disabled}
					/>
				}
			/>
			<DocumentMenuItems
				entries={[
					{ icon: "arrow-square-out", label: t`Open`, onSelect: () => openDocument(document) },
					pdfDownload,
					...(letter ? [{ ...letterDownload, label: `${letterDownload.label} · ${t`Cover letter`}` }] : []),
				]}
			/>
		</DropdownMenu>
	);
}

export function FolderContents({
	folder,
	onOpen,
	disabled,
}: {
	folder: LibraryFolder;
	onOpen: () => void;
	disabled?: boolean | undefined;
}) {
	const { locale } = useUiLocale();
	const copy = useDocumentsCopy();
	const documentName = useFamilyDocumentName();
	const remaining = moreItems(copy, folder.hiddenCopies, folder.hiddenLetters);
	return (
		<>
			<ul className={documentCardLayout.folderRows}>
				{folder.rows.map(({ document, letter }) => {
					const job = document.variantKind === "language" ? null : document.application;
					const date = formatRelativeTime(document.updatedAt, locale);
					const fullDate = formatInterfaceDate(document.updatedAt, locale, { dateStyle: "long" });
					const title = documentName(document, folder.mainName);
					const displayName = displayDocumentName(document.name, "library");
					const sparse = !job && !letter;
					return (
						<li key={document.id} data-slot="document-folder-preview" className={documentCardLayout.folderRow}>
							<DocumentOpenLink
								document={document}
								className={documentCardLayout.folderRowLink}
								data-kind={document.variantKind ?? document.type}
								data-sparse={sparse || undefined}
								data-letter-status={(!letter && document.type === "letter" && document.letterStatus) || undefined}
								{...(title !== displayName ? { label: `${title} · ${displayName} · ${fullDate}` } : {})}
							>
								<Icon
									name={
										document.type === "letter"
											? "envelope-simple"
											: document.variantKind === "language"
												? "translate"
												: "copy"
									}
								/>
								<span className={documentCardLayout.folderRowIdentity}>
									<bdi className="truncate type-label" dir="auto" title={displayName}>
										{title}
									</bdi>
									<span className={documentCardLayout.folderRowMeta}>
										{job?.company.trim() ? (
											<bdi className="truncate" dir="auto">
												{job.company}
											</bdi>
										) : document.variantKind !== "language" || title === displayName ? (
											<DocumentLanguage document={document} plain />
										) : null}
										{!sparse && (
											<time className="shrink-0" dateTime={document.updatedAt.toISOString()} title={fullDate}>
												{date}
											</time>
										)}
									</span>
								</span>
								{sparse && (
									<time
										className={documentCardLayout.folderRowDate}
										dateTime={document.updatedAt.toISOString()}
										title={fullDate}
									>
										{date}
									</time>
								)}
								{job && (
									<span className={documentCardLayout.folderStage}>
										<span
											className="size-2 shrink-0 rounded-full"
											style={{ backgroundColor: getStageColor(job.status) }}
										/>
										{getStageLabel(job.status)}
									</span>
								)}
								{!letter && document.type === "letter" && document.letterStatus && (
									<span className={documentCardLayout.letterState} data-state={document.letterStatus}>
										{letterState(document)}
									</span>
								)}
							</DocumentOpenLink>
							{letter && (
								<DocumentOpenLink
									document={letter}
									aria-label={copy("documents.family.letterLink", {
										name: displayDocumentName(letter.name, "library"),
										state: letterState(letter) ?? "",
									}).trim()}
									className={documentCardLayout.letterState}
									data-state={letter.letterStatus}
								>
									<Icon name="envelope-simple" />
									{!folder.resumesOnly && letterState(letter)}
								</DocumentOpenLink>
							)}
							<FolderDocumentOptions document={document} letter={letter ?? undefined} disabled={disabled} />
						</li>
					);
				})}
			</ul>
			<Button variant="ghost" size="toolbar" className={documentCardLayout.folderFooter} onClick={onOpen}>
				{copy("documents.family.show")}
				<span className="ms-auto flex min-w-0 items-center gap-1.5 text-ink-2">
					{remaining}
					<Icon name="caret-right" className="shrink-0" />
				</span>
			</Button>
		</>
	);
}
