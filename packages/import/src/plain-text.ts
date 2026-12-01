import type { DocxLine } from "./docx-text";
import type { PdfParagraph } from "./pdf-paragraphs";
import type { ResumeData, SectionType } from "@reactive-resume/schema/resume/data";
import { normalizeSectionHeading, standardSectionHeadings } from "@reactive-resume/resume/ats";
import { parseResumeData } from "@reactive-resume/schema/resume/data";
import { readLegacyDates } from "@reactive-resume/schema/resume/dates";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { isGregorianMonthName, parsePeriod, parseSingleDate } from "@reactive-resume/schema/resume/period";
import {
	generateId,
	normalizeArabicPresentationForms,
	normalizeNumericDigits,
	removeArabicDiacritics,
} from "@reactive-resume/utils/string";
import { BULLET_PATTERN, toDocxHtml, toHtml, toHtmlBlocks, TYPED_HYPHEN_PATTERN } from "./html";
import { normalizeImportedText } from "./normalize";

export type ImportReviewIssue = {
	field: "name" | "headline" | "location" | "position" | "company" | "phone" | "dates" | "description";
	sourcePage?: number;
	source: string;
	section?: "basics" | "experience";
	entryIndex?: number;
	/** Half-open line range in the original Word text, before normalization. */
	sourceLines?: { start: number; end: number };
};
type ImportOptions = {
	locale?: string;
	onUncertain?: (issue: ImportReviewIssue) => void;
	preserveListBlocks?: boolean;
};
type PdfImportOptions = ImportOptions & { firstPageHeight?: number };
type SourceDocxLine = DocxLine & { sourceLine: number };
type HeaderLine = { text: string; unit?: PdfParagraph | undefined; word?: SourceDocxLine | undefined };

type SectionKey = SectionType | "summary";

type Segment = {
	key: SectionKey | null;
	title: string;
	lines: string[];
	startLine: number;
	pdfUnits?: PdfParagraph[];
	wordLines?: SourceDocxLine[];
};

type RawEntry = {
	period: string;
	headerParts: string[];
	body: string[];
	dateFragments?: string[];
	wordHeading?: string;
	sourceLines?: ImportReviewIssue["sourceLines"];
};

const MAX_HEADING_WORDS = 4;
const MAX_HEADING_LENGTH = 48;
const MAX_ENTRY_HEADER_WORDS = 8;
const MAX_LIST_ITEMS = 60;
const MIN_PHONE_DIGITS = 7;
const MAX_PHONE_DIGITS = 15;

const SECTION_ALIASES: Readonly<Record<string, SectionKey>> = {
	الملخص: "summary",
	"الملخص المهني": "summary",
	"الهدف الوظيفي": "summary",
	هدفي: "summary",
	"ملخص المؤهلات": "summary",
	نبذة: "summary",
	"نبذة عني": "summary",
	"لمحة شخصية": "summary",
	الخبرة: "experience",
	"الخبرة العملية": "experience",
	"الخبرات العملية": "experience",
	"التاريخ المهني": "experience",
	"الخبرة المهنية": "experience",
	"الخبرات المهنية": "experience",
	الخبرات: "experience",
	التعليم: "education",
	"المؤهلات العلمية": "education",
	المهارات: "skills",
	"المهارات التقنية": "skills",
	المشاريع: "projects",
	"المشاريع البارزة": "projects",
	اللغات: "languages",
	الشهادات: "certifications",
	"الدورات والشهادات": "certifications",
	الجوائز: "awards",
	المنشورات: "publications",
	التطوع: "volunteer",
	"العمل التطوعي": "volunteer",
	الاهتمامات: "interests",
	المراجع: "references",
	المراجعون: "references",
	الروابط: "profiles",
	"الملفات الشخصية": "profiles",
	summary: "summary",
	"professional summary": "summary",
	"career summary": "summary",
	profile: "summary",
	"personal profile": "summary",
	about: "summary",
	"about me": "summary",
	objective: "summary",
	"career objective": "summary",
	experience: "experience",
	"work experience": "experience",
	"professional experience": "experience",
	employment: "experience",
	"employment history": "experience",
	"work history": "experience",
	"career history": "experience",
	education: "education",
	"academic background": "education",
	"education and training": "education",
	qualifications: "education",
	skills: "skills",
	"technical skills": "skills",
	"key skills": "skills",
	"core competencies": "skills",
	competencies: "skills",
	expertise: "skills",
	projects: "projects",
	"personal projects": "projects",
	"selected projects": "projects",
	"side projects": "projects",
	languages: "languages",
	interests: "interests",
	hobbies: "interests",
	"hobbies and interests": "interests",
	awards: "awards",
	honors: "awards",
	honours: "awards",
	"awards and honors": "awards",
	achievements: "awards",
	certifications: "certifications",
	certificates: "certifications",
	licenses: "certifications",
	"licenses and certifications": "certifications",
	publications: "publications",
	papers: "publications",
	research: "publications",
	volunteer: "volunteer",
	volunteering: "volunteer",
	"volunteer experience": "volunteer",
	"community involvement": "volunteer",
	references: "references",
	profiles: "profiles",
	links: "profiles",
	"social profiles": "profiles",
};

