import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { UiLocale } from "@reactive-resume/utils/locale";
import { stripHtml } from "@reactive-resume/utils/string";
import { validateEmail, validateUrl } from "../editor/write/fields";
import { isDraftEntry } from "../editor/write/model";

export const guidedSteps = ["job-title", "contact", "experience", "education", "skills", "summary", "review"] as const;
export type GuidedStep = (typeof guidedSteps)[number];
export const firstGuidedStep = guidedSteps[0];

export function guidedResumeDestination(resumeId: string, locale: UiLocale) {
	return {
		to: "/builder/$resumeId/guided/$step",
		params: { resumeId, step: firstGuidedStep },
		search: { locale },
	} as const;
}

export function parseGuidedStep(value: unknown): GuidedStep | undefined {
	return guidedSteps.find((step) => step === value);
}

export function guidedNeighbors(step: GuidedStep) {
	const index = guidedSteps.indexOf(step);
	return { previous: guidedSteps[index - 1], next: guidedSteps[index + 1] };
}
export const hasContactName = (value: string) => Boolean(value.trim());

export function guidedProgress(data: ResumeData): Record<GuidedStep, boolean> {
	const { basics, sections, summary } = data;
	const hasEntry = (type: "experience" | "projects" | "education" | "skills") => {
		const section = sections[type];
		return !section.hidden && section.items.some((entry) => !entry.hidden && !isDraftEntry(type, entry));
	};
	return {
		"job-title": Boolean(basics.headline.trim()),
		contact: Boolean(
			hasContactName(basics.name) &&
			basics.email.trim() &&
			!validateEmail(basics.email) &&
			!validateUrl(basics.website.url),
		),
		experience: hasEntry("experience") || hasEntry("projects"),
		education: hasEntry("education"),
		skills: hasEntry("skills"),
		summary: !summary.hidden && Boolean(stripHtml(summary.content).trim()),
		review: false,
	};
}
