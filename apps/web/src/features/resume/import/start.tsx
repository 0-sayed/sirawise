import type { NewDocumentDialogData } from "@/features/documents/new-document-dialog";
import type { ImportReviewIssue } from "@reactive-resume/import/plain-text";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { DocxImportError } from "@reactive-resume/import/docx-zip";
import { HARVEST_DEFAULTS } from "@reactive-resume/resume/ats-pdf";
import { ActionChoice } from "@reactive-resume/ui/components/action-choice";
import { Alert, AlertTitle, AlertDescription, AlertActions } from "@reactive-resume/ui/components/alert";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import {
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogDescription,
	DialogFooter,
} from "@reactive-resume/ui/components/dialog";
import { Icon } from "@reactive-resume/ui/components/icon";
import { RadioGroup, RadioGroupItem } from "@reactive-resume/ui/components/radio-group";
import { Spinner } from "@reactive-resume/ui/components/spinner";
import { detectCvLanguage } from "./detect-language";
import { ImportFileRow } from "./file-row";
import {
	detectNativeImportKind,
	ImportError,
	type ImportNotice,
	nativeImportAccept,
	PdfReadError,
	readResumeFile,
	wordImportError,
} from "./read-file";
import { createReviewState, saveReviewDraft, type ReviewDraft } from "./review-draft";
import { useDialogStore } from "@/dialogs/store";
import { MAX_UPLOAD_BYTES } from "@/features/ats-checker/extract-client";
import { BaseCvLimitNotice } from "@/features/documents/base-cv-limit";
import { isBaseCvLimit } from "@/features/documents/creation-error";
import { prepareFirstCvCelebration } from "@/features/documents/first-cv-celebration";
import { useNewDocumentsStore } from "@/features/documents/new-documents";
import { getOrpcErrorMessage } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

