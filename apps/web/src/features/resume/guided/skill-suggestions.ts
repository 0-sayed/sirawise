const families = [
	{
		titles: ["accountant", "financial accountant", "محاسب", "محاسبة", "محاسب مالي", "محاسبة مالية"],
		categories: ["accounting", "bookkeeping", "محاسبة"],
		ar: [
			"التقارير المالية",
			"تسوية الحسابات",
			"تحليل الميزانيات",
			"Excel",
			"الإقفال الشهري",
			"ضريبة القيمة المضافة",
			"إدارة التدفق النقدي",
			"المعايير الدولية للتقارير المالية",
		],
		en: [
			"Financial reporting",
			"Account reconciliation",
			"Budget analysis",
			"Excel",
			"Monthly close",
			"Value-added tax",
			"Cash flow management",
			"IFRS",
		],
	},
	{
		titles: [
			"HR specialist",
			"human resources specialist",
			"recruiter",
			"أخصائي موارد بشرية",
			"أخصائية موارد بشرية",
			"مسؤول توظيف",
			"مسؤولة توظيف",
		],
		categories: ["human resources", "HR", "payroll", "موارد بشرية", "توظيف"],
		ar: ["التوظيف", "إدارة ملفات الموظفين", "نظام العمل السعودي", "منصة قوى", "إعداد الرواتب"],
		en: ["Recruiting", "Employee records", "Saudi labor law", "Qiwa", "Payroll administration"],
	},
	{
		titles: [
			"data analyst",
			"business intelligence analyst",
			"BI analyst",
			"محلل بيانات",
			"محللة بيانات",
			"محلل ذكاء أعمال",
			"محللة ذكاء أعمال",
		],
		categories: ["data analytics", "business intelligence", "تحليل البيانات", "ذكاء أعمال"],
		ar: ["SQL", "تصوّر البيانات", "Excel", "تنظيف البيانات", "Power BI", "التحليل الإحصائي"],
		en: ["SQL", "Data visualization", "Excel", "Data cleaning", "Power BI", "Statistical analysis"],
	},
	{
		titles: [
			"product designer",
			"UX designer",
			"UI designer",
			"مصمم منتجات",
			"مصممة منتجات",
			"مصمم تجربة مستخدم",
			"مصممة تجربة مستخدم",
		],
		categories: ["product design", "user experience", "UX", "UI", "تجربة المستخدم", "تصميم المنتجات"],
		ar: ["تصميم التفاعل", "أبحاث المستخدمين", "Figma", "النماذج الأولية", "اختبار قابلية الاستخدام", "أنظمة التصميم"],
		en: ["Interaction design", "User research", "Figma", "Prototyping", "Usability testing", "Design systems"],
	},
	{
		titles: ["customer service representative", "customer support specialist", "ممثل خدمة عملاء", "ممثلة خدمة عملاء"],
		categories: ["customer service", "customer support", "خدمة عملاء", "خدمة العملاء"],
		ar: ["حل الشكاوى", "إدارة تذاكر الدعم", "التواصل مع العملاء", "أنظمة CRM", "متابعة رضا العملاء"],
		en: [
			"Complaint resolution",
			"Support ticket management",
			"Customer communication",
			"CRM systems",
			"Customer satisfaction tracking",
		],
	},
	{
		titles: [
			"sales representative",
			"sales specialist",
			"sales executive",
			"account executive",
			"مندوب مبيعات",
			"مندوبة مبيعات",
		],
		categories: ["sales", "مبيعات"],
		ar: ["إدارة علاقات العملاء", "التفاوض", "إعداد عروض الأسعار", "إدارة فرص البيع", "تحليل المبيعات"],
		en: [
			"Customer relationship management",
			"Negotiation",
			"Quote preparation",
			"Pipeline management",
			"Sales analysis",
		],
	},
	{
		titles: ["civil engineer", "site engineer", "مهندس مدني", "مهندسة مدنية", "مهندس موقع", "مهندسة موقع"],
		categories: ["civil engineering", "هندسة مدنية"],
		ar: ["الإشراف على الموقع", "AutoCAD", "حصر الكميات", "مراجعة المخططات", "ضبط الجودة"],
		en: ["Site supervision", "AutoCAD", "Quantity takeoff", "Drawing review", "Quality control"],
	},
	{
		titles: ["nurse", "registered nurse", "staff nurse", "ممرض", "ممرضة", "أخصائي تمريض", "أخصائية تمريض"],
		categories: ["nursing", "تمريض"],
		ar: ["تقييم حالة المرضى", "توثيق الرعاية", "مكافحة العدوى", "إعطاء الأدوية", "تثقيف المرضى"],
		en: [
			"Patient assessment",
			"Care documentation",
			"Infection control",
			"Medication administration",
			"Patient education",
		],
	},
];

export function skillKey(value: string): string {
	return value.normalize("NFKC").toLowerCase().trim().replace(/\s+/gu, " ");
}

function titleKey(value: string): string {
	return skillKey(value)
		.replace(/[ً-ْـ]/gu, "")
		.replace(/[أإآٱ]/gu, "ا")
		.replace(/ى/gu, "ي")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.split(" ")
		.filter((word) => !["اول", "اولي", "مساعد", "مساعدة", "senior", "junior", "lead", "sr", "jr"].includes(word))
		.join(" ")
		.trim();
}

const titleIndex = new Map(
	families.flatMap((family) => family.titles.map((title) => [titleKey(title), family] as const)),
);
const categories = families
	.flatMap((family) => family.categories.map((category) => ({ phrase: titleKey(category), family })))
	.sort((a, b) => b.phrase.length - a.phrase.length);

export function suggestSkills(headline: string, locale: string, currentNames: readonly string[]): string[] {
	const title = titleKey(headline);
	const match = titleIndex.get(title) ?? categories.find(({ phrase }) => ` ${title} `.includes(` ${phrase} `))?.family;
	if (!match) return [];
	const current = new Set(currentNames.map(skillKey));
	return match[locale.startsWith("ar") ? "ar" : "en"].filter((name) => !current.has(skillKey(name)));
}
