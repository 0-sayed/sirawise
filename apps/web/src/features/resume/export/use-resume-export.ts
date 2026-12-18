import type { EditorIdentity } from "../editor/store";
import type { PublicResumePdfOptions } from "@/features/resume/public/public-pdf";
import type { ResumeExportTarget } from "@reactive-resume/resume/export-sections";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { ActionFeedbackState } from "@reactive-resume/ui/components/action-feedback";
import { t } from "@lingui/core/macro";
import { isEqual } from "es-toolkit";
import { useCallback, useRef, useState } from "react";
import { buildOdt } from "@reactive-resume/odt";
import { getResumeSectionTitle } from "@reactive-resume/pdf/section-title";
import { getResumeExportData, isResumeDocxEligible } from "@reactive-resume/resume/export-sections";
import { buildMarkdown } from "@reactive-resume/resume/markdown";
import { toast } from "@reactive-resume/ui/components/toast";
import { downloadWithAnchor } from "@reactive-resume/utils/file";
import { savePendingChanges, useResumeStore } from "../builder/draft";
import { useEditorStore, sameEditorIdentity } from "../editor/store";
import { getPdfArtifact } from "./pdf-artifact";
import { createResumePdfBlob } from "./pdf-document";
import { resolvePublicResumePdfBlob } from "@/features/resume/public/public-pdf";
import { runPersonalRequest } from "@/libs/browser-storage";
import { getLostCharactersMessage, getReadableErrorMessage } from "@/libs/error-message";
import { client } from "@/libs/orpc/client";
import { createSectionTitleResolverForLocale } from "@/libs/resume/section-title-locale";

/**
 * Section titles are stored empty by default and resolved (locale-aware) at render time. PDF does
 * this via an injected resolver; DOCX, ODT and Markdown reuse the same resolution here so their
 * section headings aren't blank. Returns a `(sectionId) => title` function.
 */
const createSectionTitleResolver = async (data: ResumeData) => {
	const resolveSectionTitle = await createSectionTitleResolverForLocale(data.metadata.page.locale);
	const dataWithResolver = { ...data, resolveSectionTitle };
	return (sectionId: string) => getResumeSectionTitle(dataWithResolver, sectionId);
};

// ponytail: loosened from Resume to Pick so public-resume (where name may be "" for non-owners) can reuse
type ExportableResume = {
	id?: string;
	name: string;
	slug: string;
	data: ResumeData;
};

type UseResumeExportOptions = {
	publicResumePdf?: PublicResumePdfOptions;
};

type DownloadPdfOptions = {
	includeCoverLetterHeader?: boolean;
};

export type ExportFormat = "pdf" | "docx" | "odt" | "md" | "json";

