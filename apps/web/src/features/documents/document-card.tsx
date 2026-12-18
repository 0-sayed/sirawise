import type { DocumentSummary } from "./filter";
import type { LibraryFolder } from "./library-layout";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { ContextMenu, ContextMenuTrigger } from "@reactive-resume/ui/components/context-menu";
import { documentCardLayout } from "@reactive-resume/ui/components/document-card-layout";
import { DropdownMenu, DropdownMenuTrigger } from "@reactive-resume/ui/components/dropdown-menu";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@reactive-resume/ui/components/tooltip";
import { displayDocumentName } from "@reactive-resume/utils/file";
import { cn } from "@reactive-resume/utils/style";
import { DocumentMenuContent, useDocumentActions, useDocumentPdfMenuAction } from "./document-actions";
import { DocumentOpenLink, useOpenDocument } from "./document-open-link";
import { DocumentType } from "./document-type";
import { FolderContents, FolderTab, useFamilyDocumentName } from "./folder-card";
import { DocumentApplication, DocumentLanguage, DocumentMetadata } from "./letter-card-content";
import { useNewDocumentsStore } from "./new-documents";
import { isImeComposing } from "@/libs/keyboard";
import { formatInterfaceDate, formatRelativeTime } from "@/libs/locale";
import { ENTER_CLASS, stagger } from "@/libs/motion";

export type DocumentItemProps = {
	headingLevel?: 2 | 3;
	showType?: boolean;
	showApplication?: boolean;
	document: DocumentSummary;
	onTags: (document: DocumentSummary) => void;
	onLink: (document: DocumentSummary) => void;
	/** Position in the library's first appearance, which staggers in; undefined afterwards and in Trash. */
	introIndex?: number | undefined;
	/** Whether the document is in the current selection. */
	selected?: boolean | undefined;
	onSelectedChange?: ((selected: boolean) => void) | undefined;
	/** Something is selected, so clicking a card toggles it instead of opening it. */
	selecting?: boolean | undefined;
	/** Temporarily blocks item actions while a collection operation is running. */
	disabled?: boolean | undefined;
};

/** "Resume · Edited 2h ago", or the days left for a document in Trash. */
function RenameInput({ document, onDone }: { document: DocumentSummary; onDone: () => void }) {
	const actions = useDocumentActions();
	const [value, setValue] = useState(document.name);
	const commit = () => {
		actions.rename(document, value);
		onDone();
	};

	return (
		<input
			// oxlint-disable-next-line jsx-a11y/no-autofocus -- renaming starts from the menu, so focus goes straight to the field.
			autoFocus
			value={value}
			dir="auto"
			maxLength={100}
			aria-label={t`Name`}
			onChange={(event) => setValue(event.target.value)}
			onFocus={(event) => event.target.select()}
			onBlur={commit}
			onKeyDown={(event) => {
				if (isImeComposing(event)) return;
				if (event.key === "Enter") commit();
				if (event.key === "Escape") {
					event.stopPropagation();
					onDone();
				}
			}}
			className="h-7 w-full min-w-0 rounded-md border border-accent bg-raised px-1.5 type-body font-semibold ring-3 ring-accent-soft outline-none"
		/>
	);
}

