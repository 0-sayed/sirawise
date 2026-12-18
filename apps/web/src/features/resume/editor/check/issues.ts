import type { FixChoice } from "./fix-preview";
import type { PageMapTarget } from "@reactive-resume/pdf/page-map";
import type { AtsCategory, AtsFinding, AtsReport } from "@reactive-resume/resume/ats";
import type { ResumeData, SectionType } from "@reactive-resume/schema/resume/data";
import type { IconName } from "@reactive-resume/ui/components/icon";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { atsRuleCategory, standardSectionHeadings, suggestSectionHeading } from "@reactive-resume/resume/ats";
import { describeEntry, findEntry, getSectionObject, resolveSection } from "../write/model";
import { getEditorFindingMessage } from "./messages";
import { formatPageNumberInSentence } from "@/libs/page-number";
import { getSectionTitle } from "@/libs/resume/section";

/** How a card fixes its issue: in one step on the resume (with undo), or by opening the entry in Write. */
type IssueFix =
	| {
			kind: "apply";
			label: string;
			icon: IconName;
			done: string;
			apply: (draft: ResumeData) => void;
			choice?: FixChoice;
	  }
	| { kind: "write"; label: string; target: PageMapTarget; field?: "description" };

export type CheckIssue = {
	key: string;
	/** 1-based, in the order the cards list them; the pin on the page carries the same number. */
	number: number;
	finding: AtsFinding;
	category: AtsCategory;
	title: string;
	body: string;
	action: string;
	fix: IssueFix;
	/** "Keep" instead of "Ignore": the issue follows from a design choice that is the author's to make. */
	keepLabel: boolean;
	/** The block on the page the issue is about, for its pin; null for page-wide settings. */
	target: PageMapTarget | null;
};

const decodeToken = (token: string) => token.replace(/~1/g, "/").replace(/~0/g, "~");

const tokensOf = (pointer: string) => pointer.split("/").slice(1).map(decodeToken);

/** The section a pointer is in: the summary, a built-in section's key or a custom section's id. */
function sectionIdOf(tokens: readonly string[], data: ResumeData): string | undefined {
	const [head, next] = tokens;
	if (head === "summary") return "summary";
	if (head === "sections") return next;
	if (head === "customSections") return data.customSections[Number(next)]?.id;
	return undefined;
}

function itemIdOf(tokens: readonly string[], data: ResumeData): string | undefined {
	const itemsIndex = tokens.indexOf("items");
	if (itemsIndex === -1) return undefined;

	let node: unknown = data;
	for (const token of tokens.slice(0, itemsIndex + 2)) node = (node as Record<string, unknown> | undefined)?.[token];

	const id = (node as { id?: unknown } | undefined)?.id;
	return typeof id === "string" ? id : undefined;
}

/** The block a finding is about: the header for contact details, else its section or entry. */
function getFindingTarget(finding: AtsFinding, data: ResumeData): PageMapTarget | null {
	const tokens = tokensOf(finding.pointer);
	if (tokens[0] === "basics" || tokens[0] === "picture") return { kind: "header" };

	const sectionId = sectionIdOf(tokens, data);
	if (!sectionId) return null;

	const itemId = itemIdOf(tokens, data);
	return itemId ? { kind: "item", sectionId, itemId } : { kind: "section", sectionId };
}

/** The printed name of a section: the title the author gave it, else its type's name. */
export function getSectionName(data: ResumeData, sectionId: string): string {
	const section = resolveSection(data, sectionId);
	if (!section) return sectionId;

	const title = getSectionObject(data, section)?.title.trim();
	return title || getSectionTitle(section.kind === "custom" ? section.type : (section.id as SectionType | "summary"));
}

function getEntryName(data: ResumeData, target: PageMapTarget | null): string {
	if (target?.kind !== "item") return t`This entry`;

	const section = resolveSection(data, target.sectionId);
	const entry = findEntry(data, target.sectionId, target.itemId);
	const title = section && entry ? describeEntry(section.type, entry).title : "";
	return title ? `“${title}”` : t`This entry`;
}

/** Sets the value a finding's pointer names (the pointer still has array indexes, which match `draft`). */
function setAt(draft: ResumeData, pointer: string, value: unknown) {
	const tokens = tokensOf(pointer);
	const last = tokens.pop();
	let node: unknown = draft;
	for (const token of tokens) node = (node as Record<string, unknown> | undefined)?.[token];
	if (node && last !== undefined) (node as Record<string, unknown>)[last] = value;
}

const HAS_SCHEME = /^[a-z][a-z\d+.-]*:/i;

type Message = { title: string; body: string; action: string; fix: IssueFix; keepLabel?: boolean };

