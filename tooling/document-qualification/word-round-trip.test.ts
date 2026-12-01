// @vitest-environment happy-dom
import assert from "node:assert/strict";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { buildDocx } from "@reactive-resume/docx";
import { extractDocxText } from "@reactive-resume/import/docx-text";
import { readDocxZip } from "@reactive-resume/import/docx-zip";
import { parseDocxResume } from "@reactive-resume/import/plain-text";
import { getResumeSectionTitle } from "@reactive-resume/pdf/section-title";
import { createSampleResumeData } from "@reactive-resume/schema/resume/sample";

beforeEach(() => {
	// Happy DOM does not resolve prefixed attributes in parsed Word XML.
	const getAttributeNS = Element.prototype.getAttributeNS;
	vi.spyOn(Element.prototype, "getAttributeNS").mockImplementation(function (
		this: Element,
		namespace: string | null,
		name: string,
	) {
		return getAttributeNS.call(this, namespace, name) ?? this.getAttribute(`w:${name}`);
	});
});

afterEach(() => vi.restoreAllMocks());

it.each(["ar-SA", "en-US"] as const)("keeps Word entry boundaries in every %s section", async (locale) => {
	const data = createSampleResumeData("Nora Example", locale);
	data.metadata.page.locale = locale;
	const ar = locale === "ar-SA";
	const title = ar ? "العمل التطوعي والجوائز" : "Awards";
	const custom = ar
		? ["<p>جائزة أفضل مشروع رقمي</p><p>ملتقى المثال</p>", "<ul><li>مرشد متطوع</li><li>نادي المثال</li></ul>"]
		: [
				"<p>Best Digital Project Award</p><p>Example Forum</p>",
				"<ul><li>Volunteer Mentor</li><li>Example Club</li></ul>",
			];
	data.customSections = [
		{
			...data.summary,
			id: "activities",
			type: "summary",
			title,
			items: custom.map((content, index) => ({ id: `activity-${index}`, hidden: false, content })),
		},
	];
	data.sections.profiles.items = ["Example Network", "Example Portfolio"].map((network, index) => ({
		id: `profile-${index}`,
		hidden: false,
		icon: "",
		iconColor: "",
		network,
		username: "fictional",
		website: { url: `https://example.test/${index}`, label: "", inlineLink: false },
	}));
	const [reference] = data.sections.references.items;
	const [, skill] = data.sections.skills.items;
	assert(reference && skill);
	reference.phone = "+1 202 555 0101";
	const sections = Object.keys(data.sections) as (keyof typeof data.sections)[];
	for (const section of sections) {
		const items: (typeof data.sections)[(typeof sections)[number]]["items"][number][] = data.sections[section].items;
		const [item] = items;
		if (item && items.length === 1) items.push({ ...item, id: `${section}-second` });
	}
	skill.keywords = ["SQL", "Azure"];
	const [, interest] = data.sections.interests.items;
	assert(interest);
	interest.name = ar ? "التعليم" : "Teaching";
	data.metadata.layout.pages = [{ fullWidth: true, main: ["summary", ...sections, "activities"], sidebar: [] }];
	const blob = await buildDocx(data, (id) => getResumeSectionTitle(data, id), { profile: "a05" });
	const source = extractDocxText(readDocxZip(new Uint8Array(await blob.arrayBuffer())));
	const result = parseDocxResume(source, { locale });
	expect(result.summary.content).toBe(data.summary.content);
	expect.soft(result.customSections).toMatchObject([{ title, items: custom.map((content) => ({ content })) }]);
	expect(Object.fromEntries(sections.map((section) => [section, result.sections[section].items.length]))).toEqual(
		Object.fromEntries(sections.map((section) => [section, data.sections[section].items.length])),
	);
	expect(result.sections.interests.items).toMatchObject(
		data.sections.interests.items.map(({ name, keywords }) => ({ name, keywords })),
	);
	expect(result.sections.profiles.items).toMatchObject(
		data.sections.profiles.items.map(({ network, username, website }) => ({ network, username, website })),
	);
	expect(result.sections.references.items.map(({ phone }) => phone)).toEqual(["+1 202 555 0101", "+1 202 555 0101"]);
});
