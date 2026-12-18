import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { Template } from "@reactive-resume/schema/templates";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { buildMarkdown } from "@reactive-resume/resume/markdown";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { createResumePdfBlob } from "@/features/resume/export/pdf-document";
import { createPdfFirstPageImageUrl, releaseThumbnailUrls } from "@/features/resume/preview/pdf-thumbnail";

const QUERY_KEY = "template-thumbnail";
// Twice the gallery card (about 172 × 243 CSS px), so thumbnails stay sharp on high-density screens.
const SIZE = { width: 344, height: 486 };

let queue: Promise<unknown> = Promise.resolve();

const whenIdle = () =>
	new Promise<void>((resolve) => {
		if ("requestIdleCallback" in window) window.requestIdleCallback(() => resolve(), { timeout: 2000 });
		else setTimeout(resolve, 50);
	});

/** Renders one thumbnail at a time, when the browser is idle, so they never compete with the page. */
function enqueue<T>(signal: AbortSignal, task: () => Promise<T>): Promise<T> {
	const run = queue
		.then(() => {
			signal.throwIfAborted();
			return whenIdle();
		})
		.then(task);
	queue = run.catch(() => undefined);
	return run;
}

/** FNV-1a over the content, so a thumbnail re-renders only when the resume changes. */
function fingerprint(data: ResumeData) {
	const text = JSON.stringify({ ...data, metadata: { ...data.metadata, template: null } });
	let hash = 0x811c9dc5;
	for (let index = 0; index < text.length; index++) {
		hash ^= text.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(36);
}

/**
 * A template's first page rendered from the user's own content, font and colour. Cached by template and
 * content; until it's ready the gallery shows the template's sample image, so the grid never jumps.
 */
export function useTemplateThumbnail(template: Template, data: ResumeData, enabled: boolean) {
	const queryClient = useQueryClient();
	const hash = fingerprint(data);
	// New resumes inherit account details; those alone don't show a template's section layout.
	// Route malformed draft data through the thumbnail query so its sample image remains usable.
	let content: boolean | { error: unknown };
	try {
		content = Boolean(
			buildMarkdown({ ...data, basics: defaultResumeData.basics }).trim() || (!data.picture.hidden && data.picture.url),
		);
	} catch (error) {
		content = { error };
	}
	const shouldFetch = enabled && content !== false;

	useEffect(() => {
		releaseThumbnailUrls(queryClient, QUERY_KEY);
	}, [queryClient]);
	useEffect(() => {
		if (!shouldFetch) return;
		return () => {
			void queryClient.cancelQueries({ queryKey: [QUERY_KEY, template, hash], exact: true });
		};
	}, [shouldFetch, queryClient, template, hash]);

	return useQuery({
		queryKey: [QUERY_KEY, template, hash],
		queryFn: ({ signal }) => {
			if (typeof content === "object") throw content.error;
			return enqueue(signal, async () => {
				signal.throwIfAborted();
				const pdf = await createResumePdfBlob(
					{ ...data, metadata: { ...data.metadata, template } },
					undefined,
					undefined,
					{ signal, priority: "thumbnail" },
				);
				signal.throwIfAborted();
				return createPdfFirstPageImageUrl(pdf, SIZE, signal);
			});
		},
		enabled: shouldFetch,
		staleTime: Number.POSITIVE_INFINITY,
		gcTime: 5 * 60 * 1000,
		// Keep the previous image while the content changes, so thumbnails don't flash back to the sample.
		placeholderData: (previous) => (content === true ? previous : undefined),
	});
}
