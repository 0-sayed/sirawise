import { Trans, useLingui } from "@lingui/react/macro";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { createSampleResumeData } from "@reactive-resume/schema/resume/sample";
import { templateSchema } from "@reactive-resume/schema/templates";
import { PublicShell } from "@/features/help/public-shell";
import { PdfViewer } from "@/features/resume/public/pdf-viewer";
import { createNoindexFollowMeta } from "@/libs/seo";

export const Route = createFileRoute("/templates/$")({
	component: TemplatePdfRoute,
	errorComponent: () => (
		<PublicShell focused title={<Trans>Template not found</Trans>}>
			{null}
		</PublicShell>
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
	const sample = useMemo(() => {
		const data = createSampleResumeData(
			undefined,
			locale,
			templateSchema.options.indexOf(template) % 2 === 0 ? "female" : "male",
		);
		data.metadata.template = template;
		return data;
	}, [locale, template]);

	return (
		<PublicShell title={t`${template} template`}>
			<PdfViewer data={sample} className="mx-auto w-full max-w-3xl shadow-e2" />
		</PublicShell>
	);
}