// Characters Windows and macOS won't take in a file name.
const UNSAFE_FILE_NAME_CHARACTERS = /[\\/:*?"<>|]/g;

/** A file name as the user typed it, minus the characters file systems reject. */
export const sanitizeFileName = (value: string) => value.replace(UNSAFE_FILE_NAME_CHARACTERS, "").trim();

/** Normalize a PDF stem while preserving letters and legitimate joining characters. */
export function normalizePdfFileNameStem(value: string, fallback: string): string {
	return normalizeExportFileNameStem(value, fallback);
}

export function normalizeExportFileNameStem(value: string, fallback: string): string {
	const suffix = /(?:\.(?:pdf|docx)[. ]*)+$/i;
	const clean = (text: string) =>
		sanitizeFileName(
			Array.from(text)
				.filter((character) => {
					const code = character.codePointAt(0) ?? 0;
					return (
						code > 31 &&
						!(code >= 127 && code <= 159) &&
						code !== 0x061c &&
						code !== 0x200e &&
						code !== 0x200f &&
						!(code >= 0x202a && code <= 0x202e) &&
						!(code >= 0x2066 && code <= 0x2069)
					);
				})
				.join(""),
		)
			.replace(/[. ]+$/g, "")
			.replace(suffix, "")
			.replace(/[. ]+$/g, "")
			.trim();
	return clean(value) || clean(fallback) || "Resume";
}

const DOCX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Request the acknowledged CV from the owner-scoped export service. */
export async function downloadWordExport(
	resume: ExportableResume,
	filename: string,
	isActive: () => boolean = () => true,
): Promise<boolean> {
	const initial = useResumeStore.getState();
	const { ownerId, resumeId } = initial;
	if (!ownerId || !resumeId || resumeId !== resume.id || !initial.resume || !isResumeDocxEligible(initial.resume.data))
		throw new Error(t`Word export is not available.`);
	if (
		!isEqual(initial.resume.data, resume.data) ||
		initial.recoveryDraft ||
		initial.saveStatus === "conflict" ||
		!(await savePendingChanges(resumeId))
	)
		throw new Error(t`The document changed. Try again.`);

	const active = useResumeStore.getState();
	const { acknowledgedUpdatedAt, editGeneration } = active;
	if (
		active.ownerId !== ownerId ||
		active.resume?.id !== resumeId ||
		!acknowledgedUpdatedAt ||
		editGeneration !== initial.editGeneration ||
		!isEqual(active.resume.data, resume.data)
	)
		throw new Error(t`The document changed. Try again.`);

	const identity = { ownerId, resumeId, baseRevision: acknowledgedUpdatedAt.toISOString(), editGeneration };
	const requireCurrentRevision = () => {
		const current = useResumeStore.getState();
		if (
			current.ownerId !== ownerId ||
			current.resume?.id !== resumeId ||
			current.acknowledgedUpdatedAt?.toISOString() !== identity.baseRevision ||
			current.editGeneration !== editGeneration ||
			current.recoveryDraft ||
			(current.saveStatus !== "idle" && current.saveStatus !== "saved") ||
			!sameEditorIdentity(identity, useEditorStore.getState().identity)
		)
			throw new Error(t`The document changed. Try again.`);
	};
	if ((await client.flags.get()).resumeDocxAvailable !== true) throw new Error(t`Word export is not available.`);
	requireCurrentRevision();
	if (!isActive()) return false;
	const query = new URLSearchParams({ revision: identity.baseRevision });
	const blob = await runPersonalRequest(async (signal) => {
		const response = await fetch(`/api/openapi/resumes/${encodeURIComponent(resumeId)}/exports/docx?${query}`, {
			credentials: "same-origin",
			signal,
		});
		if (response.status === 403) throw new Error(t`Word export is not available.`);
		if (response.status === 409) throw new Error(t`The document changed. Try again.`);
		if (!response.ok) throw new Error(t`Could not generate the DOCX. Please try again.`);
		const file = await response.blob();
		if (file.type !== DOCX_MEDIA_TYPE || file.size < 4)
			throw new Error(t`Could not generate the DOCX. Please try again.`);
		return file;
	});
	if (!isActive()) return false;
	requireCurrentRevision();
	downloadWithAnchor(blob, filename);
	return true;
}

/**
 * "First-Last-Resume" (or "First-Last-Cover-Letter"): recruiters see this name. Without a name on the
 * resume it falls back to the document's name.
 */
export function getDefaultFileName(resume: ExportableResume, target: ResumeExportTarget = "resume") {
	const words = (text: string) => sanitizeFileName(text).split(/\s+/).filter(Boolean);
	const person = words(resume.data.basics.name);
	const cvName = resume.data.metadata.page.locale.split("-")[0] === "ar" ? "سيرة-ذاتية" : "Resume";
	const suffix = target === "cover-letter" ? ["Cover", "Letter"] : [cvName];
	if (person.length > 0) return [...person, ...suffix].join("-");
	return [...words(resume.name || resume.slug), ...(target === "cover-letter" ? suffix : [])].join("-") || cvName;
}

// The file still downloads, with "?" for each character no font can draw.
const warnLostCharacters = (characters: string[]) =>
	toast.add({ type: "warning", id: "pdf-lost-characters", description: getLostCharactersMessage(characters) });

/** Builds one export file. It throws when the file can't be made, so each caller decides how to say so. */
export async function createExportFile(
	resume: ExportableResume,
	format: ExportFormat,
	target: ResumeExportTarget = "resume",
	options?: DownloadPdfOptions,
	expectedIdentity?: EditorIdentity,
): Promise<Blob> {
	if (format === "json") {
		return new Blob([JSON.stringify(resume.data, null, 2)], { type: "application/json" });
	}

	if (format === "docx") throw new Error(t`Word export is not available.`);
	const data = getResumeExportData(resume.data, target);
	if (format === "pdf") {
		const active = useResumeStore.getState();
		if (
			target === "resume" &&
			((active.resumeId === resume.id && (active.saveStatus === "conflict" || active.recoveryDraft)) ||
				(expectedIdentity && !sameEditorIdentity(expectedIdentity, useEditorStore.getState().identity)))
		)
			throw new Error(t`The document changed. Try again.`);
		if (target === "resume" && active.ownerId && active.resumeId && active.resumeId === resume.id) {
			if (!active.acknowledgedUpdatedAt || !isEqual(active.resume?.data, resume.data))
				throw new Error(t`The document changed. Try again.`);
			const identity = {
				ownerId: active.ownerId,
				resumeId: active.resumeId,
				baseRevision: active.acknowledgedUpdatedAt.toISOString(),
				editGeneration: active.editGeneration,
			};
			const artifact = await getPdfArtifact({ identity, data: resume.data });
			if (
				!sameEditorIdentity(identity, useEditorStore.getState().identity) ||
				useResumeStore.getState().saveStatus === "conflict" ||
				useResumeStore.getState().recoveryDraft
			)
				throw new Error(t`The document changed. Try again.`);
			if (artifact.lostCharacters) warnLostCharacters(artifact.lostCharacters);
			return artifact.blob;
		}
		return createResumePdfBlob(data, undefined, target === "cover-letter" ? options : undefined, {
			onLostCharacters: warnLostCharacters,
		});
	}

	const resolveTitle = await createSectionTitleResolver(data);
	if (format === "md") return new Blob([buildMarkdown(data, resolveTitle)], { type: "text/markdown" });
	if (format === "odt") return buildOdt(data, resolveTitle);
	throw new Error(t`Word export is not available.`);
}

/** Hand off one download only while its caller and selected document are current. */
export async function downloadResumeFile(
	resume: ExportableResume,
	format: "pdf" | "docx",
	filename: string,
	isActive: () => boolean,
	identity?: EditorIdentity,
): Promise<boolean> {
	if (identity && !sameEditorIdentity(identity, useEditorStore.getState().identity))
		throw new Error(t`The document changed. Try again.`);
	if (format === "docx") return downloadWordExport(resume, filename, isActive);
	const blob = await createExportFile(resume, "pdf", "resume", undefined, identity);
	if (!isActive()) return false;
	if (identity && !sameEditorIdentity(identity, useEditorStore.getState().identity))
		throw new Error(t`The document changed. Try again.`);
	downloadWithAnchor(blob, filename);
	return true;
}

/** Prints a PDF blob through a hidden iframe; if the browser blocks that, opens it in a new tab instead. */
function printPdf(blob: Blob) {
	const url = URL.createObjectURL(blob);
	// ponytail: print the generated PDF via a hidden iframe (reliable in Chromium). If the browser
	// blocks iframe printing, fall back to opening the PDF in a new tab so the user can print manually.
	const iframe = document.createElement("iframe");
	iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
	iframe.src = url;
	iframe.onload = () => {
		try {
			iframe.contentWindow?.focus();
			iframe.contentWindow?.print();
		} catch {
			window.open(url, "_blank", "noopener");
		}
		setTimeout(() => {
			iframe.remove();
			URL.revokeObjectURL(url);
		}, 60_000);
	};
	document.body.appendChild(iframe);
}

/** One-click exports that report their own progress and failures in toasts (the bar, ⌘P, public pages). */
export function useResumeExport(resume: ExportableResume | undefined, exportOptions: UseResumeExportOptions = {}) {
	const [exportState, setExportState] = useState<"idle" | "generating" | "ready" | "failed" | "printing">("idle");
	const inFlight = useRef(false);
	const isExporting = exportState === "generating" || exportState === "printing";
	const downloadState: ActionFeedbackState = isExporting
		? "pending"
		: exportState === "ready"
			? "ready"
			: exportState === "failed"
				? "failed"
				: "idle";

	const onDownloadJSON = useCallback(async () => {
		if (!resume) return;
		try {
			downloadWithAnchor(await createExportFile(resume, "json"), `${getDefaultFileName(resume)}.json`);
		} catch {
			toast.add({ type: "error", description: t`Could not generate the JSON. Please try again.` });
		}
	}, [resume]);

	const onDownloadMarkdown = useCallback(async () => {
		if (!resume) return;
		try {
			const blob = await createExportFile(resume, "md");
			downloadWithAnchor(blob, `${getDefaultFileName(resume)}.md`);
		} catch {
			toast.add({ type: "error", description: t`Could not generate the Markdown. Please try again.` });
		}
	}, [resume]);

	const onDownloadDOCX = useCallback(async () => {
		if (!resume || exportOptions.publicResumePdf || inFlight.current) return;
		inFlight.current = true;
		setExportState("generating");
		try {
			const name = normalizeExportFileNameStem(getDefaultFileName(resume), "Resume");
			const downloaded = await downloadWordExport(resume, `${name}.docx`);
			setExportState(downloaded ? "ready" : "idle");
		} catch (error) {
			setExportState("failed");
			toast.add({
				type: "error",
				description: getReadableErrorMessage(error, t`Could not generate the DOCX. Please try again.`),
			});
		} finally {
			inFlight.current = false;
		}
	}, [exportOptions.publicResumePdf, resume]);

	const onDownloadPDF = useCallback(async () => {
		if (!resume || inFlight.current) return;
		inFlight.current = true;
		const toastId = toast.add({
			type: "loading",
			description: t`Generating your PDF...`,
		});
		setExportState("generating");
		const makeBlob = () =>
			exportOptions.publicResumePdf
				? resolvePublicResumePdfBlob({ data: resume.data, ...exportOptions.publicResumePdf })
				: createExportFile(resume, "pdf");
		try {
			const blob = await makeBlob();
			downloadWithAnchor(blob, `${getDefaultFileName(resume)}.pdf`);
			setExportState("ready");
			if (exportOptions.publicResumePdf) {
				// Statistics are best effort and must not delay or fail a completed browser download.
				void client.resume.statistics.recordDownload(exportOptions.publicResumePdf.publicResume).catch(() => undefined);
			}
		} catch (error) {
			setExportState("failed");
			toast.add({
				type: "error",
				description: getReadableErrorMessage(error, t`Could not generate the PDF. Please try again.`),
			});
		}
		inFlight.current = false;
		toast.close(toastId);
	}, [exportOptions.publicResumePdf, resume]);

	const onPrint = useCallback(async () => {
		if (!resume || inFlight.current) return;
		inFlight.current = true;
		const toastId = toast.add({ type: "loading", description: t`Preparing your resume for printing...` });
		setExportState("printing");
		const makeBlob = () =>
			exportOptions.publicResumePdf
				? resolvePublicResumePdfBlob({ data: resume.data, ...exportOptions.publicResumePdf })
				: createExportFile(resume, "pdf");
		try {
			printPdf(await makeBlob());
		} catch (error) {
			toast.add({
				type: "error",
				description: getReadableErrorMessage(error, t`Could not prepare your resume for printing. Please try again.`),
			});
		}
		inFlight.current = false;
		setExportState("idle");
		toast.close(toastId);
	}, [exportOptions.publicResumePdf, resume]);

	return { onDownloadJSON, onDownloadMarkdown, onDownloadDOCX, onDownloadPDF, onPrint, isExporting, downloadState };
}
