import type { ResumeData } from "@reactive-resume/schema/resume/data";

const labelledValues = [
	/(?<![\p{L}\p{M}\p{N}_])(?:date[ \t]+of[ \t]+birth|dob|تاريخ[ \t]+الميلاد|مواليد)(?:[ \t]*[:：#][ \t]*|[ \t]+)(\p{Nd}{4}[-/.]\p{Nd}{1,2}(?:[-/.]\p{Nd}{1,2})?|\p{Nd}{1,2}[-/.](?:\p{Nd}{1,2}[-/.])?\p{Nd}{2,4}|[\p{L}\p{M}]{3,14}\.?[ \t]+\p{Nd}{1,2}(?:st|nd|rd|th)?[,]?[ \t]+\p{Nd}{4}|\p{Nd}{1,2}[ \t]+[\p{L}\p{M}]{3,14}\.?[ \t]+\p{Nd}{4}|\p{Nd}{4})(?!\p{Nd})/dgiu,
	/(?<![\p{L}\p{M}\p{N}_])(?:حي|شارع)(?:[ \t]*[:：#][ \t]*|[ \t]+)([^\r\n;؛|<>{}[\]]+)/dgiu,
	/(?<![\p{L}\p{M}\p{N}_])(?:passport(?:[ \t]*(?:no\.?|number))?|(?:رقم[ \t]+)?جواز[ \t]+السفر)(?:[ \t]*[:：#][ \t]*|[ \t]+)(?=[\p{L}\p{Nd}-]*\p{Nd})([\p{L}\p{Nd}][\p{L}\p{Nd}-]{3,19})(?![\p{L}\p{N}-])/dgiu,
	/(?<![\p{L}\p{M}\p{N}_])(?:national[ \t]*id|iqama|(?:رقم[ \t]+)?(?:الهوية(?:[ \t]+الوطنية)?|الإقامة))(?:[ \t]*[:：#][ \t]*|[ \t]+)(\p{Nd}(?:[ \t-]*\p{Nd}){9})(?!\p{Nd})/dgiu,
	/(?<![\p{L}\p{M}\p{N}_])(?:full[ \t]+name|nationality|address|location|website|linkedin|portfolio|link|الاسم(?:[ \t]+الكامل)?|الجنسية|العنوان|الموقع|الرابط)[ \t]*[:：][ \t]*([^\r\n;؛|<>{}[\]]+)/dgiu,
	/(?:^|[;؛|])[ \t]*name[ \t]*[:：][ \t]*([^\r\n;؛|<>{}[\]]+)/dgimu,
	/(?<![\p{L}\p{M}\p{N}_])(?:P\.?[ \t]*O\.?[ \t]+Box|ص[ \t]*\.[ \t]*ب)(?:[ \t]*[:：#][ \t]*|[ \t]+)(\p{Nd}+)/dgiu,
];

export function labelledPersonalValues(text: string): { start: number; value: string }[] {
	// Only these two address labels can match without a colon or a decimal digit.
	if (!/[:：\p{Nd}]|حي|شارع/u.test(text)) return [];

	const matches = labelledValues
		.flatMap((pattern) =>
			Array.from(text.matchAll(pattern), (match) => {
				const raw = match[1] ?? "";
				const start = (match.indices?.[1]?.[0] ?? 0) + raw.length - raw.trimStart().length;
				return { start, value: raw.trim() };
			}),
		)
		.sort((a, b) => a.start - b.start || b.value.length - a.value.length);
	let end = 0;
	return matches.filter(({ start, value }) => {
		if (start < end || !value) return false;
		end = start + value.length;
		return true;
	});
}

export function resumePersonalValues(data: ResumeData): string[] {
	const basics = data.basics;
	return [
		basics?.name,
		basics?.email,
		basics?.phone,
		basics?.location,
		basics?.website?.url,
		...(basics?.customFields ?? []).flatMap(({ text }) => labelledPersonalValues(text).map(({ value }) => value)),
	].filter((value): value is string => typeof value === "string" && value.length > 0);
}

export function importPersonalValues(data: ResumeData, source: string): string[] {
	return [
		...new Set([...resumePersonalValues(data), ...labelledPersonalValues(source).map(({ value }) => value)]),
	].filter(Boolean);
}
