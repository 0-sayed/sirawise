import type { Basics } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { SectionCard, SectionCardTitle } from "@reactive-resume/ui/components/section-card";
import { useCurrentBuilderResumeSelector, useUpdateResumeData } from "../builder/draft";
import { DocumentLanguageField } from "../editor/design/style-groups";
import { TextField, validateEmail, validateUrl } from "../editor/write/fields";
import { SummaryEditor } from "../editor/write/summary-editor";
import { GuidedEntries } from "./entry-list";
import { hasContactName } from "./step-model";
import { orpc } from "@/libs/orpc/client";

export function guidedStepLabels() {
	return {
		"job-title": t`Job title`,
		contact: t`Contact details`,
		experience: t`Experience`,
		education: t`Education`,
		skills: t`Skills`,
		summary: t`Professional summary`,
		review: t`Review and download`,
	};
}

export const validateHeadline = (value: string) => (value.trim() ? undefined : t`Enter a job title to continue.`);

type StepFieldsProps = { showValidation: boolean };

export function JobTitleFields({ showValidation }: StepFieldsProps) {
	const { basics, write } = useGuidedBasics();
	return (
		<div className="grid gap-4">
			<TextField
				label={<Trans>Job title</Trans>}
				name="headline"
				dir="auto"
				autoComplete="organization-title"
				placeholder={t`For example, Accountant`}
				value={basics.headline}
				onChange={(value) => write("headline", value)}
				validate={validateHeadline}
				showValidation={showValidation}
			/>
			<DocumentLanguageField guided />
		</div>
	);
}

export function ContactFields({ showValidation }: StepFieldsProps) {
	const { basics, write, update } = useGuidedBasics();
	return (
		<div className="grid gap-3 sm:grid-cols-2">
			<TextField
				label={<Trans>Full name</Trans>}
				name="name"
				dir="auto"
				autoComplete="name"
				wide
				value={basics.name}
				aria-required="true"
				validate={(value) => (hasContactName(value) ? undefined : t`Enter a name.`)}
				showValidation={showValidation}
				onChange={(value) => write("name", value)}
			/>
			<TextField
				label={<Trans>Email address</Trans>}
				name="email"
				type="email"
				dir="ltr"
				autoComplete="email"
				wide
				value={basics.email}
				validate={validateEmail}
				showValidation={showValidation}
				onChange={(value) => write("email", value)}
			/>
			<TextField
				label={<Trans>Phone (optional)</Trans>}
				name="phone"
				type="tel"
				dir="ltr"
				autoComplete="tel"
				value={basics.phone}
				onChange={(value) => write("phone", value)}
			/>
			<TextField
				label={<Trans>City (optional)</Trans>}
				name="location"
				dir="auto"
				autoComplete="address-level2"
				value={basics.location}
				onChange={(value) => write("location", value)}
			/>
			<TextField
				label={<Trans>Professional link (optional)</Trans>}
				name="website"
				inputMode="url"
				dir="ltr"
				autoComplete="url"
				placeholder="https://"
				wide
				value={basics.website.url}
				validate={validateUrl}
				showValidation={showValidation}
				onChange={(url) =>
					update(
						(draft) => {
							draft.basics.website.url = url;
						},
						{ coalesceKey: "basics.website" },
					)
				}
			/>
		</div>
	);
}

export function ExperienceFields({ locked }: { locked: boolean }) {
	return (
		<div className="grid gap-4">
			<GuidedEntries type="experience" locked={locked} />
			<section aria-labelledby="guided-projects-title" className="grid gap-2">
				<h2 id="guided-projects-title" className="type-section">
					<Trans>Projects (optional)</Trans>
				</h2>
				<GuidedEntries type="projects" locked={locked} />
			</section>
		</div>
	);
}

export function SummaryFields({ locked }: { locked: boolean }) {
	const availability = useQuery({ ...orpc.ai.availability.queryOptions(), enabled: !locked });
	return (
		<div className="grid gap-4">
			<SummaryEditor locked={locked} inlineToolbar showReview={!locked && availability.data?.state === "ready"} />
			<SectionCard variant="compact" className="bg-raised">
				<SectionCardTitle>
					<Trans>Example structure</Trans>
				</SectionCardTitle>
				<p className="type-body text-ink-2">
					<Trans>“[Your role] with experience in [your field]. I use [a skill] to [achieve a result].”</Trans>
				</p>
			</SectionCard>
		</div>
	);
}

function useGuidedBasics() {
	const basics = useCurrentBuilderResumeSelector((resume) => resume.data.basics);
	const update = useUpdateResumeData();
	const write = (key: keyof Pick<Basics, "headline" | "name" | "email" | "phone" | "location">, value: string) =>
		update(
			(draft) => {
				draft.basics[key] = value;
			},
			{ coalesceKey: `basics.${key}` },
		);
	return { basics, write, update };
}
