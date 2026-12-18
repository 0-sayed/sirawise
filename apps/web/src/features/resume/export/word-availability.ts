import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { isResumeDocxEligible } from "@reactive-resume/resume/export-sections";

export type WordAvailability = "available" | "ineligible" | "gated";

export function getWordAvailability(data: ResumeData, enabled: boolean): WordAvailability {
	if (!enabled) return "gated";
	return isResumeDocxEligible(data) ? "available" : "ineligible";
}

export function wordRequirements() {
	return t({
		context: "export.format.docx.ineligible",
		message: "Word requires single-column Onyx and a CV in Arabic (Saudi Arabia) or English (United States).",
	});
}
