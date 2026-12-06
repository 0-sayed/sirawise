import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { describe, expect, it } from "vite-plus/test";
import { produce } from "immer";
import { customSectionItemDefinitionByType } from "@reactive-resume/schema/resume/data";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import {
	CUSTOM_SECTION_TYPES,
	appendBuiltinEntry,
	createEntry,
	describeEntry,
	getOutlineRows,
	isSectionHidden,
	moveSection,
} from "./model";

it("appends a guided project without changing hidden sections or existing entries", () => {
	const source = resume((data) => {
		data.sections.projects.hidden = true;
		data.sections.projects.items = [
			{
				id: "existing-project",
				hidden: false,
				name: "Existing project",
				period: "2020",
				website: { url: "https://example.test", label: "Project", inlineLink: true },
				description: "<p>Original notes</p>",
			},
		];
	});
	const entry = createEntry("projects");
	const saved = produce(source, (draft) => appendBuiltinEntry(draft, "projects", entry));
	expect(saved.sections.projects.hidden).toBe(true);
	expect(saved.sections.projects.items).toEqual([...source.sections.projects.items, entry]);
	expect(saved.metadata.layout.pages[0]?.main).toEqual(["summary", "experience", "education", "projects"]);
});

const resume = (edit?: (data: ResumeData) => void) => {
	const data = structuredClone(defaultResumeData);
	data.metadata.layout.pages = [
		{ fullWidth: false, main: ["summary", "experience", "education"], sidebar: ["skills"] },
	];
	edit?.(data);
	return data;
};

const withEntries = (data: ResumeData, ...types: ("experience" | "education" | "skills")[]) => {
	for (const type of types) {
		const entry = createEntry(type) as { name?: string; company?: string; school?: string };
		if (type === "experience") entry.company = "Lumen";
		if (type === "education") entry.school = "UdK";
		if (type === "skills") entry.name = "Figma";
		(data.sections[type].items as unknown[]).push(entry);
	}
};

describe("createEntry", () => {
	it.each(CUSTOM_SECTION_TYPES)("makes a %s entry the schema accepts", (type) => {
		const entry = createEntry(type);
		expect(customSectionItemDefinitionByType[type].schema.safeParse(entry).success).toBe(true);
	});
});

describe("experience summaries", () => {
	it.each(["Present", "حتى الآن"])(
		"shows %s from the interface for an ongoing entry with stale legacy text",
		(label) => {
			const entry = {
				...createEntry("experience"),
				company: "Example",
				position: "Engineer",
				period: "Apr 2026 – Jul 2026",
				dates: { start: "2026-04", end: "2026-07", present: true },
			};
			expect(describeEntry("experience", entry, { locale: "en-US", presentLabel: label }).meta).toBe(
				`Example · Apr 2026 – ${label}`,
			);
			expect(entry.dates.end).toBe("2026-07");
		},
	);
});

describe("outline", () => {
	it("moves a section before a row when moving up and after it when moving down", () => {
		const data = resume((draft) => withEntries(draft, "experience", "education", "skills"));
		const up = produce(data, (draft) =>
			moveSection(draft, "education", { id: "experience", page: 0, column: "main" }, "up"),
		);
		expect(up.metadata.layout.pages[0]?.main).toEqual(["summary", "education", "experience"]);

		const down = produce(data, (draft) =>
			moveSection(draft, "experience", { id: "education", page: 0, column: "main" }, "down"),
		);
		expect(down.metadata.layout.pages[0]?.main).toEqual(["summary", "education", "experience"]);
	});

	it("changes column when a section moves across the sidebar divider", () => {
		const data = resume((draft) => withEntries(draft, "experience", "skills"));
		const moved = produce(data, (draft) =>
			moveSection(draft, "skills", { id: "experience", page: 0, column: "main" }, "up"),
		);
		expect(moved.metadata.layout.pages[0]).toMatchObject({
			main: ["summary", "skills", "experience", "education"],
			sidebar: [],
		});
	});
});

describe("hidden sections", () => {
	it("marks hidden sections in the outline instead of dropping them", () => {
		const data = resume((draft) => withEntries(draft, "experience", "education"));
		data.sections.experience.hidden = true;

		const rows = getOutlineRows(data);
		expect(rows.find((row) => row.id === "experience")).toMatchObject({ hidden: true });
		expect(rows.find((row) => row.id === "education")).toMatchObject({ hidden: false });
	});

	it("reads the hidden flag of every kind of section", () => {
		const data = resume((draft) => withEntries(draft, "experience"));
		expect(isSectionHidden(data, "summary")).toBe(false);
		expect(isSectionHidden(data, "experience")).toBe(false);
		expect(isSectionHidden(data, "missing")).toBe(false);

		data.summary.hidden = true;
		data.sections.experience.hidden = true;
		expect(isSectionHidden(data, "summary")).toBe(true);
		expect(isSectionHidden(data, "experience")).toBe(true);
	});
});
