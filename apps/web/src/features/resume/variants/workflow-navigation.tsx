import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link, linkOptions } from "@tanstack/react-router";
import z from "zod";
import { ActionGroup } from "@reactive-resume/ui/components/action-group";
import { BackNavigation } from "@reactive-resume/ui/components/back-navigation";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { EDITOR_MODES } from "../editor/store";

export const cvWorkflowSearch = z.object({
	origin: z
		.enum([...EDITOR_MODES, "guided"])
		.optional()
		.catch(undefined),
});
export type CvWorkflowOrigin = z.output<typeof cvWorkflowSearch>["origin"];

export function cvWorkflowActions(resumeId: string, origin: CvWorkflowOrigin) {
	const params = { resumeId };
	const search = { origin };
	return [
		{
			icon: "translate",
			label: t`Translate CV`,
			link: linkOptions({ to: "/dashboard/resumes/$resumeId/languages", params, search }),
		},
		{
			icon: "briefcase",
			label: t({ message: "Tailor to a job", context: "jobs.tailoring.start" }),
			link: linkOptions({ to: "/dashboard/resumes/$resumeId/job", params, search }),
		},
	] as const;
}

export function CvWorkflowActions({ resumeId, origin }: { resumeId: string; origin: CvWorkflowOrigin }) {
	return (
		<ActionGroup>
			{cvWorkflowActions(resumeId, origin).map(({ icon, label, link }) => (
				<Link key={icon} {...link} className={buttonVariants({ variant: "secondary" })}>
					<Icon name={icon} />
					{label}
				</Link>
			))}
		</ActionGroup>
	);
}

export function cvWorkflowReturn(resumeId: string, origin: CvWorkflowOrigin) {
	if (origin === "guided")
		return linkOptions({ to: "/builder/$resumeId/guided/$step", params: { resumeId, step: "review" } });
	if (origin)
		return linkOptions({
			to: "/builder/$resumeId",
			params: { resumeId },
			search: { mode: origin === "write" ? undefined : origin },
		});
	return linkOptions({ to: "/dashboard" });
}

export function CvWorkflowBack({ resumeId, origin }: { resumeId: string; origin: CvWorkflowOrigin }) {
	return (
		<BackNavigation render={<Link {...cvWorkflowReturn(resumeId, origin)} />}>
			{origin ? <Trans context="atsGuide.backToCv">Back to your CV</Trans> : <Trans>Back to documents</Trans>}
		</BackNavigation>
	);
}
