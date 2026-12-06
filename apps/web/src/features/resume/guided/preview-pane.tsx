import type { EditorIdentity } from "../editor/store";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { useResumeStore } from "../builder/draft";
import { usePageScale } from "../editor/chrome";
import { ResumePreview } from "../preview/preview";

type PreviewPaneProps = { sample?: ResumeData; revision?: EditorIdentity | undefined };

export function GuidedPreviewPane({ sample, revision }: PreviewPaneProps) {
	const format = useResumeStore((state) => state.resume?.data.metadata.page.format ?? "a4");
	const identity = useResumeStore((state) => state.resumeId);
	const [zoomed, setZoomed] = useState(false);
	const { canvasRef, fitScale } = usePageScale(sample?.metadata.page.format ?? format, { fitHeight: Boolean(sample) });

	return (
		<section
			data-slot="cv-canvas"
			aria-label={sample ? t`Sample CV` : t`CV preview`}
			className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-2xl border border-line bg-stage"
		>
			<div className="flex items-center justify-between gap-2 border-b border-line bg-chrome px-4 py-2 type-label">
				<span className="flex items-center gap-2">
					<Icon name="file-pdf" />
					{sample ? <Trans>Sample CV</Trans> : <Trans>Live preview</Trans>}
				</span>
				{revision ? (
					<Button type="button" variant="quiet" size="compact" onClick={() => setZoomed(!zoomed)}>
						<Icon name={zoomed ? "magnifying-glass-minus" : "magnifying-glass-plus"} />
						{zoomed ? <Trans>Fit page to width</Trans> : <Trans>Zoom in</Trans>}
					</Button>
				) : (
					<span dir="ltr">PDF</span>
				)}
			</div>
			<div
				ref={canvasRef}
				role="region"
				// oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrollable region must be reachable by keyboard.
				tabIndex={0}
				aria-label={t`CV pages`}
				className="min-w-0 overflow-auto py-4"
				data-slot="guided-preview-pages"
			>
				<ResumePreview
					key={revision ? JSON.stringify(revision) : (identity ?? "sample")}
					identity={revision}
					data={sample}
					pageLayout="vertical"
					pageScale={revision && zoomed ? Math.max(1, fitScale * 1.25) : Math.max(0.25, fitScale)}
					className="mx-auto w-fit"
					pageClassName="rounded-none shadow-page"
				/>
			</div>
		</section>
	);
}