export function DocumentCard({
	document,
	onTags,
	onLink,
	introIndex,
	selected,
	onSelectedChange,
	selecting,
	disabled,
	headingLevel,
	showType,
	folder,
	openFamily,
	wide,
	familyMember,
	familyMainName,
	showFamilyTime,
}: DocumentItemProps & {
	folder?: LibraryFolder | undefined;
	openFamily?: (() => void) | undefined;
	wide?: boolean;
	familyMember?: boolean;
	familyMainName?: string | undefined;
	showFamilyTime?: boolean;
}) {
	const { i18n } = useLingui();
	const openDocument = useOpenDocument();
	const [renaming, setRenaming] = useState(false);
	const isNew = useNewDocumentsStore((state) => state.ids.includes(document.id)) && !document.trashedAt;

	const Heading = headingLevel === 3 ? "h3" : "h2";
	const nameInFamily = useFamilyDocumentName();
	const savedTitle = displayDocumentName(document.name, "library");
	const title = familyMainName !== undefined ? nameInFamily(document, familyMainName) : savedTitle;
	const company =
		familyMainName !== undefined && document.variantKind !== "language" ? document.application?.company : undefined;
	const familyDate = familyMember
		? formatInterfaceDate(document.updatedAt, i18n.locale, {
				dateStyle: "medium",
				...(showFamilyTime && { timeStyle: "short" }),
			})
		: undefined;
	const pdfDownload = useDocumentPdfMenuAction(document, disabled);
	const menu = {
		pdfDownload,
		document,
		onOpen: () => openDocument(document),
		onRename: () => setRenaming(true),
		onTags: () => onTags(document),
		onLink: () => onLink(document),
		onSelect: onSelectedChange && !selected ? () => onSelectedChange(true) : undefined,
	};
	const select = selecting && onSelectedChange ? () => onSelectedChange(!selected) : undefined;

	const selection = onSelectedChange && (
		<div data-slot="document-card-selection" className="document-selection-control">
			<Checkbox
				checked={selected}
				onCheckedChange={onSelectedChange}
				disabled={disabled}
				aria-label={t`Select ${title}`}
				aria-description={familyDate}
			/>
		</div>
	);

	return (
		<ContextMenu>
			<ContextMenuTrigger
				render={
					<article
						aria-label={title}
						data-slot="document-card"
						data-document-id={document.id}
						data-layout={folder ? "folder" : wide ? "wide" : familyMember ? "family" : "compact"}
						data-selected={selected || undefined}
						data-selection-mode={selecting || undefined}
						className={cn(
							documentCardLayout.libraryCard,
							"document-selection-scope",
							introIndex !== undefined && ENTER_CLASS,
							isNew && "animate-arrive",
						)}
						style={introIndex !== undefined ? stagger(introIndex) : undefined}
					/>
				}
			>
				{folder && openFamily && <FolderTab folder={folder} name={savedTitle} onOpen={openFamily} />}
				<div className={documentCardLayout.librarySurface}>
					<header className={documentCardLayout.libraryHeader}>
						{!folder && (
							<div
								aria-hidden="true"
								className={documentCardLayout.libraryIcon}
								data-kind={document.variantKind ?? document.type}
							>
								<Icon
									name={
										document.type === "letter"
											? "envelope-simple"
											: document.variantKind === "language"
												? "translate"
												: document.variantKind === "job"
													? "copy"
													: "file-text"
									}
								/>
							</div>
						)}
						<div className="grid min-w-0 gap-1">
							<Heading className="min-w-0 type-section">
								{renaming ? (
									<RenameInput document={document} onDone={() => setRenaming(false)} />
								) : (
									<Tooltip disableHoverablePopup>
										<TooltipTrigger
											render={
												<DocumentOpenLink
													document={document}
													dir="auto"
													className={documentCardLayout.libraryTitle}
													onSelect={select}
													{...(title !== savedTitle && { label: `${title} · ${savedTitle}` })}
												/>
											}
										>
											{title}
										</TooltipTrigger>
										<TooltipContent dir="auto">{savedTitle}</TooltipContent>
									</Tooltip>
								)}
							</Heading>
							{company && (
								<bdi dir="auto" className="block type-metadata wrap-anywhere text-ink-2">
									{company}
								</bdi>
							)}
							{!folder && (!familyMember || document.type === "letter") && (
								<div className={documentCardLayout.libraryContext}>
									<DocumentApplication document={document} hideSource={familyMember} />
									{document.type === "letter" && <DocumentMetadata document={document} showLanguage={false} />}
								</div>
							)}
							<div className={familyMember ? documentCardLayout.libraryFamilyMeta : documentCardLayout.libraryMeta}>
								<DocumentLanguage document={document} plain />
								{document.metadata?.locale && <span aria-hidden="true">·</span>}
								<time
									data-slot="document-meta"
									dateTime={document.updatedAt.toISOString()}
									title={formatInterfaceDate(document.updatedAt, i18n.locale, { dateStyle: "long" })}
								>
									{familyDate ?? formatRelativeTime(document.updatedAt, i18n.locale)}
								</time>
								{showType && <DocumentType type={document.type} visuallyHidden />}
								{wide && document.tags.length > 0 && (
									<span className={documentCardLayout.libraryTags}>
										{document.tags.map((tag) => (
											<bdi key={tag} dir="auto">
												#{tag}
											</bdi>
										))}
									</span>
								)}
							</div>
						</div>
						<div className={documentCardLayout.libraryActions}>
							<div data-slot="document-card-menu">
								<DropdownMenu>
									<DropdownMenuTrigger
										render={<IconButton icon="dots-three" size="icon-lg" label={t`More actions`} disabled={disabled} />}
									/>
									<DocumentMenuContent {...menu} variant="dropdown" />
								</DropdownMenu>
							</div>
							{selection}
						</div>
					</header>
					{folder && openFamily && <FolderContents folder={folder} onOpen={openFamily} disabled={disabled} />}
				</div>
			</ContextMenuTrigger>
			<DocumentMenuContent {...menu} variant="context" />
		</ContextMenu>
	);
}

