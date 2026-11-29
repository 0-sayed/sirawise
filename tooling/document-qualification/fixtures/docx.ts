import { defaultResumeData } from "@reactive-resume/schema/resume/default";

const email = "synthetic.candidate.with.a.long.contact@example.test";
const phone = "+٩٦٦ (٥٠) ١٢٣-٤٥٦٧";
const site = "https://example.test/profiles/synthetic-candidate";
const url = { url: "", label: "", inlineLink: false };
const languageCases = [
	{
		id: "arabic",
		locale: "ar-SA",
		name: "لَيْلَى السالم",
		summaryTitle: "الملخّص",
		summary: "أُطَوِّرُ خدمات موثوقة.",
		experienceTitle: "الخبرة",
		company: "شركة الأفق",
		first: "قائدة الفريق",
		second: "مهندسة برمجيات",
		custom: "أعمال مختارة",
	},
	{
		id: "english",
		locale: "en-US",
		name: "Ada Synthetic",
		summaryTitle: "Summary",
		summary: "Builds reliable services.",
		experienceTitle: "Experience",
		company: "Horizon Systems",
		first: "Team lead",
		second: "Software engineer",
		custom: "Selected work",
	},
	{
		id: "mixed-rtl",
		locale: "ar-SA",
		name: "لَيْلَى سالم",
		summaryTitle: "الملخّص",
		summary: "للتواصل " + phone + "، أو " + email,
		experienceTitle: "الخبرة",
		company: "شركة Horizon",
		first: "قائدة الفريق",
		second: "Software engineer",
		custom: "مشاريع Node.js",
	},
	{
		id: "mixed-ltr",
		locale: "en-US",
		name: "Leila سالم",
		summaryTitle: "Summary",
		summary: "Develops خدمات آمنة using Node.js.",
		experienceTitle: "Experience",
		company: "Horizon Systems",
		first: "Team lead",
		second: "مهندسة برمجيات",
		custom: "Selected أعمال",
	},
] as const;

export const wordFixtures = languageCases.map((fixture) => {
	const rtl = fixture.locale === "ar-SA";
	const heading = fixture.custom;
	const firstList = rtl ? "التخطيط" : "Planning";
	const subList = rtl ? "اختبار الخدمة" : "Test the service";
	const secondList = rtl ? "التسليم" : "Delivery";
	const firstDate = "٢٠٢٠ / ٢٠٢١";
	const secondDate = "٢٠٢٢ / ٢٠٢٣";
	const firstDetail = rtl ? "أدارت فريقًا صغيرًا." : "Managed a small team.";
	const secondDetail = rtl ? "طورت خدمة موثوقة." : "Built a reliable service.";
	const continuation =
		fixture.id === "english"
			? Array.from(
					{ length: 65 },
					(_, index) => `Project note ${index + 1}. Recorded the result of a synthetic review.`,
				)
			: [];

	const data = structuredClone(defaultResumeData);
	data.metadata.page.locale = fixture.locale;
	data.metadata.page.format = rtl ? "a4" : "letter";
	data.metadata.layout.pages = [
		{ fullWidth: false, main: ["summary"], sidebar: ["experience"] },
		{ fullWidth: true, main: ["selected-work"], sidebar: [] },
	];
	data.basics.name = fixture.name;
	data.basics.email = email;
	data.basics.phone = phone;
	data.basics.website = { ...url, url: site };
	data.summary.content = `<p>${fixture.summary}</p>`;
	data.sections.experience.items = [
		{
			id: "horizon",
			hidden: false,
			company: fixture.company,
			position: "",
			period: "",
			location: "",
			website: url,
			description: "",
			roles: [
				{ id: "lead", position: fixture.first, period: firstDate, description: `<p>${firstDetail}</p>` },
				{ id: "engineer", position: fixture.second, period: secondDate, description: `<p>${secondDetail}</p>` },
			],
		},
	];
	data.customSections = [
		{
			id: "selected-work",
			type: "summary",
			title: heading,
			hidden: false,
			columns: 1,
			icon: "note",
			keepTogether: false,
			startOnNewPage: false,
			items: [
				{
					id: "work",
					hidden: false,
					content:
						`<ol start="4"><li><p>${firstList}</p><ul><li>${subList}</li></ul></li><li>${secondList}</li></ol>` +
						continuation.map((line) => `<p>${line}</p>`).join(""),
				},
			],
		},
	];
	const facts = [
		fixture.name,
		email,
		phone,
		site,
		fixture.summaryTitle,
		fixture.summary,
		fixture.experienceTitle,
		fixture.company,
		fixture.first,
		firstDate,
		firstDetail,
		fixture.second,
		secondDate,
		secondDetail,
		heading,
	];

	return {
		id: fixture.id,
		data,
		paragraphs: [...facts, firstList, subList, secondList, ...continuation],
		pdfText: [...facts, `4. ${firstList}`, `• ${subList}`, `5. ${secondList}`, ...continuation],
		headings: [fixture.summaryTitle, fixture.experienceTitle, heading],
		listParagraphs: [firstList, subList, secondList],
		lists: [
			["OrderedList", 4, 2],
			["BulletList", null, 1],
		],
		links: [`mailto:${email}`, site],
		minimumPages: continuation.length ? 2 : 1,
	};
});