const EMAIL_PATTERN = /[\w.+-]+@[\w-]+\.[\w.-]*\w/;
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s,;|•·]+/gi;
const PHONE_CANDIDATE = /[+(]?\p{Nd}[\p{Nd} \t().+-]{5,}\p{Nd}/gu;
const URL_TEST = /\b(?:https?:\/\/|www\.)\S+/i;
const HEADER_SCAN_LINES = 6;
const ENTRY_PREAMBLE_LOOKAHEAD = 4;
// Match complete endpoints before their shared prefixes (2026-07 must not become 2026).
const DATE_MONTH = String.raw`(?:(?:كانون|تشرين)\s+(?:الأول|الثاني)|\p{L}+)\.?`;
const DATE_ENDPOINT = String.raw`(?:(?:${DATE_MONTH}\s+|\p{Script=Arabic}+(?=\p{Nd}{4}))?(?:\p{Nd}{1,2}[/.])?\p{Nd}{4}(?:-\p{Nd}{1,2})?)`;
const NAMED_DATE = new RegExp(String.raw`^${DATE_MONTH}\s*\p{Nd}{4}$`, "u");
const LEADING_NAMED_DATE = new RegExp(String.raw`^${DATE_MONTH}\s*\p{Nd}{4}(?!\p{Nd})`, "u");
const SHARED_YEAR_PERIOD = new RegExp(
	String.raw`(?<![\p{L}\p{M}])${DATE_MONTH}\s*[-–—]\s*${DATE_MONTH}\s*\p{Nd}{4}(?!\p{Nd})`,
	"giu",
);
const PERIOD_CANDIDATE = new RegExp(
	String.raw`${DATE_ENDPOINT}\s*(?:[-–—~]|to|until|through)\s*(?:${DATE_ENDPOINT}|حتى\s+(?:الآن|اليوم)|الوقت\s+الحالي|to\s+date|\p{L}+)`,
	"giu",
);
const STRONG_SEPARATOR = /\s*[|•·]\s*|\s{2,}|\s+[–—]\s+/;
const SENTENCE_END = /[.!?؟…][”’"')\]]*$/u;
const TRAILING_DATES = [
	new RegExp(String.raw`(?:${DATE_MONTH}\s+)?(?:\d{1,2}[/.])?(?:19|20)\d{2}$`, "u"),
	/(?:\d{1,2}[/.])?(?:19|20)\d{2}$/,
];

const normalizeHeading = normalizeSectionHeading;

export function knownHeading(line: string): SectionKey | null {
	const normalized = normalizeHeading(line);
	if (!normalized || normalized.split(" ").length > MAX_HEADING_WORDS) return null;

	return SECTION_ALIASES[normalized] ?? null;
}

function looksLikeHeading(line: string): boolean {
	const trimmed = line.trim().replace(/[:：]$/, "");
	if (!trimmed || trimmed.length > MAX_HEADING_LENGTH || /\d/.test(trimmed)) return false;
	if (trimmed.split(/\s+/).length > MAX_HEADING_WORDS) return false;

	const letters = trimmed.replace(/[^\p{L}]/gu, "");
	if (letters.length < 3) return false;

	return letters === letters.toLocaleUpperCase() && letters !== letters.toLocaleLowerCase();
}

function looksLikeTitleCaseHeading(line: string): boolean {
	const trimmed = line.trim().replace(/[:：]$/, "");
	if (!trimmed || trimmed.length > MAX_HEADING_LENGTH || /\d/.test(trimmed)) return false;
	const words = trimmed.split(/\s+/);
	if (words.length > MAX_HEADING_WORDS) return false;

	return words.every((word) => {
		const letters = word.replace(/[^\p{L}]/gu, "");
		if (letters.length === 0) return false;
		return letters[0] === letters[0]?.toLocaleUpperCase() && letters.slice(1) === letters.slice(1).toLocaleLowerCase();
	});
}

/**
 * Whether a line could be the header of an entry rather than prose belonging to the previous one.
 *
 * Unbulleted descriptions are common, and without this test any narrative line that happens to sit
 * within the lookahead of the next role's dates would be promoted to a header, stealing the current
 * entry's description and seeding a garbage item from a sentence.
 */
export function looksLikeEntryHeader(line: string): boolean {
	const trimmed = line.trim();
	if (!trimmed || SENTENCE_END.test(trimmed) || /^\p{Ll}/u.test(trimmed)) return false;
	if (STRONG_SEPARATOR.test(trimmed)) return true;

	return trimmed.split(/\s+/).length <= MAX_ENTRY_HEADER_WORDS;
}

export function findPeriod(line: string, locale = "en-US"): string {
	// Explicit calendar labels and day-level numeric dates require review, not silent omission.
	if (
		/^\s*\p{Nd}{4}\s*(?:هـ?|هجري)(?:\s*[-–—]\s*\p{Nd}{4}\s*(?:هـ?|هجري))?\s*$/u.test(line) ||
		/^\s*\p{Nd}{1,2}[/.-]\p{Nd}{1,2}[/.-]\p{Nd}{4}\s*$/u.test(line)
	)
		return line.trim();
	for (const match of line.match(SHARED_YEAR_PERIOD) ?? []) {
		if (parsePeriod(match, locale)) return match.trim();
	}

	for (const match of line.match(PERIOD_CANDIDATE) ?? []) {
		if (parsePeriod(match, locale)) return match.trim();
		// A role followed by a numeric range can be tokenized as a named-month candidate.
		const numeric = match.replace(/^\p{L}{3,}\.?\s+(?=\p{Nd})/u, "");
		if (numeric !== match && parsePeriod(numeric, locale)) return numeric.trim();
	}

	return "";
}

function findSingleDate(text: string, locale = "en-US"): string {
	const trimmed = text.trim();
	if (parseSingleDate(trimmed, locale)) return trimmed;

	for (const pattern of TRAILING_DATES) {
		const value = pattern.exec(trimmed)?.[0]?.trim();
		if (value && parseSingleDate(value, locale)) return value;
	}

	return "";
}

function extractPhone(text: string): string {
	// Remove entire contact tokens before scanning, so a digit-leading email or URL cannot
	// contribute a numeric prefix. Preserve line boundaries and the phone's original grouping.
	const phoneText = text.replace(/\S*@\S*|\S*(?:[\p{L}]\.[\p{L}]|:\/\/|\/)[^\s]*/gu, " ");
	for (const candidate of phoneText.match(PHONE_CANDIDATE) ?? []) {
		const digits = normalizeNumericDigits(candidate).replace(/\D/g, "");
		if (digits.length < MIN_PHONE_DIGITS || digits.length > MAX_PHONE_DIGITS) continue;
		if (parsePeriod(candidate)) continue;

		return candidate.trim();
	}

	return "";
}

function isDateLine(line: string, allowSingleDate = true, locale = "en-US"): boolean {
	if (findPeriod(line, locale)) return true;
	// A section grouped without single dates reads a bare "2022" as text, so the lookahead has to
	// agree with it: otherwise that line closes an entry that groupEntries then never reopens.
	if (!allowSingleDate) return false;

	const bare = line.replace(BULLET_PATTERN, "").trim();
	return bare !== "" && parseSingleDate(bare, locale) !== null;
}

export function isPdfEntryDate(line: string): boolean {
	return isDateLine(line) || isDateLine(line, true, "ar-SA");
}

function introducesEntry(
	lines: readonly string[],
	index: number,
	allowSingleDate = true,
	locale = "en-US",
	isDate = (line: string) => isDateLine(line, allowSingleDate, locale),
	startsEntry?: (index: number) => boolean,
): boolean {
	for (let offset = 1; offset <= ENTRY_PREAMBLE_LOOKAHEAD; offset++) {
		const line = lines[index + offset];
		if (line === undefined || BULLET_PATTERN.test(line) || startsEntry?.(index + offset)) return false;
		if (isDate(line)) return true;
	}

	return false;
}

type BasicHeaderField = "name" | "headline" | "location";
type ContactTableField = BasicHeaderField | "email" | "phone" | "website";
const basicHeaderLabels: Record<string, BasicHeaderField | undefined> = {
	name: "name",
	"full name": "name",
	الاسم: "name",
	"الاسم الكامل": "name",
	headline: "headline",
	title: "headline",
	"job title": "headline",
	"المسمى الوظيفي": "headline",
	location: "location",
	city: "location",
	"city and country": "location",
	"المدينة والدولة": "location",
	المدينة: "location",
	الموقع: "location",
};
const contactTableLabels: Record<string, ContactTableField | undefined> = {
	...basicHeaderLabels,
	email: "email",
	البريد: "email",
	"البريد الإلكتروني": "email",
	phone: "phone",
	الهاتف: "phone",
	الجوال: "phone",
	website: "website",
	link: "website",
	linkedin: "website",
	github: "website",
	لينكدإن: "website",
	"الموقع الإلكتروني": "website",
};

function readContactTableField(text: string) {
	// The Word reader uses double tabs between cells in rows without a colon after the label.
	const cells = /^([^\t]+)\t{2,}([^\t]+)$/u.exec(text);
	if (!cells?.[1] || !cells[2]) return;
	const key = normalizeHeading(cells[1]);
	const field = Object.hasOwn(contactTableLabels, key) ? contactTableLabels[key] : undefined;
	if (field) return { field, value: cells[2].trim() };
}

function headerBoundary(lines: string[]): number {
	let boundary = 0;

	for (const [index, line] of lines.slice(0, HEADER_SCAN_LINES).entries()) {
		if (knownHeading(line)) break;
		if (
			EMAIL_PATTERN.test(line) ||
			URL_TEST.test(line) ||
			extractPhone(line) ||
			readContactTableField(line) ||
			(/[ \t]{2,}/u.test(line) &&
				splitHeaderParts(line).length > 1 &&
				splitHeaderParts(line).some((part) => looksLikeLocation(part) && credibleLocation(part)))
		)
			boundary = index;
	}

	return boundary;
}

function splitHeaderParts(text: string): string[] {
	return text
		.split(STRONG_SEPARATOR)
		.map((part) => part.replace(/^[\s,;|•·–—-]+|[\s,;|•·–—-]+$/g, "").trim())
		.filter(Boolean);
}

function splitList(lines: string[]): string[] {
	const values: string[] = [];

	for (const line of lines) {
		for (const piece of line.replace(BULLET_PATTERN, "").split(/[,،;؛|•·]|\s{3,}/u)) {
			const value = piece.trim();
			if (value) values.push(value);
		}
	}

	return [...new Set(values)].slice(0, MAX_LIST_ITEMS);
}

function parseSkills(lines: string[], pdfUnits?: readonly PdfParagraph[]) {
	const skills: { name: string; keywords: string[] }[] = [];
	let group: (typeof skills)[number] | undefined;
	for (const [index, raw] of lines.entries()) {
		const line = raw.replace(BULLET_PATTERN, "").trim();
		const labeled = /^([^:：]+)[:：]\s*(.*)$/u.exec(line);
		if (group && !labeled && (/^(?: {2,}|\t)/u.test(raw) || pdfUnits?.[index]?.fieldContinuation)) {
			group.keywords = splitList([...group.keywords, line]);
		} else {
			const name = labeled?.[1]?.trim();
			group = name ? { name, keywords: splitList([labeled?.[2] ?? ""]) } : undefined;
			if (group) skills.push(group);
			else {
				const names = splitList([line]);
				const entries = names.map((name) => ({ name, keywords: [] }));
				skills.push(...entries);
				group = entries.length === 1 ? entries[0] : undefined;
			}
		}
	}
	const seen = new Set<string>();
	return skills
		.filter(({ name, keywords }) => {
			const key = JSON.stringify([name, keywords]);
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		})
		.slice(0, MAX_LIST_ITEMS);
}

function parseLanguages(lines: string[], pdfUnits?: readonly PdfParagraph[]) {
	const languages: { language: string; fluency: string }[] = [];
	for (const [index, raw] of lines.entries()) {
		const line = raw.replace(BULLET_PATTERN, "").trim();
		const previous = languages.at(-1);
		if (previous && !previous.fluency && (/^(?: {2,}|\t)/u.test(raw) || pdfUnits?.[index]?.fieldContinuation)) {
			previous.fluency = line;
			continue;
		}
		for (const entry of line.split(/[;؛]/u)) {
			if (!entry.trim()) continue;
			const pair =
				/^([^()[\]]+?)(?:\s*[:：–—]\s*|\s+-\s+|\s{2,})(.+)$/u.exec(entry.trim()) ??
				/^(.+?)\s*[([]\s*(.+?)\s*[)\]]?$/u.exec(entry.trim()) ??
				/^(.+?)\s*-\s*(.+)$/u.exec(entry.trim());
			languages.push({ language: (pair?.[1] ?? entry).trim(), fluency: (pair?.[2] ?? "").trim() });
		}
	}
	return languages;
}

/**
 * Guarantees an entry has header text, because every section shape maps `headerParts[0]` onto a
 * field the resume schema requires to be non-empty. A section whose first line is a date opens an
 * entry with an empty header, and without this the whole import fails validation on that one item.
 */
function withHeaderText(entry: RawEntry): RawEntry {
	if (entry.headerParts.length > 0) return entry;

	const [first, ...rest] = entry.body;
	return { ...entry, headerParts: splitHeaderParts(first ?? ""), body: rest };
}

function readArabicJobBullet(line: string, locale: string): RawEntry | undefined {
	const statement =
		/^[-–—•*◦‣·]\s*(عملت|أعمل(?:\s+حالي[ً]?ا)?|عملي\s+الحالي)\s+(.+?)\s+(?:في|لدى)\s+((?:شركة|مؤسسة|هيئة|وزارة|جمعية|مجموعة|مركز|مصنع|مستشفى|جامعة|مدرسة)\s+.+?)\s+(?:منذ|من\s+تاريخ)\s+(\p{Nd}{4}[-/]\p{Nd}{1,2}[-/]\p{Nd}{1,2})(?:\s*م)?[.]?$/u.exec(
			line,
		);
	if (!statement) return undefined;
	const [, status, position, company, date] = statement;
	if (!position || !company || !date || !looksLikeRole(position) || !parseSingleDate(date, locale)) return undefined;
	const period = status === "عملت" ? date : `${date} – حاليًا`;
	return { period, headerParts: [company, position], body: [] };
}

function groupEntries(
	lines: string[],
	allowSingleDate = false,
	locale = "en-US",
	pdfUnits?: readonly PdfParagraph[],
	experience = false,
	wordLines?: readonly SourceDocxLine[],
): RawEntry[] {
	const cleaned = lines.map((line) => line.trim()).filter(Boolean);
	const pdf = Boolean(pdfUnits);
	const entries: RawEntry[] = [];
	let current: RawEntry | null = null;
	let previousSourceLines: RawEntry["sourceLines"];
	const startEntry = (entry: RawEntry, index: number): RawEntry => {
		const first = wordLines?.[index];
		const last = wordLines?.at(-1);
		if (first && last) {
			if (previousSourceLines) previousSourceLines.end = first.sourceLine;
			entry.sourceLines = { start: first.sourceLine, end: last.sourceLine + 1 };
			previousSourceLines = entry.sourceLines;
		}
		return entry;
	};

	const headerParts = (text: string) => {
		const location = experience && pdf ? splitRecognizedCityRegion(text) : undefined;
		if (location) return [...splitHeaderParts(location.header), location.location];
		const cells = experience && pdf ? text.trim().split(/\s{2,}/u) : [];
		if (cells.length < 2) return splitHeaderParts(text);
		return cells.flatMap((cell) =>
			cell.split(/[,،·]/u).every((part) => isRecognizedLocation(part.trim())) ? [cell] : splitHeaderParts(cell),
		);
	};

	const dateOf = (line: string) => {
		if (BULLET_PATTERN.test(line)) return "";

		const cells = pdf ? line.split(/\s*[|•·]\s*|\s{2,}/u) : [line];
		const period = cells.map((part) => findPeriod(part, locale)).find(Boolean);
		if (period) return period;

		if (experience && pdf) {
			return cells.find((part) => NAMED_DATE.test(part) && parseSingleDate(part, locale)) ?? "";
		}

		return allowSingleDate ? findSingleDate(line, locale) : "";
	};

	let consumedYear = -1;
	for (const [index, line] of cleaned.entries()) {
		if (index === consumedYear) continue;
		const unit = pdfUnits?.[index];
		if (unit?.entryStart && current) {
			entries.push(current);
			current = null;
		}
		const job = experience && pdf ? readArabicJobBullet(line, locale) : undefined;
		if (job && !job.headerParts.every((part) => current?.headerParts.includes(part))) {
			if (current) entries.push(current);
			current = job;
			continue;
		}
		if (experience && isGregorianMonthName(line, locale)) {
			if (current) {
				const next = pdfUnits?.[index + 1];
				const year = normalizeNumericDigits(cleaned[index + 1] ?? "");
				if (
					!current.period &&
					current.body.length === 0 &&
					unit?.sourceLineIds[0] &&
					next?.sourceLineIds[0]?.split(":")[0] === unit.sourceLineIds[0].split(":")[0] &&
					!next?.entryStart &&
					/^\d{4}$/.test(year) &&
					parseSingleDate(`${line} ${year}`, locale)
				) {
					current.period = `${line} ${year}`;
					consumedYear = index + 1;
				} else {
					(current.dateFragments ??= []).push(line);
				}
			}
			continue;
		}
		const date = dateOf(line);

		if (date) {
			const remainder = headerParts(line.replace(date, " "));

			if (current && !current.period) {
				current.period = date;
				current.headerParts.push(...remainder);
				continue;
			}

			if (current) entries.push(current);
			current = startEntry({ period: date, headerParts: remainder, body: [] }, index);
			continue;
		}

		if (!current) {
			current = startEntry({ period: "", headerParts: headerParts(line), body: [] }, index);
			continue;
		}

		const isBullet = BULLET_PATTERN.test(line);
		const roleBelowEmployer =
			pdf &&
			current.period &&
			current.body.length === 0 &&
			!current.headerParts.some(looksLikeRole) &&
			looksLikeRole(line);
		const leadsToDate =
			!isBullet &&
			!roleBelowEmployer &&
			!(unit && unit.sourceLineIds.length > 1) &&
			looksLikeEntryHeader(line) &&
			introducesEntry(
				cleaned,
				index,
				allowSingleDate,
				locale,
				pdf ? (next) => Boolean(dateOf(next)) : undefined,
				pdfUnits ? (next) => Boolean(pdfUnits[next]?.entryStart) : undefined,
			);

		if (leadsToDate && !current.period && current.body.length === 0) {
			current.headerParts.push(...headerParts(line));
			continue;
		}

		if (leadsToDate) {
			entries.push(current);
			current = startEntry({ period: "", headerParts: headerParts(line), body: [] }, index);
			continue;
		}

		current.body.push(line);
	}

	if (current) entries.push(current);

	return entries.map(withHeaderText).filter((entry) => entry.headerParts.length > 0);
}

function entryDescription(entry: RawEntry, usedParts: number, renderDescription: typeof toHtml): string {
	const leftover = entry.headerParts.slice(usedParts);
	return renderDescription([...leftover, ...entry.body]);
}

const baseItem = () => ({ id: generateId(), hidden: false });

const emptyWebsite = { url: "", label: "", inlineLink: false };

const wordEntrySeparator = /\s+[–—]\s+/u;

function docxLineText(line: DocxLine): string {
	return line.listLevel === undefined ? line.text : "\t".repeat(line.listLevel) + "• " + line.text;
}

function splitDocxEntries<T extends DocxLine>(lines: T[], splitListItems: boolean): T[][] | undefined {
	const isExplicitStart = (line: DocxLine) => line.entryStart || (line.headingLevel ?? 0) >= 3;
	const hasExplicitStart = lines.some(isExplicitStart);
	const startsEntry = (line: DocxLine) =>
		isExplicitStart(line) || (!hasExplicitStart && splitListItems && line.listLevel === 0);
	if (!lines.some(startsEntry)) return undefined;
	const entries: T[][] = [];
	for (const line of lines) {
		const current = entries.at(-1);
		if (!current || startsEntry(line)) entries.push([line]);
		else current.push(line);
	}
	return entries;
}

function wordPeriod(text: string, locale: string): boolean {
	return (
		Boolean(parseSingleDate(text, locale) || findPeriod(text, locale) === text) ||
		/^(?:spring|summer|autumn|fall|winter) \d{4}$/iu.test(text)
	);
}

function readDocxEntry(lines: DocxLine[], locale: string, dated: boolean): RawEntry {
	const [first, ...details] = lines;
	const heading = first?.text.trim() ?? "";
	const next = details[0];
	let period = "";
	let title = heading;
	if (next && next.listLevel === undefined && wordPeriod(next.text.trim(), locale)) {
		period = next.text.trim();
		details.shift();
	} else if (dated) {
		const tail = /[\s,،(]+((?:19|20)\d{2})\)?\.?$/u.exec(heading);
		if (tail?.[1]) {
			period = tail[1];
			title = heading.slice(0, tail.index);
		}
	}
	const separator = /\s+—\s+/u.exec(title);
	return {
		period,
		headerParts: separator
			? [title.slice(0, separator.index).trim(), title.slice(separator.index + separator[0].length).trim()]
			: [title],
		body: details.map(docxLineText),
		...((first?.headingLevel ?? 0) >= 3 ? { wordHeading: title } : {}),
	};
}

function docxJobHeading(heading: string) {
	const separator = wordEntrySeparator.exec(heading);
	if (!separator) return undefined;
	const position = heading.slice(0, separator.index).trim();
	const employer = heading.slice(separator.index + separator[0].length).trim();
	const location = /\s+\(([^()]+)\)$/u.exec(employer);
	const comma = employer.search(/[,،]\s*/u);
	if (location?.[1]) return { position, company: employer.slice(0, location.index), location: location[1] };
	if (comma !== -1)
		return { position, company: employer.slice(0, comma).trim(), location: employer.slice(comma + 1).trim() };
	return { position, company: employer, location: "" };
}

// Recognition hints, not a title generator. Unrecognized fields stay reviewable.
const ROLE_WORD =
	/(?<![\p{L}\p{M}])(?:engineer|developer|designer|manager|director|analyst|accountant|consultant|specialist|officer|lead|architect|administrator|coordinator|technician|teacher|researcher|intern|founder|supervisor|head|chief|owner|master|vp|cto|sre|(?:مهندس|مطور|مدير|مصمم|محلل|محاسب|استشاري|أخصائي|مس[ؤئ]ول|مندوب|سكرتير|معلم|باحث|قائد|منسق|مشرف|رئيس|نائب|معماري|مبرمج|فني|مدقق|مراقب|محرر|كاتب|مختص)ة?)(?![\p{L}\p{M}])/iu;
const WORK_MODE = /^(?:remote|hybrid|on[- ]site|عن بعد|هجين|حضوري)$/iu;
const PLACE =
	/^(?:Saudi Arabia|Egypt|United Arab Emirates|UAE|UK|United Kingdom|United States|USA|Germany|France|Canada|India|Berlin|London|Cairo|Riyadh|Dubai|السعودية|مصر|الإمارات|الرياض|القاهرة|جدة|دبي|مكة|المدينة المنورة|الدمام|الطائف|تبوك|أبها|حائل|الجوف|بريدة|الخبر|المملكة العربية السعودية)$/iu;
const NON_LOCATION_TAIL =
	/\b(?:visa|work[- ]permit|sponsor(?:ship|ed)?|nationality|citizen|work authorization|authorized to work)\b|تأشيرة|تصريح العمل|الجنسية|كفالة/iu;

export function looksLikeRole(value: string): boolean {
	const title = value.replace(/(?<=\S)\s*\([^()]+\)$/u, "");
	return (
		ROLE_WORD.test(title) &&
		title.split(/\s+/).length <= MAX_ENTRY_HEADER_WORDS &&
		!/[.!?•]/u.test(value) &&
		!/\b(?:built|reduced|developed|led|delivered|improved)\b/iu.test(value)
	);
}

export function isRecognizedLocation(value: string): boolean {
	return WORK_MODE.test(value) || PLACE.test(value);
}

function looksLikeLocation(value: string): boolean {
	return !looksLikeRole(value) && (value.split(/\s*·\s*/u).every(isRecognizedLocation) || /[,،]/u.test(value));
}

function credibleLocation(value: string): boolean {
	return (
		!/[!?;:]/u.test(value) &&
		value.split(/[,،·]/u).every((part) => {
			const words = part.trim().split(/\s+/);
			if (words.length > 3) return false;
			// A recognized place followed by unexplained text has crossed a field boundary.
			return !words.some((_word, index) => index < words.length - 1 && PLACE.test(words.slice(0, index + 1).join(" ")));
		})
	);
}

function trimRecognizedLocation(value: string): string {
	const parts = value.split(/\s*([,،·])\s*/u);
	const kept: string[] = [];
	const format = (items: string[]) =>
		items
			.join(" ")
			.replace(/\s+([,،·])/gu, "$1")
			.replace(/([,،·])\s*$/u, "")
			.trim();
	for (let index = 0; index < parts.length; index += 2) {
		const part = parts[index]?.trim() ?? "";
		if (!part) continue;
		const words = part.split(/\s+/u);
		let recognized = "";
		for (let end = words.length; end > 0; end--) {
			const candidate = words.slice(0, end).join(" ");
			if (isRecognizedLocation(candidate)) {
				recognized = candidate;
				break;
			}
		}
		if (!recognized) return kept.length && NON_LOCATION_TAIL.test(part) ? format(kept) : value;
		const remainder = words.slice(recognized.split(/\s+/u).length).join(" ");
		if (remainder) {
			if (NON_LOCATION_TAIL.test(remainder)) return format([...kept, recognized]);
			return value;
		}
		kept.push(recognized);
		const separator = parts[index + 1];
		if (separator && index + 2 < parts.length) kept.push(separator);
	}
	return kept
		.join(" ")
		.replace(/\s+([,،])/gu, "$1")
		.replace(/([,،])\s*/gu, "$1 ")
		.replace(/\s*·\s*/gu, " · ")
		.trim();
}

const EDUCATION_SEPARATOR = /\s*[|•·,،–—]\s*|\s+-\s+|[ \t]{2,}/u;
const EDUCATION_STRONG_SEPARATOR = /\s*[|•·–—]\s*|\s+-\s+|[ \t]{2,}/u;
const SCHOOL_WORD =
	/(?<![\p{L}\p{M}])(?:university|college|institute|academy|school|université|جامعة|الجامعة|كلية|معهد|أكاديمية|مدرسة)(?![\p{L}\p{M}])/iu;
const DEGREE_START = String.raw`(?:(?:درجة|شهادة)\s+)?(?:(?:ال)?(?:بكالوريوس|ماجستير|دكتوراه|دكتوراة|دبلوم|ليسانس)|(?:bachelor|master|associate)(?:['’]s)?|doctorate|diploma|ph\.?d\.?|[bm]\.?\s?(?:sc|eng|ba|a|s)\.?)`;
const DEGREE_WORD = new RegExp(String.raw`(?<![\p{L}\p{M}])${DEGREE_START}(?![\p{L}\p{M}])`, "iu");
const BARE_EDUCATION_YEAR = /^\d{4}(?=\s|$)/u;
const GRADUATION_PERCENTAGE =
	/^(?:خريج(?:ة)?|تخرجت)\s+[^.!؟]+?\s+(?:بنسبة|بمعدل)\s*\(?(\p{Nd}+(?:[.,٫]\p{Nd}+)?\s*[%٪])/u;

function educationDate(line: string, locale: string): string {
	const period = findPeriod(line, locale);
	if (period) return period;
	const leading = LEADING_NAMED_DATE.exec(line)?.[0];
	if (leading && parseSingleDate(leading, locale)) return leading;
	for (const field of line.split(EDUCATION_SEPARATOR)) {
		const part = field.trim();
		const date = findSingleDate(part, locale);
		if (date && (date === part || part.endsWith(` ${date}`))) return date;
		const year = BARE_EDUCATION_YEAR.exec(part)?.[0] ?? /(?<=\s)\d{4}$/u.exec(part)?.[0];
		if (year && parseSingleDate(year, locale)) return year;
	}
	return "";
}

export function readEducationDates(text: string, locale: string) {
	return readLegacyDates(text, { locale, single: parseSingleDate(text, locale) !== null });
}

function trimEducationSeparators(text: string): string {
	return text.replace(/^[\s|•·,،–—-]+|[\s|•·,،–—-]+$/gu, "");
}

function splitRecognizedCityRegion(text: string) {
	const line = text.trimEnd();
	const separator = /([,،])\s*([^,،]+)$/u.exec(line);
	if (!separator?.[2] || !isRecognizedLocation(separator[2])) return undefined;
	const before = line.slice(0, separator.index);
	for (const match of before.matchAll(/(?:^|\s|(?<=[)\]]))(?=\S)/gu)) {
		const start = match.index + match[0].length;
		const city = before.slice(start);
		if (isRecognizedLocation(city)) {
			const header = before.slice(0, start).trimEnd();
			if (SCHOOL_WORD.test(header.split(/\s+/u).at(-1) ?? "")) return undefined;
			return { header, location: `${city}${separator[1]} ${separator[2]}` };
		}
	}
	return undefined;
}

function educationLocation(text: string): { location: string; header: string } {
	const recognized = splitRecognizedCityRegion(text);
	if (recognized) return recognized;
	const lastField = text.split(EDUCATION_STRONG_SEPARATOR).at(-1) ?? "";
	const cityRegion = /^([^,،]+)([,،])\s*(.+)$/u.exec(lastField);
	if (cityRegion?.[1] && cityRegion[3]) {
		const [, city, separator, region] = cityRegion;
		if (
			!SCHOOL_WORD.test(city) &&
			!DEGREE_WORD.test(city) &&
			credibleLocation(city) &&
			(isRecognizedLocation(region) || /^[A-Z]{2,3}$/u.test(region))
		)
			return { location: `${city}${separator} ${region}`, header: text.slice(0, -lastField.length) };
	}
	for (const match of lastField.matchAll(/(?:^|\s|[,،])(?=[^\s,،])/gu)) {
		const start = match.index + match[0].length;
		const location = lastField.slice(start);
		if (!isRecognizedLocation(location)) continue;
		const prefix = lastField.slice(0, start);
		// A place name can be part of an institution or the subject after a preposition.
		if (
			/\s(?:of|in|في)\s*$/iu.test(prefix) ||
			(SCHOOL_WORD.test(lastField) && !DEGREE_WORD.test(lastField) && !/[,،]\s*$/u.test(prefix))
		)
			break;
		return { location, header: text.slice(0, text.length - lastField.length + start) };
	}
	return { location: "", header: text };
}

export function readEducationHeader(text: string, locale: string) {
	const line = normalizeImportedText(text).trim();
	const period = educationDate(line, locale);
	const withoutDate = trimEducationSeparators(period ? line.replace(period, " ") : line);
	const { header, location } = educationLocation(withoutDate);
	let school = "";
	let degree = "";
	let area = "";
	const extra: string[] = [];
	for (const part of header.split(EDUCATION_SEPARATOR).map(trimEducationSeparators).filter(Boolean)) {
		const qualification = DEGREE_WORD.exec(part);
		if (!qualification) {
			if (!school && SCHOOL_WORD.test(part)) school = part;
			else extra.push(part);
			continue;
		}
		if (qualification.index > 0) {
			const institution = part.slice(0, qualification.index).trim();
			if (!SCHOOL_WORD.test(institution) || school || degree) {
				extra.push(part);
				continue;
			}
			school = institution;
		}
		let credential = part.slice(qualification.index);
		const at = /\s+(?:at|from|من)\s+/iu.exec(credential);
		if (!school && at && SCHOOL_WORD.test(credential.slice(at.index + at[0].length))) {
			school = credential.slice(at.index + at[0].length);
			credential = credential.slice(0, at.index);
		}
		const subject = /\s+(?:in|في|تخصص)\s+/iu.exec(credential);
		if (degree) extra.push(part);
		else if (subject) {
			degree = credential.slice(0, subject.index);
			area = credential.slice(subject.index + subject[0].length);
		} else degree = credential;
	}
	return { school, degree, area, location, period, extra };
}

export function isEducationFieldLine(line: string): boolean {
	return (
		SCHOOL_WORD.test(line) ||
		DEGREE_WORD.test(line) ||
		EDUCATION_STRONG_SEPARATOR.test(line) ||
		Boolean(educationDate(normalizeImportedText(line), "en-US")) ||
		Boolean(educationLocation(line).location)
	);
}

type EducationEntry = {
	startLine: number;
	school: string;
	degree: string;
	area: string;
	location: string;
	grade: string;
	period: string;
	body: string[];
};

export function readEducationEntries(lines: readonly string[], locale: string): EducationEntry[] {
	const entries: EducationEntry[] = [];
	let current: EducationEntry | undefined;
	for (const [index, raw] of lines.entries()) {
		const line = raw.trim();
		if (!line || knownHeading(line) === "education") continue;
		if (
			BULLET_PATTERN.test(line) ||
			(locale === "ar-SA" && TYPED_HYPHEN_PATTERN.test(line)) ||
			(SENTENCE_END.test(line) && !isEducationFieldLine(line))
		) {
			if (current) {
				current.grade ||= GRADUATION_PERCENTAGE.exec(line.replace(BULLET_PATTERN, ""))?.[1] ?? "";
				current.body.push(line);
			}
			continue;
		}
		const row = readEducationHeader(line, locale);
		const next = lines[index + 1];
		const nextSchool = next && (row.period || row.degree) ? readEducationHeader(next, locale).school : "";
		const startsNext =
			current &&
			((row.school && current.school) ||
				(row.degree && current.degree && nextSchool) ||
				(row.period && current.period && (nextSchool || row.degree || (current.body.length && row.extra.length))));
		if (!current || startsNext) {
			current = { startLine: index, school: "", degree: "", area: "", location: "", grade: "", period: "", body: [] };
			entries.push(current);
		}
		current.school ||= row.school;
		current.degree ||= row.degree;
		current.area ||= row.area;
		current.location ||= row.location;
		current.period ||= row.period;
		for (const [partIndex, part] of row.extra.entries()) {
			if (!current.school && !SENTENCE_END.test(part)) current.school = part;
			else if (
				!current.body.length &&
				!current.area &&
				!SENTENCE_END.test(part) &&
				part.split(/\s+/u).length <= MAX_ENTRY_HEADER_WORDS
			)
				current.area = part;
			else if (
				!current.body.length &&
				!current.location &&
				current.degree &&
				current.area &&
				partIndex === row.extra.length - 1 &&
				looksLikeEntryHeader(part) &&
				credibleLocation(part)
			)
				current.location = part;
			else current.body.push(part);
		}
	}
	return entries.filter(({ school }) => school);
}

function experienceFields(
	entry: RawEntry,
	options: ImportOptions,
	entryIndex: number,
	locale: string,
	renderDescription: typeof toHtml,
) {
	const wordJob = entry.wordHeading ? docxJobHeading(entry.wordHeading) : undefined;
	if (wordJob) return { ...wordJob, description: renderDescription(entry.body) };
	const reportUncertain = (field: ImportReviewIssue["field"], source: string) =>
		options.onUncertain?.({
			field,
			source,
			section: "experience",
			entryIndex,
			...(entry.sourceLines ? { sourceLines: entry.sourceLines } : {}),
		});

	const dates = [...(entry.dateFragments ?? [])];
	let parts = entry.headerParts.filter((part) => {
		if (!isGregorianMonthName(part, locale)) return true;
		dates.push(part);
		return false;
	});
	if (dates.length) reportUncertain("dates", dates.join(" | "));
	const first = parts[0] ?? "";
	const at = /^(.+?)\s+(?:at|@|لدى|في)\s+(.+)$/iu.exec(first);
	if (at?.[1] && at[2] && looksLikeRole(at[1])) parts = [at[2], at[1], ...parts.slice(1)];
	else if (looksLikeRole(first)) {
		const comma = first.split(/[,،]\s*/u);
		if (comma.length >= 2)
			parts = [
				...(looksLikeRole(comma[0] ?? "") ? [comma[1] ?? "", comma[0] ?? ""] : comma.slice(0, 2)),
				comma.slice(2).join(first.includes("،") ? "، " : ", "),
				...parts.slice(1),
			].filter(Boolean);
		else if (parts[1] && !looksLikeLocation(parts[1]) && !looksLikeRole(parts[1]))
			parts = [parts[1], first, ...parts.slice(2)];
	}
	const company = parts.shift() ?? "";
	let position = "";
	const locations: string[] = [];
	const unused: string[] = [];
	for (const part of parts) {
		if (!position && looksLikeRole(part)) position = part;
		else if (looksLikeLocation(part)) locations.push(part);
		else unused.push(part);
	}
	const body = [...entry.body];
	// A role below the dated company/location row is a header, not the first achievement.
	const next = body[0];
	if (!position && next && !BULLET_PATTERN.test(next)) {
		const [title, ...bullets] = next.split(/\s+[•◦‣]\s+/u);
		if (title && looksLikeRole(title)) {
			position = title;
			body.shift();
			body.unshift(...bullets.map((bullet) => `• ${bullet}`));
		}
	}
	const tentativeTitle = unused[0];
	if (
		!position &&
		entry.period &&
		entry.headerParts.length === 2 &&
		unused.length === 1 &&
		tentativeTitle &&
		looksLikeEntryHeader(tentativeTitle)
	) {
		position = tentativeTitle;
		unused.shift();
	}
	if (!position || !looksLikeRole(position))
		reportUncertain("position", position || unused.join(" | ") || entry.headerParts.join(" | "));
	const location = locations.join(" · ");
	if (location && !credibleLocation(location)) reportUncertain("location", location);
	return {
		company,
		position,
		location: credibleLocation(location) ? location : "",
		description: renderDescription([...unused, ...body]),
	};
}

function isRoleOnlyHeader(entry: RawEntry | undefined): boolean {
	if (!entry || entry.headerParts.length !== 1) return false;
	const title = entry.headerParts[0] ?? "";
	return looksLikeRole(title) && !/[,،]|\s+(?:at|@|لدى|في)\s+/iu.test(title);
}

function attachSharedEmployer(entries: RawEntry[]): RawEntry[] {
	const expanded: RawEntry[] = [];
	let employer: { company: string; location: string; period: string; body: string[] } | null = null;

	for (const [index, entry] of entries.entries()) {
		const company = entry.headerParts[0] ?? "";
		const location = entry.headerParts.find(looksLikeLocation) ?? "";
		const roleInBody = entry.body[0] ? looksLikeRole(entry.body[0]) : false;
		const isEmployerHeader =
			!!entry.period && !!company && !!location && !looksLikeRole(company) && !entry.headerParts.some(looksLikeRole);
		if (isEmployerHeader) {
			const nextRole = isRoleOnlyHeader(entries[index + 1]);
			if (nextRole && !roleInBody) {
				employer = { company, location, period: entry.period, body: entry.body };
				continue;
			}
			employer = null;
			expanded.push(entry);
			continue;
		}
		if (employer && isRoleOnlyHeader(entry)) {
			expanded.push({
				...entry,
				period: entry.period || employer.period,
				headerParts: [employer.company, employer.location, ...entry.headerParts],
				body: [...employer.body, ...entry.body],
			});
			employer.body = [];
			continue;
		}
		employer = null;
		expanded.push(entry);
	}

	return expanded;
}

const educationColumns = {
	degree: ["degree", "qualification", "الدرجة", "المؤهل"],
	school: ["institution", "school", "university", "الجهة", "المؤسسة", "الجامعة"],
	period: ["year", "date", "dates", "السنة", "العام", "التاريخ"],
};
const skillColumns = {
	name: ["area", "category", "المجال", "الفئة"],
	keywords: ["skills", "keywords", "المهارات", "الكلمات المفتاحية"],
};

function mapDocxRows<K extends string, T>(
	lines: DocxLine[] | undefined,
	columns: Record<K, string[]>,
	fromRow: (fields: Partial<Record<K, string>>) => T[],
	fromText: (lines: DocxLine[]) => T[],
): T[] {
	const items: T[] = [];
	let pending: DocxLine[] = [];
	let fields: [K, number][] = [];
	const flush = () => {
		if (pending.length) items.push(...fromText(pending));
		pending = [];
	};
	for (const line of lines ?? []) {
		if (!line.cells || line.tableStart) fields = [];
		if (line.cells) {
			const labels = line.cells.map(normalizeHeading);
			const matched = (Object.keys(columns) as K[])
				.map((key): [K, number] => [key, labels.findIndex((label) => columns[key].includes(label))])
				.filter(([, index]) => index >= 0);
			if (matched.length >= 2 || line.tableHeader) {
				flush();
				fields = matched;
				continue;
			}
			if (fields.length >= 2) {
				flush();
				const cells = line.cells;
				const row: Partial<Record<K, string>> = {};
				for (const [key, index] of fields) row[key] = cells[index] ?? "";
				items.push(...fromRow(row));
				continue;
			}
		}
		pending.push(line);
	}
	flush();
	return items;
}

function buildSectionItems(
	key: SectionKey,
	lines: string[],
	locale: string,
	options: ImportOptions,
	renderDescription: typeof toHtml,
	experienceEntryOffset = 0,
	pdfUnits?: readonly PdfParagraph[],
	wordLines?: SourceDocxLine[],
): unknown[] {
	if (key === "skills") {
		const skills = wordLines
			? mapDocxRows(
					wordLines,
					skillColumns,
					({ name, keywords }) => (name ? [{ name, keywords: splitList([keywords ?? ""]) }] : []),
					(paragraphs) => {
						const entries = splitDocxEntries(paragraphs, false);
						if (!entries) return parseSkills(paragraphs.map(docxLineText));
						return entries.flatMap(([title, ...keywords]) => {
							const [skill] = parseSkills([title?.text ?? ""]);
							return skill
								? [{ name: skill.name, keywords: splitList([...skill.keywords, ...keywords.map(docxLineText)]) }]
								: [];
						});
					},
				)
			: parseSkills(lines, pdfUnits);
		return skills.map((skill) => ({
			...baseItem(),
			...skill,
			icon: "",
			iconColor: "",
			proficiency: "",
			level: 0,
		}));
	}

	if (key === "interests") {
		const entries = wordLines && splitDocxEntries(wordLines, false);
		const interests = entries
			? entries.map(([first, ...rest]) => {
					const text = first?.text ?? "";
					const separator = text.search(/[:：]/u);
					return {
						name: separator < 0 ? text : text.slice(0, separator).trim(),
						keywords: splitList([...(separator < 0 ? [] : [text.slice(separator + 1)]), ...rest.map(docxLineText)]),
					};
				})
			: splitList(lines).map((name) => ({ name, keywords: [] }));
		return interests.map((interest) => ({
			...baseItem(),
			icon: "",
			iconColor: "",
			...interest,
		}));
	}

	if (key === "languages") {
		return parseLanguages(lines, pdfUnits).map((language) => ({ ...baseItem(), ...language, level: 0 }));
	}

	if (key === "profiles") {
		const entries = wordLines && splitDocxEntries(wordLines, false);
		if (entries)
			return entries.map(([first, ...rest]) => {
				const [network = "", username = ""] = (first?.text ?? "").split(/\s+—\s+/u, 2);
				const url = rest.map(({ text }) => text.match(URL_PATTERN)?.[0]).find(Boolean) ?? "";
				return {
					...baseItem(),
					icon: "",
					iconColor: "",
					network,
					username,
					website: { url, label: "", inlineLink: false },
				};
			});
		return lines
			.map((line) => line.replace(BULLET_PATTERN, "").trim())
			.filter(Boolean)
			.map((line) => {
				const url = line.match(URL_PATTERN)?.[0] ?? "";
				const network = splitHeaderParts(line.replace(url, " "))[0] ?? line;
				return {
					...baseItem(),
					icon: "",
					iconColor: "",
					network,
					username: "",
					website: { url, label: "", inlineLink: false },
				};
			});
	}

	if (key === "education") {
		const education = wordLines
			? mapDocxRows(
					wordLines,
					educationColumns,
					({ school, degree = "", period = "" }) =>
						school ? [{ school, degree, period, area: "", location: "", grade: "", body: [] }] : [],
					(paragraphs) => {
						const entries = splitDocxEntries(paragraphs, false);
						if (!entries) return readEducationEntries(paragraphs.map(docxLineText), locale);
						return entries.flatMap((entry) => {
							const {
								period,
								headerParts: [school = "", degree = ""],
								body,
							} = readDocxEntry(entry, locale, false);
							return school ? [{ school, degree, period, area: "", location: "", grade: "", body }] : [];
						});
					},
				)
			: readEducationEntries(lines, locale);
		return education.map(({ school, degree, area, location, grade, period, body }) => ({
			...baseItem(),
			school,
			degree,
			area,
			location,
			grade,
			period,
			...(period ? { dates: readEducationDates(period, locale) } : {}),
			website: emptyWebsite,
			description: renderDescription(body),
		}));
	}

	const dated = key === "awards" || key === "certifications" || key === "publications";
	const structured = wordLines && splitDocxEntries(wordLines, key !== "experience");
	const groupedEntries = structured
		? structured.map((lines) => {
				const entry = readDocxEntry(lines, locale, dated);
				const first = lines[0];
				const last = lines.at(-1);
				if (key === "experience" && first && last)
					entry.sourceLines = { start: first.sourceLine, end: last.sourceLine + 1 };
				return entry;
			})
		: groupEntries(lines, dated, locale, pdfUnits, key === "experience", key === "experience" ? wordLines : undefined);
	const entries = key === "experience" && !structured ? attachSharedEmployer(groupedEntries) : groupedEntries;

	if (key === "experience") {
		return entries.map((entry, entryIndex) => ({
			...baseItem(),
			...experienceFields(entry, options, experienceEntryOffset + entryIndex, locale, renderDescription),
			period: entry.period,
			website: emptyWebsite,
			roles: [],
		}));
	}

	if (key === "projects") {
		return entries.map((entry) => ({
			...baseItem(),
			name: entry.headerParts[0] ?? "",
			period: entry.period,
			website: emptyWebsite,
			description: entryDescription(entry, 1, renderDescription),
		}));
	}

	if (key === "volunteer") {
		return entries.map((entry) => ({
			...baseItem(),
			organization: entry.headerParts[0] ?? "",
			location: entry.headerParts[1] ?? "",
			period: entry.period,
			website: emptyWebsite,
			description: entryDescription(entry, 2, renderDescription),
		}));
	}

	if (key === "awards") {
		return entries.map((entry) => ({
			...baseItem(),
			title: entry.headerParts[0] ?? "",
			awarder: entry.headerParts[1] ?? "",
			date: entry.period,
			website: emptyWebsite,
			description: entryDescription(entry, 2, renderDescription),
		}));
	}

	if (key === "certifications") {
		return entries.map((entry) => ({
			...baseItem(),
			title: entry.headerParts[0] ?? "",
			issuer: entry.headerParts[1] ?? "",
			date: entry.period,
			website: emptyWebsite,
			description: entryDescription(entry, 2, renderDescription),
		}));
	}

	if (key === "publications") {
		return entries.map((entry) => ({
			...baseItem(),
			title: entry.headerParts[0] ?? "",
			publisher: entry.headerParts[1] ?? "",
			date: entry.period,
			website: emptyWebsite,
			description: entryDescription(entry, 2, renderDescription),
		}));
	}

	return entries.map((entry) => {
		const first = entry.body[0] ?? "";
		const phone = structured && extractPhone(first) === first ? first : "";
		return {
			...baseItem(),
			name: entry.headerParts[0] ?? "",
			position: entry.headerParts[1] ?? "",
			phone,
			website: emptyWebsite,
			description: entryDescription(phone ? { ...entry, body: entry.body.slice(1) } : entry, 2, renderDescription),
		};
	});
}

function hasFieldContinuations(section: Segment | null): boolean {
	return section?.key === "skills" || section?.key === "languages";
}

function segment(
	lines: string[],
	locale: string,
	pdfUnits?: readonly PdfParagraph[],
	wordLines?: readonly SourceDocxLine[],
): { header: HeaderLine[]; segments: Segment[] } {
	const hasHeading2 = wordLines?.some((line) => line.headingLevel === 2);
	const hasWordTitle = wordLines?.some((line) => line.headerField === "name");
	const records = lines
		.map((line, index) => ({
			line: line.trim(),
			startLine: index,
			precededByBlank: index > 0 && !lines[index - 1]?.trim(),
		}))
		.filter((record) => record.line);
	const cleaned = records.map((record) => record.line);
	const boundary = headerBoundary(cleaned);
	const header: HeaderLine[] = [];
	const segments: Segment[] = [];
	let current: Segment | null = null;

	for (const [index, { line, startLine, precededByBlank }] of records.entries()) {
		const raw = lines[startLine] ?? line;
		const word = wordLines?.[startLine];
		const listField = hasFieldContinuations(current);
		const nested = listField && /^(?: {2,}|\t)/u.test(raw);
		const sectionHeading = word?.headingLevel === 2 || (!hasHeading2 && hasWordTitle && word?.headingLevel === 1);
		const wordTitle = !current && word?.headingLevel === 1 && hasHeading2 && !hasWordTitle;
		const useHeuristics =
			!word ||
			(!hasHeading2 &&
				!word.headerField &&
				(word.headingLevel ?? 0) <= 1 &&
				word.listLevel === undefined &&
				!word.cells);
		const key = sectionHeading || (useHeuristics && !nested) ? knownHeading(line) : null;
		const isolatedTitleCase = precededByBlank && looksLikeTitleCaseHeading(line);
		// With no section open the entry-preamble guard has nothing to protect: skipping it there keeps
		// a dated custom section that opens the body from being swallowed into the contact header.
		const unknown =
			useHeuristics &&
			key === null &&
			!nested &&
			!(locale === "ar-SA" && TYPED_HYPHEN_PATTERN.test(line)) &&
			!(listField && !precededByBlank && pdfUnits?.[startLine]?.role !== "heading") &&
			pdfUnits?.[startLine]?.role !== "paragraph" &&
			pdfUnits?.[startLine]?.role !== "list-item" &&
			!(current?.key === "experience" && looksLikeRole(line)) &&
			index > boundary &&
			(looksLikeHeading(line) || isolatedTitleCase) &&
			(current === null || isolatedTitleCase || !introducesEntry(cleaned, index, true, locale));

		if (sectionHeading || key !== null || unknown) {
			if (current) segments.push(current);
			current = {
				key,
				title: line.replace(/[:：]\s*$/, "").trim(),
				lines: [],
				startLine,
				...(pdfUnits ? { pdfUnits: [] } : {}),
				...(wordLines ? { wordLines: [] } : {}),
			};
			continue;
		}

		if (current) {
			if (word?.entryStart === "custom") current.key = null;
			if (current.key === "summary" && precededByBlank && current.lines.length) current.lines.push("");
			current.lines.push(word ? docxLineText(word) : listField ? raw.trimEnd() : line);
			if (word) current.wordLines?.push(word);
			const unit = pdfUnits?.[startLine];
			if (unit) current.pdfUnits?.push(unit);
		} else {
			const unit = pdfUnits?.[startLine];
			header.push({ text: unit?.text.trim() ?? line, unit, word: wordTitle ? { ...word, headerField: "name" } : word });
		}
	}

	if (current) segments.push(current);

	return { header, segments };
}

/** Native parser boundaries, expressed as offsets into the unchanged extraction. */
export function locateResumeTextSections(text: string, locale: string) {
	const parts = text.split(/(\r\n|\r|\n)/);
	const lines: string[] = [];
	const offsets: number[] = [];
	let offset = 0;
	for (let index = 0; index < parts.length; index += 2) {
		const line = parts[index] ?? "";
		offsets.push(offset);
		lines.push(normalizeImportedText(line));
		offset += line.length + (parts[index + 1]?.length ?? 0);
	}
	const { segments } = segment(lines, locale);
	return segments.map((section, index) => ({
		key: section.key,
		start: offsets[section.startLine] ?? 0,
		end: offsets[segments[index + 1]?.startLine ?? lines.length] ?? text.length,
	}));
}

const standardNameExclusions = new Set(
	[...standardSectionHeadings("en-US"), ...standardSectionHeadings("ar-SA")].map(normalizeHeading),
);

function isPdfName(value: string): boolean {
	const normalized = normalizeHeading(value);
	return (
		/^[\p{L}\p{M}]+(?:[ .,'’\p{Pd}]+[\p{L}\p{M}]+)*$/u.test(value) &&
		!knownHeading(value) &&
		!standardNameExclusions.has(normalized) &&
		!/^(?:(?:sample|example|draft)(?: (?:cv|résumé|resume|copy))?|confidential|do not distribute|watermark|page|curriculum vitae|cv|résumé|resume|نسخة(?: (?:خيالية|تجريبية|للمراجعة))?|مسودة|صفحة|الصفحة|سري)$/iu.test(
			normalized,
		) &&
		!/^(?:full name|name|first name|last name|job title|contact(?: information| details)?|e-?mail(?: address)?|phone(?: number)?|telephone|mobile|website|address|الاسم|الاسم الكامل|البريد(?: الإلكتروني)?|الهاتف(?: المحمول| المنزلي)?|هاتف(?: المنزل| العمل)?|الجوال|العنوان|السيرة الذاتية|المسمى الوظيفي|معلومات الاتصال)$/iu.test(
			normalized,
		) &&
		!looksLikeRole(value) &&
		!looksLikeLocation(value)
	);
}

function pdfHeaderName(units: readonly PdfParagraph[], firstPageHeight = Infinity) {
	const pageOf = ({ sourceLineIds }: PdfParagraph) => sourceLineIds[0]?.split(":")[0];
	const page = units[0]?.sourceLineIds[0]?.split(":")[0];
	const opening = units.filter((unit) => pageOf(unit) === page);
	const repeated = new Set(units.slice(opening.length).map(({ text }) => normalizeHeading(text)));
	const firstSection = Math.min(
		...opening.filter(({ text }) => knownHeading(text)).map(({ box }) => box?.y ?? Infinity),
	);
	const limit = Math.min(firstSection, firstPageHeight / 3);
	const eligible = (unit?: PdfParagraph) =>
		Boolean(
			unit &&
			pageOf(unit) === page &&
			(!unit.box || unit.box.y < limit) &&
			unit.sourceLineIds.length === 1 &&
			unit.role !== "table" &&
			unit.role !== "list-item" &&
			!repeated.has(normalizeHeading(unit.text)),
		);
	const peers = opening
		.filter(({ box }) => box && box.y <= limit)
		.sort((a, b) => (b.box?.height ?? 0) - (a.box?.height ?? 0));
	const [largest, next] = peers;
	// The first page can be read column by column. Only promote an isolated title above
	// the sections when its size distinguishes it from the other opening lines.
	const prominent =
		largest &&
		next?.box &&
		(largest.box?.height ?? 0) >= next.box.height * 1.4 &&
		eligible(largest) &&
		largest.recovery === "exact" &&
		isPdfName(normalizeImportedText(largest.text.trim()))
			? largest
			: undefined;
	return { prominent, eligible };
}

function parseHeader(lines: HeaderLine[], options: PdfImportOptions, pdfUnits?: readonly PdfParagraph[]) {
	// Split geometry-delimited fields BEFORE normalizing spaces; never scan across a line/column.
	const fields = lines
		.flatMap<{ raw: string; unit: HeaderLine["unit"]; tableField?: ContactTableField }>(({ text, unit, word }) => {
			if (word?.headerField) return [{ raw: word.text, unit, tableField: word.headerField }];
			const tableField = readContactTableField(word?.cells?.join("\t\t") ?? text);
			if (tableField)
				return [{ raw: normalizeArabicPresentationForms(tableField.value), unit, tableField: tableField.field }];
			return text.split(/\s*[|•]\s*/).flatMap((field) => {
				const value = normalizeImportedText(field)
					.replace(/^(?:phone|tel|الهاتف)\s*[:：]\s*/iu, "")
					.trim();
				// A standalone phone may deliberately use wide digit grouping. Keep its exact spacing.
				const parts = value && extractPhone(value) === value ? [field] : field.split(/[ \t]{2,}/);
				return parts.map((part) => ({ raw: normalizeArabicPresentationForms(part.trim()), unit }));
			});
		})
		.filter(({ raw }) => raw && !/^(?:Saudi|visa sponsorship not required)$/iu.test(raw))
		.map(({ raw, unit, tableField }) => ({ raw, unit, tableField, field: normalizeImportedText(raw) }));
	const email = fields.map(({ field }) => field.match(EMAIL_PATTERN)?.[0]).find(Boolean) ?? "";
	const phone = fields.map(({ field }) => extractPhone(field)).find(Boolean) ?? "";
	const urls = fields.flatMap(({ field, tableField }) => {
		if (tableField === "website" && /^(?:[a-z\d-]+\.)+[a-z]{2,}(?:[/?#][^\s]*)?$/iu.test(field)) {
			return [`https://${field}`];
		}
		return field.match(URL_PATTERN) ?? [];
	});
	const remaining: string[] = [];
	const nameValues = new Map<string, HeaderLine>();
	const labelled: Partial<Record<BasicHeaderField, string>> = {};
	for (const { raw, field, unit, tableField } of fields) {
		if (tableField === "email" || tableField === "phone" || tableField === "website") continue;
		const label = tableField ? null : /^([^:：]+)[:：]\s*(.*)$/u.exec(field);
		const labelKey = label?.[1] ? normalizeHeading(label[1]) : "";
		const key = tableField ?? (Object.hasOwn(basicHeaderLabels, labelKey) ? basicHeaderLabels[labelKey] : undefined);
		if (key) {
			const value = tableField ? field : (label?.[2] ?? "");
			labelled[key] = value;
			if (key === "name")
				nameValues.set(value, { text: tableField ? raw : raw.replace(/^[^:：]+[:：]\s*/u, ""), unit });
			continue;
		}
		let value = field;
		if (email) value = value.replace(email, " ");
		if (phone) value = value.replace(phone, " ");
		for (const url of urls) value = value.replace(url, " ");
		const parts = value === field ? [value] : value.split(/\s+[-–—]\s+/u);
		for (const part of parts) {
			// Contact labels on otherwise empty fields aren't candidate facts.
			const fact = part
				.trim()
				.replace(
					/^(?:e-?mail|phone|tel|website|البريد الإلكتروني|الإيميل|الهاتف|الجوال|موبايل|الموقع الإلكتروني)\s*[:：]\s*/iu,
					"",
				);
			if (fact && /\p{L}/u.test(fact)) {
				remaining.push(fact);
				if (!nameValues.has(fact)) nameValues.set(fact, { text: fact === field ? raw : fact, unit });
			}
		}
	}
	const commaName = remaining[0]?.match(/^([\p{L}'’-]+),\s*([\p{L}'’-]+)$/u);
	const nameCandidate = !labelled.name && commaName ? remaining.shift() : undefined;
	const word = lines.some((line) => line.word);
	const removeRelocation = (value: string) =>
		value.replace(/\s+\((?:open to relocation|willing to relocate)\b[^()]*\)$/iu, "");
	const locationIndex = remaining.findIndex((value) => looksLikeLocation(word ? removeRelocation(value) : value));
	const locationSource =
		(word || labelled.location === undefined ? labelled.location : removeRelocation(labelled.location)) ??
		(locationIndex >= 0 ? (remaining.splice(locationIndex, 1)[0] ?? "") : "");
	let name = labelled.name ?? nameCandidate ?? "";
	if (pdfUnits) {
		const { prominent, eligible } = pdfHeaderName(pdfUnits, options.firstPageHeight);
		const candidate = (value: string) => isPdfName(value) && eligible(nameValues.get(value)?.unit);
		const candidates = [nameCandidate ?? "", ...remaining].filter(candidate);
		const explicit = labelled.name && candidate(labelled.name) ? labelled.name : "";
		const inferred = prominent ? normalizeImportedText(prominent.text.trim()) : (candidates[0] ?? "");
		const selected = explicit || inferred;
		if (selected) {
			const index = remaining.indexOf(selected);
			if (index >= 0) remaining.splice(index, 1);
		}
		const evidence =
			!explicit && prominent ? { text: prominent.text.trim(), unit: prominent } : nameValues.get(selected);
		name = removeArabicDiacritics(normalizeArabicPresentationForms(evidence?.text ?? selected));
		const placeholder = /^(?:الاسم الشخصي|الاسم اسم العائلة|personal name|your name)$/iu.test(selected);
		if (
			!name ||
			placeholder ||
			evidence?.unit?.recovery !== "exact" ||
			(!explicit && !prominent && candidates.length > 1)
		) {
			options.onUncertain?.({ field: "name", source: name, section: "basics" });
		}
	} else {
		name = labelled.name ?? nameCandidate ?? remaining.shift() ?? "";
	}
	const locationBase = removeRelocation(locationSource);
	let location =
		word && labelled.location ? labelled.location : trimRecognizedLocation(locationSource) || locationSource;
	if (location && !(word && labelled.location) && !credibleLocation(word ? locationBase : location)) {
		options.onUncertain?.({ field: "location", source: location });
		location = "";
	}
	const headlineSource = remaining[0] ?? "";
	const headline = labelled.headline ?? (looksLikeRole(headlineSource) ? headlineSource : "");
	if (labelled.headline === undefined && headlineSource && !headline)
		options.onUncertain?.({ field: "headline", source: headlineSource });
	return { name, headline, location, email, phone, website: urls[0] ?? "" };
}

export function parseResumeText(text: string, options: ImportOptions = {}): ResumeData {
	// Some native PDFs map shaped glyphs to Arabic presentation forms. Decode only those
	// compatibility glyphs; retain the raw extraction separately and never fold Arabic letters.
	const editableText = normalizeImportedText(text);
	const lines = editableText.replace(/\r\n?/g, "\n").split("\n");
	return parseResumeLines(lines, options);
}

export function parseDocxResume(source: { lines: readonly DocxLine[] }, options: ImportOptions = {}): ResumeData {
	const lines = source.lines.map((line, sourceLine) => ({
		...line,
		sourceLine,
		text: normalizeImportedText(line.text).trim(),
		...(line.cells ? { cells: line.cells.map((cell) => normalizeImportedText(cell).trim()) } : {}),
	}));
	return parseResumeLines(lines.map(docxLineText), options, undefined, lines);
}

export function parsePdfResume(units: readonly PdfParagraph[], options: PdfImportOptions = {}): ResumeData {
	return parseResumeLines(
		units.map((unit) => normalizeImportedText(unit.text)),
		options,
		units,
	);
}

function parseResumeLines(
	lines: string[],
	options: PdfImportOptions,
	pdfUnits?: readonly PdfParagraph[],
	wordLines?: readonly SourceDocxLine[],
): ResumeData {
	const locale = options.locale ?? defaultResumeData.metadata.page.locale;
	const { header, segments } = segment(lines, locale, pdfUnits, wordLines);
	const renderDescription = (body: string[]) => {
		if (wordLines) return toDocxHtml(body);
		if (options.preserveListBlocks) return toHtmlBlocks(body);
		if (locale !== "ar-SA" || (!pdfUnits && body.filter((line) => BULLET_PATTERN.test(line)).length < 2))
			return toHtml(body);
		return toHtmlBlocks(body, !pdfUnits);
	};
	const contact = parseHeader(header, options, pdfUnits);

	const data: ResumeData = structuredClone(defaultResumeData);
	const order: string[] = [];

	data.metadata.page.locale = locale;
	data.basics.name = contact.name;
	data.basics.headline = contact.headline;
	data.basics.email = contact.email;
	data.basics.phone = contact.phone;
	data.basics.location = contact.location;
	data.basics.website = { url: contact.website, label: "" };

	let experienceEntryOffset = 0;
	for (const item of segments) {
		if (item.lines.length === 0) continue;

		if (item.key === "summary") {
			const content = wordLines ? toDocxHtml(item.lines) : toHtmlBlocks(item.lines, !pdfUnits);
			data.summary.content = data.summary.content ? `${data.summary.content}${content}` : content;
			if (!order.includes("summary")) order.push("summary");
			continue;
		}

		if (item.key === null) {
			const id = generateId();
			const groups = item.wordLines && splitDocxEntries(item.wordLines, true);
			data.customSections.push({
				id,
				type: "summary",
				title: item.title,
				icon: "",
				columns: 1,
				hidden: false,
				keepTogether: false,
				startOnNewPage: false,
				items: (groups
					? groups.map(([first, ...rest]) => [
							first ? (first.entryStart ? docxLineText(first) : first.text) : "",
							...rest.map(docxLineText),
						])
					: [item.lines]
				).map((lines) => ({ id: generateId(), hidden: false, content: renderDescription(lines) })),
			});
			order.push(id);
			continue;
		}

		const items = buildSectionItems(
			item.key,
			item.lines,
			data.metadata.page.locale,
			options,
			renderDescription,
			item.key === "experience" ? experienceEntryOffset : 0,
			item.pdfUnits,
			item.wordLines,
		);
		if (items.length === 0) continue;
		if (item.key === "experience") experienceEntryOffset += items.length;

		const section = data.sections[item.key];
		section.items = [...section.items, ...items] as typeof section.items;
		if (!order.includes(item.key)) order.push(item.key);
	}

	data.metadata.layout.pages = [{ fullWidth: true, main: order, sidebar: [] }];

	return parseResumeData(data);
}
