import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
// @vitest-environment happy-dom
import { educationItemSchema, skillItemSchema, type ResumeData } from "@reactive-resume/schema/resume/data";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { useEditorStore } from "../store";
import { createEntry } from "./model";
import { WriteStepper } from "./write-stepper";
import { getUiLocaleMessages } from "@/libs/locale";

const mocks = vi.hoisted(() => ({ data: null as ResumeData | null, add: vi.fn(), reveal: vi.fn(), finish: vi.fn() }));
vi.mock("@/features/resume/builder/draft", () => ({
	useCurrentBuilderResumeSelector: (select: (resume: { data: ResumeData | null }) => unknown) =>
		select({ data: mocks.data }),
}));
vi.mock("./add-section", () => ({
	AddSectionAction: ({ type }: { type: string }) => (
		<button type="button" onClick={() => mocks.add(type)}>
			Add {type}
		</button>
	),
}));
vi.mock("./reveal", () => ({ revealSelectionInPanel: mocks.reveal }));

beforeEach(() => {
	vi.clearAllMocks();
	mocks.data = structuredClone(defaultResumeData);
	useEditorStore.getState().reset();
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
});

function renderSteps(locked = false) {
	render(
		<I18nProvider i18n={i18n}>
			<WriteStepper locked={locked} onFinish={mocks.finish} />
		</I18nProvider>,
	);
	const nav = screen.getByRole("navigation");
	return within(nav);
}

it("offers an explicit Add on an empty CV and leaves optional sections alone", async () => {
	const steps = renderSteps();
	expect(steps.getAllByRole("button").map((button) => button.textContent)).toEqual([
		"Contact",
		"Experience",
		"Education",
		"Skills",
		"Summary",
		"Finish",
	]);
	expect(steps.getByRole("button", { name: "Contact" })).toHaveAttribute("aria-current", "step");
	const experience = steps.getByRole("button", { name: "Experience" });
	experience.focus();
	await userEvent.keyboard("{Enter}");
	expect(experience).toHaveAttribute("aria-current", "step");
	expect(mocks.reveal).not.toHaveBeenCalled();
	expect(mocks.add).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Add experience" }));
	expect(mocks.add).toHaveBeenCalledWith("experience");
});

it("reveals existing entries and summary, and sends Finish to Review", () => {
	mocks.data?.sections.education.items.push(educationItemSchema.parse(createEntry("education")));
	if (mocks.data) mocks.data.summary.content = "<p>Synthetic summary</p>";
	const steps = renderSteps();
	for (const [label, id] of [
		["Education", "education"],
		["Summary", "summary"],
	] as const) {
		fireEvent.click(steps.getByRole("button", { name: label }));
		expect(mocks.reveal).toHaveBeenLastCalledWith({ kind: "section", sectionId: id }, { focus: true });
	}
	fireEvent.click(steps.getByRole("button", { name: "Finish" }));
	expect(mocks.finish).toHaveBeenCalledOnce();
	expect(mocks.add).not.toHaveBeenCalled();
});

it("keeps the Arabic order and allows navigation over a locked CV", async () => {
	i18n.loadAndActivate(await getUiLocaleMessages("ar-SA"));
	mocks.data?.sections.skills.items.push(skillItemSchema.parse(createEntry("skills")));
	const steps = renderSteps(true);
	expect(steps.getAllByRole("button").map((button) => button.textContent)).toEqual([
		"معلومات التواصل",
		"الخبرة المهنية",
		"التعليم",
		"المهارات",
		"الملخص المهني",
		"الإنهاء",
	]);
	expect(steps.getByRole("button", { name: "الخبرة المهنية" })).toBeDisabled();
	fireEvent.click(steps.getByRole("button", { name: "المهارات" }));
	expect(mocks.reveal).toHaveBeenCalledWith({ kind: "section", sectionId: "skills" }, { focus: true });
	expect(mocks.add).not.toHaveBeenCalled();
});

it("uses the shared section treatment and keeps the empty action outside navigation", async () => {
	const steps = renderSteps();
	expect(screen.getByRole("navigation")).toHaveAttribute("data-variant", "editor-section");
	await userEvent.click(steps.getByRole("button", { name: "Skills" }));
	expect(screen.getByRole("button", { name: "Add skills" }).closest("nav")).toBeNull();
});
