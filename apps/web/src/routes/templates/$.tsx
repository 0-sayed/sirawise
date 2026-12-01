import { Trans, useLingui } from "@lingui/react/macro";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createSampleResumeData } from "@reactive-resume/schema/resume/sample";
import { templateSchema } from "@reactive-resume/schema/templates";
import { createResumePdfBlob } from "@/features/resume/export/pdf-document";
import { createNoindexFollowMeta } from "@/libs/seo";

export const Route = createFileRoute("/templates/$")({
	component: TemplatePdfRoute,
	errorComponent: () => (
		<div>
			<Trans>Template not found</Trans>
		</div>
	),
	head: () => ({
		meta: [createNoindexFollowMeta()],
	}),
});

function TemplatePdfRoute() {
	const params = Route.useParams();
	const { i18n, t } = useLingui();
	const locale = i18n.locale;
	const template = templateSchema.parse(params._splat?.split(".")[0] ?? "azurill");
	const [url, setUrl] = useState<string>();

	useEffect(() => {
		let objectUrl: string | undefined;
		const controller = new AbortController();
		void createResumePdfBlob(
			createSampleResumeData(undefined, locale, templateSchema.options.indexOf(template) % 2 === 0 ? "female" : "male"),
			template,
		).then((blob) => {
			if (controller.signal.aborted) return;
			objectUrl = URL.createObjectURL(blob);
			setUrl(objectUrl);
		});
		return () => {
			controller.abort();
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		};
	}, [template, locale]);

	if (!url) return null;

	return (
		<iframe
			title={t`${template} template`}
			src={`${url}#toolbar=0`}
			style={{ height: "100svh", width: "100svw", border: "none" }}
		/>
	);
}