export function DocumentRow({
	document,
	onTags,
	onLink,
	introIndex,
	selected = false,
	onSelectedChange,
	showType = true,
	showApplication = true,
	selecting = false,
	disabled = false,
}: DocumentItemProps) {
	const { i18n } = useLingui();
	const openDocument = useOpenDocument();
	const [renaming, setRenaming] = useState(false);
	const title = displayDocumentName(document.name, "library");
	const isNew = useNewDocumentsStore((state) => state.ids.includes(document.id)) && !document.trashedAt;
	const pdfDownload = useDocumentPdfMenuAction(document, disabled);
	const menuProps = {
		pdfDownload,
		document,
		onOpen: () => openDocument(document),
		onRename: () => setRenaming(true),
		onTags: () => onTags(document),
		onLink: () => onLink(document),
		onSelect: onSelectedChange && !selected ? () => onSelectedChange(true) : undefined,
	};

	return (
		<ContextMenu>
			<ContextMenuTrigger
				render={
					<tr
						data-selection-mode={selecting || undefined}
						style={introIndex === undefined ? undefined : stagger(introIndex)}
						className={cn(
							documentCardLayout.row,
							"document-selection-scope",
							"transition-colors duration-quick hover:bg-hover",
							document.variantKind === "base" && "border-s border-s-accent/40",
							selected && "bg-accent-soft hover:bg-accent-soft",
							introIndex !== undefined && ENTER_CLASS,
							document.trashedAt && "opacity-70",
						)}
					/>
				}
			>
				{onSelectedChange && (
					<td className="w-10 ps-3">
						<Checkbox
							className="document-selection-control"
							checked={selected}
							onCheckedChange={onSelectedChange}
							disabled={disabled}
							aria-label={t`Select ${title}`}
						/>
					</td>
				)}
				<td className={documentCardLayout.cell}>
					<div className={documentCardLayout.identity}>
						<Icon name={document.type === "resume" ? "file-text" : "envelope-simple"} className="shrink-0 text-ink-2" />
						{showType && <DocumentType type={document.type} visuallyHidden row />}
						<div className={document.type === "resume" ? documentCardLayout.rowIdentityText : "contents"}>
							{renaming ? (
								<RenameInput document={document} onDone={() => setRenaming(false)} />
							) : (
								<DocumentOpenLink
									document={document}
									dir="auto"
									title={title}
									onSelect={selecting && onSelectedChange ? () => onSelectedChange(!selected) : undefined}
									className={documentCardLayout.rowTitle}
								>
									{title}
								</DocumentOpenLink>
							)}
							{isNew && (
								<span className="rounded bg-accent px-1.5 type-metadata font-semibold text-on-accent">
									<Trans>New</Trans>
								</span>
							)}
							{isFeatureAvailable("publicSharing") && document.isPublic && (
								<span title={t`Public`} className="shrink-0 text-ink-3">
									<Icon name="globe" size={16} />
									<span className="sr-only">
										<Trans>Public</Trans>
									</span>
								</span>
							)}
							{document.isLocked && <Icon name="lock" size={16} className="shrink-0 text-ink-3" />}

							<DocumentMetadata document={document} />
						</div>
					</div>
					<div className={documentCardLayout.rowMetadata}>
						<div className={documentCardLayout.mobileDetails}>
							<DocumentApplication document={document} />
							<time dateTime={document.updatedAt.toISOString()}>
								{formatRelativeTime(document.updatedAt, i18n.locale)}
							</time>
						</div>
					</div>
				</td>
				{showType && (
					<td className={documentCardLayout.typeColumn}>
						<DocumentType type={document.type} />
					</td>
				)}
				{showApplication && (
					<td className={documentCardLayout.applicationCell}>
						<DocumentApplication document={document} layout="row" />
					</td>
				)}
				<td className={documentCardLayout.editedCell}>
					<time dateTime={document.updatedAt.toISOString()}>{formatRelativeTime(document.updatedAt, i18n.locale)}</time>
				</td>

				<td className="w-10 pe-2 text-end">
					<div className={documentCardLayout.rowActions}>
						<DropdownMenu>
							<DropdownMenuTrigger
								render={
									<IconButton icon="dots-three" size="icon-lg" label={t`Options for ${title}`} disabled={disabled} />
								}
							/>
							<DocumentMenuContent {...menuProps} />
						</DropdownMenu>
					</div>
				</td>
			</ContextMenuTrigger>
			<DocumentMenuContent {...menuProps} variant="context" />
		</ContextMenu>
	);
}

/** Open from a menu: resumes in the editor, letters in the letter editor. */
