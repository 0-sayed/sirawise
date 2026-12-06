import type { DocumentSummary } from "./filter";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { ContextMenu, ContextMenuTrigger } from "@reactive-resume/ui/components/context-menu";
import { documentCardLayout } from "@reactive-resume/ui/components/document-card-layout";
import { DropdownMenu, DropdownMenuTrigger } from "@reactive-resume/ui/components/dropdown-menu";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { Tooltip, TooltipTrigger, TooltipContent } from "@reactive-resume/ui/components/tooltip";
import { parseColorString, rgbaStringToHex } from "@reactive-resume/utils/color";
import { cn } from "@reactive-resume/utils/style";
import { DocumentMenuContent, useDocumentActions, useDocumentPdfDownload } from "./document-actions";
import { DocumentType } from "./document-type";
import { daysLeftInTrash } from "./filter";
import { DocumentApplication, DocumentMetadata, LetterCardDetails } from "./letter-card-content";
import { useNewDocumentsStore } from "./new-documents";
import { createResumePdfBlob } from "@/features/resume/export/pdf-document";
import { createPdfFirstPageImageUrl, releaseThumbnailUrls } from "@/features/resume/preview/pdf-thumbnail";
import { getResumeThumbnailSize } from "@/features/resume/preview/resume-thumbnail.shared";
import { isImeComposing } from "@/libs/keyboard";
import { formatInterfaceDate, formatRelativeTime } from "@/libs/locale";
import { ENTER_CLASS, stagger } from "@/libs/motion";
import { client } from "@/libs/orpc/client";

export type DocumentItemProps = {
	library?: boolean;
	headingLevel?: 2 | 3;
	showType?: boolean;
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
function useDocumentMeta(document: DocumentSummary) {
	const { i18n } = useLingui();
	const type = document.type === "resume" ? t`Resume` : t`Letter`;
	if (document.trashedAt) return t`${type} · ${daysLeftInTrash(document.trashedAt)} days left`;
	const relativeTime = formatRelativeTime(document.updatedAt, i18n.locale);
	return t`Edited ${relativeTime}`;
}

/** Opens the document in its editor: resumes and letters share the editor shell. */
function OpenLink({
	document,
	className,
	children,
	label,
	onSelect,
	target,
	...anchorProps
}: Pick<DocumentItemProps, "document"> & {
	className?: string;
	children?: React.ReactNode;
	label?: string;
	/** While selecting, a click toggles the document instead of opening it. */
	onSelect?: (() => void) | undefined;
} & Omit<ComponentProps<"a">, "children" | "href">) {
	const markOpened = useNewDocumentsStore((state) => state.markOpened);
	if (document.trashedAt) return <span className={className}>{children}</span>;
	const onClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
		anchorProps.onClick?.(event);
		if (event.defaultPrevented) return;
		if (!onSelect) return markOpened(document.id);
		event.preventDefault();
		onSelect();
	};
	const common = {
		...anchorProps,
		...(target !== undefined ? { target } : {}),
		"aria-label": label,
		className,
		onClick,
	};

	return document.type === "resume" ? (
		<Link to="/builder/$resumeId" params={{ resumeId: document.id }} preload={false} {...common}>
			{children}
		</Link>
	) : (
		<Link to="/builder/letter/$coverLetterId" params={{ coverLetterId: document.id }} preload={false} {...common}>
			{children}
		</Link>
	);
}

/** Enter commits, Esc cancels, and leaving the field commits. */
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

const thumbnailKey = "resume-thumbnail";

/** Only the featured CV reads and renders its saved first page. */
export function WorkspaceDocumentCard(props: DocumentItemProps) {
	const { document } = props;
	const previewRef = useRef<HTMLDivElement>(null);
	const paperRef = useRef<HTMLDivElement>(null);
	const inView = useInView(previewRef, { once: true });
	const queryClient = useQueryClient();
	const revision = document.updatedAt.toISOString();
	const { data: resume } = useQuery({
		queryKey: ["workspace-cv", document.id, revision],
		queryFn: ({ signal }) => client.resume.getById({ id: document.id }, { signal }),
		enabled: inView,
		staleTime: Infinity,
	});
	const thumbnail = useQuery({
		queryKey: [thumbnailKey, document.id, revision],
		queryFn: async ({ signal }) => {
			if (!resume || !paperRef.current) return null;
			const { width, height } = paperRef.current.getBoundingClientRect();
			const size = getResumeThumbnailSize({ width, height }, Math.max(window.devicePixelRatio, 2));
			const pdf = await createResumePdfBlob(resume.data, undefined, undefined, { priority: "thumbnail", signal });
			return createPdfFirstPageImageUrl(pdf, size, signal);
		},
		enabled: inView && Boolean(resume),
		staleTime: Infinity,
		retry: false,
	});
	useEffect(() => {
		releaseThumbnailUrls(queryClient, thumbnailKey);
	}, [queryClient]);
	const download = useDocumentPdfDownload(document.id);

	return (
		<DocumentCard
			{...props}
			library
			featured={{
				person: resume?.data.basics.name,
				preview: (
					<div ref={previewRef} className={documentCardLayout.featuredPreview} aria-hidden="true">
						<div ref={paperRef} className={documentCardLayout.featuredPaper}>
							{thumbnail.data ? (
								<img className="size-full object-contain" src={thumbnail.data} alt="" data-slot="resume-thumbnail" />
							) : (
								<Icon name="file-text" />
							)}
						</div>
					</div>
				),
				actions: (
					<>
						<OpenLink document={document} className={buttonVariants({ size: "toolbar" })}>
							<Trans>Edit CV</Trans>
						</OpenLink>
						<Button variant="control" size="toolbar" loading={download.isPending} onClick={() => download.mutate()}>
							<Icon name="download-simple" />
							<Trans>Download PDF</Trans>
						</Button>
					</>
				),
			}}
		/>
	);
}

