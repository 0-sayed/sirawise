import type { MasterFact, MasterFactInput } from "@reactive-resume/schema/career-master";
import z from "zod";
import { masterFactInputSchema } from "@reactive-resume/schema/career-master";
import { formatInterfaceDate } from "@/libs/locale";

export const sectionFields = {
	experience: ["company", "position", "location", "description"],
	education: ["school", "degree", "area", "grade", "location", "description"],
	skills: ["name", "proficiency"],
	languages: ["language", "fluency"],
	certifications: ["title", "issuer", "description"],
} as const;
export type Section = MasterFactInput["section"];
export const draftSchema = z.object({
	values: z.record(z.string(), z.string()),
	baseValues: z.record(z.string(), z.string()).optional(),
	profileRevision: z.number().int().nonnegative(),
	versions: z.array(
		z.object({
			id: z.string(),
			field: z.string(),
			expectedRevision: z.number().int().positive(),
			expectedDraftRevision: z.number().int().nonnegative(),
		}),
	),
	review: z.boolean(),
});
export type EntryDraft = z.infer<typeof draftSchema>;

export function parseCareerDate(value: string): Date | null {
	const match = /^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/u.exec(value);
	if (!match) return null;
	const date = new Date(`${match[1]}-${match[2]}-${match[3] || "01"}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}

function displayCareerDate(value: string, locale: string): string {
	const date = parseCareerDate(value);
	if (!date) return value;
	return formatInterfaceDate(date, locale, {
		timeZone: "UTC",
		year: "numeric",
		month: locale === "ar-SA" ? "long" : "short",
		...(value.length === "YYYY-MM-DD".length && { day: "numeric" }),
	});
}

export function formatFactValue(value: MasterFactInput["value"], presentLabel: string, locale?: string): string {
	const date = (part?: string | null) => (part && locale ? displayCareerDate(part, locale) : part);
	return typeof value === "string"
		? value
		: (value.raw ?? [date(value.start), value.present ? presentLabel : date(value.end)].filter(Boolean).join(" – "));
}

function dateFieldsKey(values: Record<string, string>): string {
	return JSON.stringify([values.start ?? "", values.end ?? "", values.present === "true"]);
}

export function initialDraft(facts: MasterFact[], profileRevision: number): EntryDraft {
	const values: Record<string, string> = {};
	for (const fact of facts) {
		const data = fact.proposedStructured ?? fact.structured;
		if (!data) continue;
		if (data.field === "dates") {
			values.start = data.value.start ?? "";
			values.end = data.value.end ?? "";
			values.present = String(data.value.present);
			if (data.value.raw !== undefined) {
				values.rawDates = data.value.raw;
				values.originalDateFields = dateFieldsKey(values);
			}
		} else values[data.field] = data.value;
	}
	return {
		values,
		baseValues: { ...values },
		profileRevision,
		review: false,
		versions: facts.flatMap((fact) => {
			const data = fact.proposedStructured ?? fact.structured;
			return data
				? [
						{
							id: fact.id,
							field: data.field,
							expectedRevision: fact.revision,
							expectedDraftRevision: fact.draftRevision,
						},
					]
				: [];
		}),
	};
}

export function mergeLatestDraft(previous: EntryDraft, facts: MasterFact[], profileRevision: number): EntryDraft {
	const latest = initialDraft(facts, profileRevision);
	const values = { ...latest.values };
	const dateFields = ["start", "end", "present", "rawDates", "originalDateFields"];
	for (const [field, value] of Object.entries(previous.values)) {
		if (!dateFields.includes(field) && (!previous.baseValues || value !== previous.baseValues[field]))
			values[field] = value;
	}
	// Keep dates and their raw source together when the user corrected or cleared them.
	const datesEdited = previous.baseValues
		? dateFieldsKey(previous.values) !== dateFieldsKey(previous.baseValues)
		: dateFields.some((field) => field in previous.values);
	if (datesEdited)
		for (const field of dateFields) {
			delete values[field];
			if (previous.values[field] !== undefined) values[field] = previous.values[field];
		}
	return { ...latest, values };
}

export function entryInputs(
	section: Section,
	entityId: string,
	values: Record<string, string>,
	existingFields: string[] = [],
): MasterFactInput[] {
	const fields = sectionFields[section];
	if (!values[fields[0]]?.trim()) throw new Error("An entry name is required");
	const inputs: unknown[] = fields
		.filter((field) => values[field]?.trim() || existingFields.includes(field))
		.map((field) => ({
			section,
			entityId,
			field,
			value: values[field] ?? "",
			source: { kind: "manual", id: entityId, quote: (values[field] ?? "").slice(0, 4000) },
		}));
	const raw = values.originalDateFields === dateFieldsKey(values) ? values.rawDates : undefined;
	if (values.start || values.end || values.present === "true" || raw !== undefined || existingFields.includes("dates"))
		inputs.push({
			section,
			entityId,
			field: "dates",
			value: {
				start: values.start || null,
				end: values.end || null,
				present: values.present === "true",
				...(raw !== undefined ? { raw } : {}),
			},
			source: {
				kind: "manual",
				id: entityId,
				quote: (raw ?? [values.start, values.end].filter(Boolean).join(" – ")).slice(0, 4000),
			},
		});
	return inputs.map((input) => masterFactInputSchema.parse(input));
}
