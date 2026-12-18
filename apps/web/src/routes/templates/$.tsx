import { useLingui } from "@lingui/react/macro";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useMemo } from "react";
import { createSampleResumeData } from "@reactive-resume/schema/resume/sample";
import { templateSchema } from "@reactive-resume/schema/templates";
import { NotFoundScreen } from "@/components/layout/not-found-screen";
import { PublicShell } from "@/features/help/public-shell";
import { PdfViewer } from "@/features/resume/public/pdf-viewer";
import { createNoindexFollowMeta } from "@/libs/seo";

export const Route = createFileRoute("/templates/$")({
	component: TemplatePdfRoute,
	loader: ({ params }) => {
		const template = templateSchema.safeParse(params._splat?.replace(/\.pdf$/, "") ?? "azurill");
		if (!template.success) throw notFound();
		return template.data;
	},
	notFoundComponent: NotFoundScreen,
	head: () => ({
		meta: [createNoindexFollowMeta()],
	}),
});

function TemplatePdfRoute() {
	const template = Route.useLoaderData();
	const { i18n, t } = useLingui();
	const locale = i18n.locale;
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