function describeFinding(finding: AtsFinding, data: ResumeData, target: PageMapTarget | null): Message {
	const value = String(finding.params?.value ?? "");
	const section = String(finding.params?.section ?? "");
	const minimum = Number(finding.params?.minimum ?? 0);
	const write = (label: string, field?: "description"): IssueFix => ({
		kind: "write",
		label,
		target: target ?? { kind: "header" },
		...(field && { field }),
	});
	const entry = getEntryName(data, target);
	const message = getEditorFindingMessage(finding.code, {
		value,
		url: `https://${value}`,
		entry,
		minimum,
		hasScheme: HAS_SCHEME.test(value),
		name: getSectionName(data, section),
		title: String(finding.params?.title ?? ""),
		names: String(finding.params?.sections ?? "")
			.split(",")
			.filter(Boolean)
			.map((id) => getSectionName(data, id))
			.join(", "),
		page: formatPageNumberInSentence(1, i18n.locale),
	});

	switch (finding.code) {
		case "MISSING_NAME":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.title),
			};
		case "MISSING_EMAIL":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.action),
			};
		case "MALFORMED_EMAIL":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.action),
			};
		case "MISSING_PHONE":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.title),
			};
		case "MISSING_LOCATION":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.action),
			};
		case "MALFORMED_URL": {
			const url = `https://${value}`;
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: HAS_SCHEME.test(value)
					? write(message.action)
					: {
							kind: "apply",
							label: message.action,
							icon: "link-simple-horizontal",
							done: t`Link updated`,
							apply: (draft) => setAt(draft, finding.pointer, url),
						},
			};
		}
		case "PICTURE_PRESENT":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: {
					kind: "apply",
					label: message.action,
					icon: "eye-slash",
					done: t`Photo hidden`,
					apply: (draft) => {
						draft.picture.hidden = true;
					},
				},
			};
		case "EMPTY_PERIOD":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.action),
			};
		case "UNPARSEABLE_PERIOD":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.action),
			};
		case "UNPARSEABLE_DATE":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.action),
			};
		case "REVERSED_PERIOD":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.action),
			};
		case "FUTURE_DATED_PERIOD":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.action),
			};
		case "SECTION_MISSING_FROM_LAYOUT": {
			const page = formatPageNumberInSentence(1, i18n.locale);
			const name = getSectionName(data, section);
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: {
					kind: "apply",
					label: message.action,
					icon: "plus",
					done: t`${name} added to page ${page}`,
					apply: (draft) => {
						const [page] = draft.metadata.layout.pages;
						if (page) page.main.push(section);
						else draft.metadata.layout.pages.push({ fullWidth: false, main: [section], sidebar: [] });
					},
				},
			};
		}
		case "NO_VISIBLE_EXPERIENCE":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: { kind: "write", label: message.action, target: { kind: "section", sectionId: "experience" } },
			};
		case "MISSING_EXPERIENCE_DESCRIPTION":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: write(message.action, "description"),
			};
		case "NON_STANDARD_SECTION_TITLE": {
			const resolved = resolveSection(data, section);
			const object = resolved ? getSectionObject(data, resolved) : undefined;
			const proposed = suggestSectionHeading(
				data.metadata.page.locale,
				resolved?.type ?? "summary",
				resolved?.kind === "custom" ? JSON.stringify(object) : "",
			);
			const choice: FixChoice = {
				label: getSectionName(data, section),
				kind: "heading",
				options: standardSectionHeadings(data.metadata.page.locale),
				value: proposed,
				apply: (draft, value) => {
					if (value.trim()) setAt(draft, finding.pointer, value);
				},
			};
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: {
					kind: "apply",
					label: message.action,
					icon: "text-t",
					done: t`Heading changed`,
					choice,
					apply: (draft) => choice.apply(draft, proposed),
				},
			};
		}
		case "MULTI_COLUMN_PROSE_SECTION": {
			const name = getSectionName(data, section);
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: {
					kind: "apply",
					label: message.action,
					icon: "list-dashes",
					done: t`${name} uses one column`,
					apply: (draft) => setAt(draft, finding.pointer, 1),
				},
			};
		}
		case "PROSE_SECTION_IN_SIDEBAR": {
			const name = getSectionName(data, section);
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: {
					kind: "apply",
					label: message.action,
					icon: "arrow-right",
					done: t`${name} moved to the main column`,
					apply: (draft) => {
						for (const page of draft.metadata.layout.pages) {
							if (!page.sidebar.includes(section)) continue;
							page.sidebar = page.sidebar.filter((id) => id !== section);
							page.main.push(section);
						}
					},
				},
			};
		}
		case "TWO_COLUMN_LAYOUT": {
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				keepLabel: true,
				fix: {
					kind: "apply",
					label: message.action,
					icon: "list-dashes",
					done: t`Switched to one column`,
					// Full-width pages print no sidebar, so its sections move into the main column first.
					apply: (draft) => {
						for (const page of draft.metadata.layout.pages) {
							if (page.fullWidth || page.sidebar.length === 0) continue;
							page.main.push(...page.sidebar);
							page.sidebar = [];
							page.fullWidth = true;
						}
					},
				},
			};
		}
		case "SMALL_BODY_FONT":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: {
					kind: "apply",
					label: message.action,
					icon: "text-aa",
					done: t`Body text set to ${minimum} pt`,
					apply: (draft) => setAt(draft, finding.pointer, minimum),
				},
			};
		case "TIGHT_LINE_HEIGHT":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: {
					kind: "apply",
					label: message.action,
					icon: "sliders-horizontal",
					done: t`Line height set to ${minimum}`,
					apply: (draft) => setAt(draft, finding.pointer, minimum),
				},
			};
		case "TIGHT_PAGE_MARGINS":
			return {
				title: message.title,
				body: message.body,
				action: message.action,
				fix: {
					kind: "apply",
					label: message.action,
					icon: "sliders-horizontal",
					done: t`Margins set to ${minimum} pt`,
					apply: (draft) => setAt(draft, finding.pointer, minimum),
				},
			};
	}
}

/** The open findings as numbered cards, in the report's order (most severe first). */
export function buildIssues(report: AtsReport, data: ResumeData): CheckIssue[] {
	return report.findings.map((finding, index) => {
		const target = getFindingTarget(finding, data);
		const message = describeFinding(finding, data, target);

		return {
			key: finding.key,
			number: index + 1,
			finding,
			category: atsRuleCategory(finding.code),
			title: message.title,
			body: message.body,
			action: message.action,
			fix: message.fix,
			keepLabel: message.keepLabel ?? false,
			target,
		};
	});
}