type FeaturedCard = { person: string | undefined; preview: ReactNode; actions: ReactNode };

/** Saved identity with a real editor link and independent sibling controls. */
export function DocumentCard({
	library = false,
	headingLevel = 2,
	document,
	onTags,
	onLink,
	introIndex,
	selected = false,
	onSelectedChange,
	selecting = false,
	disabled = false,
	featured,
}: DocumentItemProps & { featured?: FeaturedCard }) {
	const { i18n } = useLingui();
	const openDocument = useOpenDocument();
	const [renaming, setRenaming] = useState(false);
	const isNew = useNewDocumentsStore((state) => state.ids.includes(document.id)) && !document.trashedAt;
	const relativeTime = useDocumentMeta(document);
	const meta = featured
		? t`Last edited ${formatInterfaceDate(document.updatedAt, i18n.locale, { dateStyle: "long" })}`
		: relativeTime;
	const exactTime = new Intl.DateTimeFormat(i18n.locale, { dateStyle: "full", timeStyle: "short" }).format(
		document.updatedAt,
	);
	const accent = document.metadata?.accent;
	const tint = accent && parseColorString(accent) ? rgbaStringToHex(accent) : undefined;
	const menuProps = {
		document,
		onOpen: () => openDocument(document),
		onRename: () => setRenaming(true),
		onTags: () => onTags(document),
		onLink: () => onLink(document),
		onSelect: onSelectedChange && !selected ? () => onSelectedChange(true) : undefined,
	};
	const checkbox = onSelectedChange && (
		<Checkbox
			checked={selected}
			onCheckedChange={onSelectedChange}
			disabled={disabled}
			aria-label={t`Select ${document.name}`}
			className={featured ? undefined : documentCardLayout.selection}
		/>
	);
	const Heading = headingLevel === 3 ? "h3" : "h2";

	return (
		<ContextMenu>
			<ContextMenuTrigger
				render={
					<article
						style={introIndex === undefined ? undefined : stagger(introIndex)}
						data-slot="document-card"
						data-style-part="card"
						data-layout={featured ? "featured" : undefined}
						aria-label={document.name}
						className={cn(
							featured ? documentCardLayout.featuredSurface : documentCardLayout.surface({ library }),
							introIndex !== undefined && ENTER_CLASS,
							isNew && "animate-arrive",
							selected && "border-accent bg-accent-soft",
							document.trashedAt && "opacity-70",
						)}
					/>
				}
			>
				{featured?.preview}
				{!featured && (
					<div className={documentCardLayout.cue}>
						<span
							aria-hidden="true"
							data-style-part="icon-container"
							className={documentCardLayout.iconTile}
							style={tint ? ({ "--document-accent": tint } as CSSProperties) : undefined}
						>
							<Icon name={document.type === "resume" ? "file-text" : "envelope-simple"} />
						</span>
					</div>
				)}
				<div className={featured ? documentCardLayout.featuredDetails : "contents"}>
					<div className={featured ? documentCardLayout.featuredHeading : "contents"}>
						<Heading className={featured ? documentCardLayout.featuredTitle : documentCardLayout.title}>
							{renaming ? (
								<RenameInput document={document} onDone={() => setRenaming(false)} />
							) : (
								<Tooltip>
									<TooltipTrigger
										render={
											<OpenLink
												document={document}
												dir="auto"
												className={featured ? documentCardLayout.featuredTitleLink : documentCardLayout.titleLink}
												onSelect={selecting && onSelectedChange ? () => onSelectedChange(!selected) : undefined}
											/>
										}
									>
										{document.name}
									</TooltipTrigger>
									<TooltipContent dir="auto">{document.name}</TooltipContent>
								</Tooltip>
							)}
						</Heading>
						<div className={featured ? undefined : documentCardLayout.controls}>
							<DropdownMenu>
								<DropdownMenuTrigger
									render={
										<IconButton
											icon="dots-three"
											size="icon-lg"
											label={t`Options for ${document.name}`}
											disabled={disabled}
										/>
									}
								/>
								<DocumentMenuContent {...menuProps} />
							</DropdownMenu>
						</div>
					</div>
					{document.type === "letter" ? (
						<LetterCardDetails document={document} />
					) : (
						<>
							{featured ? (
								<div className={documentCardLayout.featuredIdentity}>
									{featured.person && (
										<p dir="auto" className={documentCardLayout.featuredPerson}>
											{featured.person}
										</p>
									)}
									<DocumentMetadata document={document} />
								</div>
							) : (
								<DocumentMetadata document={document} />
							)}
							{(!featured || document.application) && <DocumentApplication document={document} />}
						</>
					)}
					{library && document.tags.length > 0 && (
						<div className={documentCardLayout.metadata}>
							{[...new Set(document.tags)].map((tag) => (
								<Badge key={tag} shape="tag" dir="auto">
									{tag}
								</Badge>
							))}
						</div>
					)}
					{(isNew || document.isLocked || (isFeatureAvailable("publicSharing") && document.isPublic)) && (
						<div className={documentCardLayout.indicators}>
							{isNew && (
								<Badge variant="neutral">
									<Trans>New</Trans>
								</Badge>
							)}
							{document.isLocked && (
								<Badge variant="neutral">
									<Icon name="lock" size={12} />
									<Trans>Locked</Trans>
								</Badge>
							)}
							{isFeatureAvailable("publicSharing") && document.isPublic && (
								<Badge variant="neutral">
									<Icon name="globe" size={12} />
									<Trans>Public</Trans>
								</Badge>
							)}
						</div>
					)}
					<Tooltip>
						<TooltipTrigger
							render={
								<time
									dateTime={document.updatedAt.toISOString()}
									data-slot="document-meta"
									className={featured ? documentCardLayout.featuredDate : documentCardLayout.date}
									aria-label={exactTime}
								/>
							}
						>
							{meta}
						</TooltipTrigger>
						<TooltipContent>{exactTime}</TooltipContent>
					</Tooltip>
				</div>
				{featured ? (
					<div className={documentCardLayout.featuredActionRow}>
						<div className={documentCardLayout.featuredActions}>{featured.actions}</div>
						{checkbox}
					</div>
				) : (
					checkbox
				)}
			</ContextMenuTrigger>
			<DocumentMenuContent {...menuProps} variant="context" />
		</ContextMenu>
	);
}

