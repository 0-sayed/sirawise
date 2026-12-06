import type { UiLocale } from "@reactive-resume/utils/locale";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";

// Fictional example from the approved Start screen.
export function startSample(locale: UiLocale) {
	const ar = locale === "ar-SA";
	const text = (arabic: string, english: string) => (ar ? arabic : english);
	const resume = structuredClone(defaultResumeData);
	const role = text("محاسبة أولى", "Senior Accountant");
	const name = text("نورة القحطاني", "Noura Al-Qahtani");
	const location = text("الرياض", "Riyadh");
	const website = { url: "", label: "", inlineLink: false };
	Object.assign(resume.basics, {
		name,
		headline: role,
		email: "noura@example.test",
		phone: "+966 5X XXX XXXX",
		location,
	});
	resume.summary.content = text(
		"<p>محاسبة أولى متخصصة في التقارير المالية وتسوية الحسابات. أتابع الإقفال الشهري وأراجع فروقات الميزانية.</p>",
		"<p>Senior accountant specializing in financial reporting and account reconciliation. I oversee monthly close and review budget variances.</p>",
	);
	resume.sections.experience.items = [
		{
			id: "sample-work",
			hidden: false,
			company: text("شركة الأفق للتجارة", "Al Ofoq Trading"),
			position: role,
			location,
			period: text("يناير 2021 – حتى الآن", "January 2021 – Present"),
			description: text(
				"<p>اختصرت مدة الإقفال الشهري من سبعة أيام إلى خمسة بتوحيد خطوات مطابقة الحسابات.</p>",
				"<p>Cut the monthly close from seven days to five by standardizing account reconciliation.</p>",
			),
			website,
			roles: [],
		},
	];
	resume.sections.education.items = [
		{
			id: "sample-education",
			hidden: false,
			school: text("جامعة الملك سعود", "King Saud University"),
			degree: text("بكالوريوس", "Bachelor’s degree"),
			area: text("المحاسبة", "Accounting"),
			location,
			period: text("يونيو 2019", "June 2019"),
			grade: "",
			website,
			description: "",
		},
	];
	resume.sections.skills.items = [
		text("التقارير المالية", "Financial reporting"),
		text("تسوية الحسابات", "Account reconciliation"),
		text("تحليل الميزانيات", "Budget analysis"),
	].map((skill, index) => ({
		id: `sample-skill-${index}`,
		hidden: false,
		icon: "",
		iconColor: "",
		name: skill,
		proficiency: "",
		level: 0,
		keywords: [],
	}));
	resume.metadata.template = "lapras";
	resume.metadata.page.locale = locale;
	resume.metadata.layout.pages = [
		{ fullWidth: true, main: ["summary", "experience", "education", "skills"], sidebar: [] },
	];
	// This color belongs to the sample PDF, which renders outside the interface.
	resume.metadata.design.colors.primary = "#2e6b46";
	return resume;
}