type StartCvDialogProps = { data?: NewDocumentDialogData | undefined };
type ExtractedCv = Pick<ReviewDraft, "initial" | "pages" | "partial" | "flaggedPages" | "issues" | "docxSourceText">;
export function StartCvDialog({ data: initial }: StartCvDialogProps) {
	const queryClient = useQueryClient();
	const intent = initial?.intent;
	const isImprove = intent === "improve";
	const { session } = useRouteContext({ strict: false });
	const { i18n } = useLingui();
	const uiLocale = i18n.locale === "ar-SA" ? "ar-SA" : "en-US";
	const [locale, setLocale] = useState<"ar-SA" | "en-US">(uiLocale);
	const language = locale === "ar-SA" ? t`Arabic` : t`English`;
	const [selectedFile, setSelectedFile] = useState<{ file: File; pageCount?: number } | null>(null);
	const [extractedCv, setExtractedCv] = useState<ExtractedCv | null>(null);
	const [languageDetected, setLanguageDetected] = useState(false);
	const [showLanguageOptions, setShowLanguageOptions] = useState(false);
	const languageChosenManually = useRef(false);
	const markManualLanguageChoice = () => {
		languageChosenManually.current = true;
	};
	const [busy, setBusy] = useState<"reading" | "creating" | "saving" | null>(null);
	const [dragging, setDragging] = useState(false);
	const maxMb = String(MAX_UPLOAD_BYTES / 1_000_000);
	const maxPages = String(HARVEST_DEFAULTS.maxPages);
	const [error, setError] = useState<ImportNotice | null>(null);
	const [pdfError, setPdfError] = useState<PdfReadError | null>(null);
	const [inspectText, setInspectText] = useState(false);
	const [baseCvLimit, setBaseCvLimit] = useState<unknown>(null);
	const [failedAction, setFailedAction] = useState<"read" | "create" | "review">("read");
	const input = useRef<HTMLInputElement>(null);
	const languageGroup = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (showLanguageOptions)
			languageGroup.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
	}, [showLanguageOptions]);
	const attempt = useRef<AbortController | null>(null);
	const [generation] = useState(() => useDialogStore.getState().openCount);
	const close = useDialogStore((state) => state.closeDialog);
	const navigate = useNavigate();
	useEffect(() => {
		const { setOnBeforeClose } = useDialogStore.getState();
		setOnBeforeClose(() => busy !== "creating");
		return () => {
			if (useDialogStore.getState().openCount === generation) setOnBeforeClose(null);
		};
	}, [busy, generation]);
	const manual = async () => {
		if (attempt.current) return;
		const controller = new AbortController();
		attempt.current = controller;
		setBusy("creating");
		setError(null);
		setPdfError(null);
		const celebrateCreated = prepareFirstCvCelebration(queryClient);
		try {
			const resumeId = await client.resume.create(
				{
					name: t`Untitled resume`,
					tags: [],
					autoName: true,
					withSampleData: false,
					locale: locale as "ar-SA" | "en-US",
					empty: true,
				},
				{ signal: controller.signal },
			);
			controller.signal.throwIfAborted();
			celebrateCreated();
			if (initial?.applicationId) {
				await client.documents.linkApplication(
					{ type: "resume", id: resumeId, applicationId: initial.applicationId },
					{ signal: controller.signal },
				);
				controller.signal.throwIfAborted();
				void queryClient.invalidateQueries({ queryKey: orpc.applications.key() });
			}
			void queryClient.invalidateQueries({ queryKey: orpc.documents.key() });
			useNewDocumentsStore.getState().markNew(resumeId);
			close();
			void navigate({ to: "/builder/$resumeId", params: { resumeId }, search: { mode: "write", locale: uiLocale } });
		} catch (error) {
			if (!controller.signal.aborted) {
				setFailedAction("create");
				if (isBaseCvLimit(error)) {
					setBaseCvLimit(error);
					return;
				}
				setError({ message: getOrpcErrorMessage(error, { fallback: t`Couldn't create the document.` }) });
			}
		} finally {
			if (attempt.current === controller) attempt.current = null;
			if (!controller.signal.aborted) setBusy(null);
		}
	};
	const read = async (file: File) => {
		if (attempt.current) return;
		const controller = new AbortController();
		attempt.current = controller;
		setBusy("reading");
		if (extractedCv) languageChosenManually.current = false;
		setSelectedFile({ file });
		setExtractedCv(null);
		setLanguageDetected(false);
		setShowLanguageOptions(false);
		if (isImprove) setLocale(uiLocale);
		setError(null);
		setPdfError(null);
		setInspectText(false);
		try {
			if (!session?.user.id) throw new Error(t`Sign in to continue`);
			const kind = await detectNativeImportKind(file);
			if (!kind) {
				setFailedAction("read");
				setError({ message: t`Choose a readable PDF or Word (.docx) file.` });
				return;
			}
			const sourceDetails: {
				partial: boolean;
				pages: { page: number; text: string }[];
				flaggedPages: number[];
				pageCount?: number;
				docxSourceText?: string;
				detected: "ar-SA" | "en-US" | null;
			} = { partial: false, pages: [], flaggedPages: [], detected: null };
			const issues: ImportReviewIssue[] = [];
			const data = await readResumeFile(file, kind, {
				aiAvailable: false,
				fallbackLocale: isImprove ? uiLocale : locale,
				onUncertain: (issue) => issues.push(issue),
				signal: controller.signal,
				onDocxSource: (source) => {
					sourceDetails.docxSourceText = source.sourceText;
					sourceDetails.partial = source.partial;
					sourceDetails.pages = [{ page: 1, text: source.parseText }];
					sourceDetails.detected = source.locale;
				},
				onCoverage: (coverage) => {
					sourceDetails.partial = coverage.partial;
					sourceDetails.pages = coverage.pages;
					sourceDetails.flaggedPages = coverage.flaggedPages;
					sourceDetails.pageCount = coverage.pageCount;
				},
			});
			controller.signal.throwIfAborted();
			const { partial, pages, flaggedPages, pageCount, docxSourceText } = sourceDetails;
			if (isImprove || !languageChosenManually.current) {
				const detected =
					kind === "pdf" ? detectCvLanguage(pages.map((page) => page.text).join("\n")) : sourceDetails.detected;
				if (detected) {
					setLocale(detected);
					setLanguageDetected(true);
				}
			}
			if (pageCount !== undefined) setSelectedFile({ file, pageCount });
			setExtractedCv({
				initial: data,
				pages,
				partial,
				flaggedPages,
				issues,
				...(docxSourceText !== undefined ? { docxSourceText } : {}),
			});
		} catch (error) {
			if (!controller.signal.aborted) {
				setFailedAction("read");
				if (error instanceof PdfReadError) {
					setPdfError(error);
					if (error.pageCount !== undefined) setSelectedFile({ file, pageCount: error.pageCount });
				}
				setError(
					error instanceof DocxImportError
						? wordImportError(error.code)
						: error instanceof ImportError
							? error
							: { message: getOrpcErrorMessage(error, { fallback: t`The file could not be read.` }) },
				);
			}
		} finally {
			if (attempt.current === controller) attempt.current = null;
			if (!controller.signal.aborted) setBusy(null);
		}
	};
	const continueToReview = async () => {
		if (attempt.current || !extractedCv || !selectedFile || !session?.user.id) return;
		const controller = new AbortController();
		attempt.current = controller;
		setBusy("saving");
		setError(null);
		try {
			const flowId = crypto.randomUUID();
			let { initial: facts, issues } = extractedCv;
			const wordText = extractedCv.docxSourceText === undefined ? undefined : extractedCv.pages[0]?.text;
			if (wordText !== undefined && facts.metadata.page.locale !== locale) {
				const { parseResumeText } = await import("@reactive-resume/import/plain-text");
				controller.signal.throwIfAborted();
				issues = [];
				facts = parseResumeText(wordText, {
					locale,
					preserveListBlocks: true,
					onUncertain: (issue) => issues.push(issue),
				});
			}
			const data = {
				...facts,
				metadata: { ...facts.metadata, page: { ...facts.metadata.page, locale } },
			};
			await saveReviewDraft({
				...extractedCv,
				issues,
				file: selectedFile.file,
				version: 1,
				ownerId: session.user.id,
				flowId,
				expiresAt: Date.now() + 24 * 60 * 60 * 1000,
				...(initial?.applicationId ? { applicationId: initial.applicationId } : {}),
				initial: data,
				state: createReviewState(data, flowId),
			});
			controller.signal.throwIfAborted();
			close();
			void navigate({ to: "/dashboard/import/$flowId", params: { flowId }, search: { locale: uiLocale } });
		} catch (error) {
			if (!controller.signal.aborted) {
				setFailedAction("review");
				setError({
					message: getOrpcErrorMessage(error, {
						fallback: t({
							context: "onboarding.import.openReviewError",
							message: "Could not open the review. Try again.",
						}),
					}),
				});
			}
		} finally {
			if (attempt.current === controller) attempt.current = null;
			if (!controller.signal.aborted) setBusy(null);
		}
	};
	const dropped = useRef(intent === "create" ? undefined : initial?.file);
	useEffect(() => {
		if (dropped.current) {
			const file = dropped.current;
			dropped.current = undefined;
			void read(file);
		}
	});
	useEffect(() => {
		const unsubscribe = useDialogStore.subscribe((state) => {
			if (!state.open || state.openCount !== generation) attempt.current?.abort();
		});
		return () => {
			unsubscribe();
			attempt.current?.abort();
		};
	}, [generation]);
	const languageOptions = (
		<fieldset disabled={busy === "creating" || busy === "saving"} className="grid gap-2">
			<legend className="type-label">
				<Trans>CV language</Trans>
			</legend>
			<div>
				<RadioGroup
					ref={languageGroup}
					value={locale}
					onValueChange={(value) => {
						markManualLanguageChoice();
						setLocale(value);
						setLanguageDetected(false);
					}}
					className="flex flex-wrap gap-4"
				>
					<label htmlFor="cv-language-ar" className="flex items-center gap-2 type-body">
						<RadioGroupItem id="cv-language-ar" value="ar-SA" onClick={markManualLanguageChoice} />
						<Trans>Arabic</Trans>
					</label>
					<label htmlFor="cv-language-en" className="flex items-center gap-2 type-body">
						<RadioGroupItem id="cv-language-en" value="en-US" onClick={markManualLanguageChoice} />
						<Trans>English</Trans>
					</label>
				</RadioGroup>
				<div role="status">
					{!isImprove && languageDetected && (
						<p className="mt-2 type-metadata text-ink-2">
							<Trans context="onboarding.import.languageDetected">CV language detected.</Trans>
						</p>
					)}
				</div>
			</div>
		</fieldset>
	);
	return (
		<DialogContent>
			<DialogHeader>
				<DialogTitle>
					{intent === "create" ? (
						<Trans context="onboarding.choice.create">Create a new CV</Trans>
					) : intent === "improve" ? (
						<Trans context="onboarding.choice.improve">Improve my existing CV</Trans>
					) : (
						<Trans context="onboarding.method.title">How would you like to start?</Trans>
					)}
				</DialogTitle>
				{!intent && (
					<DialogDescription>
						<Trans context="onboarding.method.startHint">
							Start with a blank CV, or review a PDF or Word file before creating your CV.
						</Trans>
					</DialogDescription>
				)}
			</DialogHeader>
			{!!baseCvLimit && (
				<BaseCvLimitNotice
					error={baseCvLimit}
					busy={busy !== null}
					onOpen={(resumeId) => {
						close();
						void navigate({
							to: "/builder/$resumeId",
							params: { resumeId },
							search: { mode: "write", locale: uiLocale },
						});
					}}
				/>
			)}
			{error && (
				<Alert variant={pdfError ? "warn" : "error"}>
					<Icon name="warning-circle" />
					<AlertTitle>
						{pdfError ? (
							<Trans context="onboarding.import.recovery">Choose another PDF or enter your information manually</Trans>
						) : (
							(error.title ?? <Trans>Something went wrong</Trans>)
						)}
					</AlertTitle>
					<AlertDescription>
						{pdfError?.pageLimitNotice && <p>{pdfError.pageLimitNotice}</p>}
						<p>{error.message}</p>
					</AlertDescription>
					<AlertActions>
						{failedAction !== "review" && (
							<Button
								variant="secondary"
								disabled={busy !== null}
								onClick={() => {
									if (failedAction === "create") {
										void manual();
										return;
									}
									setError(null);
									input.current?.click();
								}}
							>
								{failedAction === "create" ? <Trans>Try again</Trans> : <Trans>Choose a file</Trans>}
							</Button>
						)}
						{failedAction === "read" && (
							<Button variant="secondary" disabled={busy !== null} onClick={() => void manual()}>
								<Trans context="onboarding.method.write">Write from scratch</Trans>
							</Button>
						)}
						{pdfError?.pages.some(({ text }) => text.trim()) && (
							<Button variant="secondary" aria-expanded={inspectText} onClick={() => setInspectText(!inspectText)}>
								<Trans context="review.import.extractedText">View extracted text</Trans>
							</Button>
						)}
					</AlertActions>
					{inspectText && pdfError && (
						<pre dir="auto" className="max-h-64 overflow-auto type-body whitespace-pre-wrap">
							{pdfError.pages.map(({ text }) => text).join("\n\n")}
						</pre>
					)}
				</Alert>
			)}
			<div className="grid gap-4">
				{!isImprove && languageOptions}
				{intent !== "create" && (
					<>
						<div
							className="grid min-w-0"
							onDragOver={(event) => {
								event.preventDefault();
								if (!busy) setDragging(true);
							}}
							onDragLeave={(event) => {
								if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
							}}
							onDrop={(event) => {
								event.preventDefault();
								setDragging(false);
								const file = event.dataTransfer.files[0];
								if (file && !busy) void read(file);
							}}
						>
							{selectedFile ? (
								<ImportFileRow
									file={selectedFile.file}
									pageCount={selectedFile.pageCount}
									dragging={dragging}
									actions={
										<Button variant="secondary" size="sm" disabled={!!busy} onClick={() => input.current?.click()}>
											<Trans context="onboarding.import.replaceFile">Replace file</Trans>
										</Button>
									}
								/>
							) : (
								<ActionChoice
									disabled={!!busy}
									dropzone
									dragging={dragging}
									aria-label={t({ context: "onboarding.upload.title", message: "Upload an existing CV" })}
									aria-describedby="cv-upload-requirements"
									icon={<Icon name="upload-simple" />}
									title={t({ context: "onboarding.upload.title", message: "Upload an existing CV" })}
									description={
										<Trans context="onboarding.upload.dropAction">Drop a PDF or Word file here or choose a file</Trans>
									}
									details={
										<span
											id="cv-upload-requirements"
											role="list"
											aria-label={t({ context: "onboarding.upload.requirements", message: "File requirements" })}
											className="flex flex-wrap items-center gap-2"
										>
											<Badge role="listitem">
												<Icon name="file-pdf" />
												<span>
													<Trans context="onboarding.upload.fileType">PDF or Word (.docx)</Trans>
												</span>
											</Badge>
											<Badge role="listitem">
												<Icon name="scales" />
												<span>
													<Trans context="onboarding.upload.sizeLimit">
														Up to <bdi dir="ltr">{maxMb} MB</bdi>
													</Trans>
												</span>
											</Badge>
											<Badge role="listitem">
												<Icon name="files" />
												<span>
													<Trans context="onboarding.upload.pageLimit">PDFs up to {maxPages} pages</Trans>
												</span>
											</Badge>
										</span>
									}
									onClick={() => input.current?.click()}
								/>
							)}
						</div>
						<p className="flex items-start gap-2 type-metadata text-ink-2">
							<Icon name="info" />
							<span>
								<Trans context="onboarding.upload.storageHint">
									CV and career info saved after review; unfinished review stays on this device for 24 hours.
								</Trans>
							</span>
						</p>
					</>
				)}
				{isImprove && extractedCv && languageDetected && !showLanguageOptions && (
					<div className="flex flex-wrap items-center justify-between gap-2">
						<p className="type-metadata text-ink-2" role="status">
							<Trans context="onboarding.import.detectedLanguageSummary">
								CV language: {language} · detected automatically
							</Trans>
						</p>
						<Button variant="secondary" size="sm" disabled={!!busy} onClick={() => setShowLanguageOptions(true)}>
							<Trans>Change</Trans>
						</Button>
					</div>
				)}
				{isImprove && (showLanguageOptions || (extractedCv && !languageDetected) || pdfError) && languageOptions}
				{!intent && (
					<ActionChoice
						disabled={!!busy}
						icon={<Icon name="pencil-simple" />}
						title={t({ context: "onboarding.method.write", message: "Write from scratch" })}
						description={t({
							context: "onboarding.method.writeHint",
							message: "We guide you section by section: basic information, experience, education and skills.",
						})}
						onClick={() => void manual()}
					/>
				)}
			</div>
			{(busy === "reading" || busy === "creating") && (
				<p role="status" className="flex items-center gap-2 type-body">
					<Spinner decorative />
					{busy === "reading" ? (
						<Trans context="onboarding.import.reading">Reading the file</Trans>
					) : (
						<Trans>Creating your CV</Trans>
					)}
				</p>
			)}
			<DialogFooter>
				<Button variant="secondary" disabled={busy === "creating"} onClick={close}>
					<Trans>Cancel</Trans>
				</Button>
				{intent === "create" && (
					<Button loading={busy === "creating"} onClick={() => void manual()}>
						<Trans context="onboarding.choice.createAction">Create CV</Trans>
					</Button>
				)}
				{extractedCv && (
					<Button loading={busy === "saving"} disabled={!!busy} onClick={() => void continueToReview()}>
						<Trans context="onboarding.import.continueToReview">Continue to review</Trans>
					</Button>
				)}
			</DialogFooter>
			{intent !== "create" && (
				<input
					ref={input}
					className="hidden"
					type="file"
					accept={nativeImportAccept}
					disabled={!!busy}
					aria-label={t`Choose a file to import`}
					onChange={(event) => {
						const file = event.target.files?.[0];
						event.target.value = "";
						if (file) void read(file);
					}}
				/>
			)}
		</DialogContent>
	);
}