/** The list view's row: Name, Type, Application, Edited, ⋯. */
export function DocumentRow({
	document,
	onTags,
	onLink,
	introIndex,
	selected = false,
	onSelectedChange,
	showType = true,
	selecting = false,
	disabled = false,
}: DocumentItemProps) {
	const { i18n } = useLingui();
	const openDocument = useOpenDocument();
	const [renaming, setRenaming] = useState(false);
	const isNew = useNewDocumentsStore((state) => state.ids.includes(document.id)) && !document.trashedAt;
	const menuProps = {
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
						style={introIndex === undefined ? undefined : stagger(introIndex)}
						className={cn(
							documentCardLayout.row,
							"transition-colors duration-quick hover:bg-hover",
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
							checked={selected}
							onCheckedChange={onSelectedChange}
							disabled={disabled}
							aria-label={t`Select ${document.name}`}
						/>
					</td>
				)}
				<td className={documentCardLayout.cell}>
					<span className={documentCardLayout.identity}>
						<Icon name={document.type === "resume" ? "file-text" : "envelope-simple"} className="shrink-0 text-ink-2" />
						{renaming ? (
							<RenameInput document={document} onDone={() => setRenaming(false)} />
						) : (
							<OpenLink
								document={document}
								dir="auto"
								onSelect={selecting && onSelectedChange ? () => onSelectedChange(!selected) : undefined}
								className={documentCardLayout.rowTitle}
							>
								{document.name}
							</OpenLink>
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
					</span>
					<div className={documentCardLayout.rowMetadata}>
						<DocumentMetadata document={document} />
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
				<td className={documentCardLayout.applicationCell}>
					<DocumentApplication document={document} />
				</td>
				<td className={documentCardLayout.editedCell}>{formatRelativeTime(document.updatedAt, i18n.locale)}</td>

				<td className="w-10 pe-2 text-end">
					<DropdownMenu>
						<DropdownMenuTrigger
							render={
								<IconButton
									icon="dots-three"
									size="icon-lg"
									label={t`Options for ${document.name}`}
									disabled={disabled}
								/>
							}
						/>
						<DocumentMenuContent {...menuProps} />
					</DropdownMenu>
				</td>
			</ContextMenuTrigger>
			<DocumentMenuContent {...menuProps} variant="context" />
		</ContextMenu>
	);
}

/** Open from a menu: resumes in the editor, letters in the letter editor. */
function useOpenDocument() {
	const navigate = useNavigate();
	return (document: DocumentSummary) => {
		useNewDocumentsStore.getState().markOpened(document.id);
		if (document.type === "letter") {
			void navigate({ to: "/builder/letter/$coverLetterId", params: { coverLetterId: document.id } });
			return;
		}
		void navigate({ to: "/builder/$resumeId", params: { resumeId: document.id } });
	};
}
