import { describe, expect, it } from "vite-plus/test";
import { produce } from "immer";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { createEntry } from "../editor/write/model";
import { firstGuidedStep, guidedNeighbors, guidedProgress, guidedSteps, parseGuidedStep } from "./step-model";

describe("guided steps", () => {
	it("accepts only the supported slugs", () => {
		expect(guidedSteps.map(parseGuidedStep)).toEqual(guidedSteps);
		for (const invalid of [undefined, "", "Contact", "toString", "job-title/extra"]) {
			expect(parseGuidedStep(invalid)).toBeUndefined();
		}
		expect(firstGuidedStep).toBe("job-title");
	});

	it("keeps navigation ordered with a boundary at each end", () => {
		expect(guidedNeighbors("job-title")).toEqual({ previous: undefined, next: "contact" });
		expect(guidedNeighbors("contact")).toEqual({ previous: "job-title", next: "experience" });
		expect(guidedNeighbors("review")).toEqual({ previous: "summary", next: undefined });
	});

	it("counts meaningful visible content and accepts optional empty steps", () => {
		const data = produce(defaultResumeData, (draft) => {
			draft.sections.experience.items = [];
			draft.sections.education.items = [];
			draft.sections.projects.items = [];
			draft.sections.skills.items = [];
			draft.summary.content = "<p><br></p>";
			draft.basics.name = " \t ";
			draft.basics.email = "synthetic@example.test";
			draft.basics.website.url = "";
		});
		expect(guidedProgress(data)).toMatchObject({
			contact: false,
			experience: false,
			education: false,
			skills: false,
			summary: false,
		});
		const withProject = produce(data, (draft) => {
			draft.basics.name = "Synthetic Candidate";
			const project = createEntry("projects") as (typeof draft.sections.projects.items)[number];
			draft.sections.projects.items.push({ ...project, name: "Synthetic audit project" });
			draft.sections.projects.hidden = false;
			draft.summary.content = "<p>Synthetic summary</p>";
			draft.summary.hidden = false;
		});
		expect(guidedProgress(withProject)).toMatchObject({
			contact: true,
			experience: true,
			education: false,
			summary: true,
		});
	});
});
