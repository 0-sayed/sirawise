import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { SummaryReview } from "../../variants/summary-review";
import { RichTextEditor } from "./rich-text-editor";
import { useCurrentBuilderResumeSelector, useUpdateResumeData } from "@/features/resume/builder/draft";

/** The summary: one rich text, with the guidance the spec gives. Improve joins it in M10. */
export function SummaryEditor({
	locked,
	showReview = true,
	inlineToolbar = false,
}: {
	locked: boolean;
	showReview?: boolean;
	inlineToolbar?: boolean;
}) {
	const content = useCurrentBuilderResumeSelector((resume) => resume.data.summary.content);
	const updateResumeData = useUpdateResumeData();

	return (
		<>
			<RichTextEditor
				label={t`Summary`}
				value={content}
				disabled={locked}
				allowImprove={showReview}
				inlineToolbar={inlineToolbar}
				hint={<Trans>2–3 sentences reads best</Trans>}
				onChange={(html) =>
					updateResumeData(
						(draft) => {
							draft.summary.content = html;
						},
						{ coalesceKey: "summary.content" },
					)
				}
			/>
			{(showReview || locked) && <SummaryReview locked={locked} />}
		</>
	);
}
