import type { SectionTitleResolver } from "./builder";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { Packer } from "docx";
import { parseResumeData } from "@reactive-resume/schema/resume/data";
import { localizeResumeEntries } from "@reactive-resume/schema/resume/entry-options";
import { buildDocument } from "./builder";

/**
 * Builds a DOCX file from resume data and returns it as a Blob. Pass `resolveTitle` to fill in
 * locale-aware section headings (titles are stored empty and resolved at render time).
 */
// oxlint-disable-next-line require-await -- keep synchronous renderer errors on the public Promise rejection path.
export async function buildDocx(
	data: ResumeData,
	resolveTitle?: SectionTitleResolver,
	options?: { profile: "a05" },
): Promise<Blob> {
	const doc = buildDocument(localizeResumeEntries(parseResumeData(data)), resolveTitle, options?.profile === "a05");
	return Packer.toBlob(doc);
}
