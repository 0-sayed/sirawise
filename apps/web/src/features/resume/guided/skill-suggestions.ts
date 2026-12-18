import { removeArabicDiacritics } from "@reactive-resume/utils/string";

type SkillFamily = {
	titles: readonly string[];
	categories: readonly string[];
	ar: readonly string[];
	en: readonly string[];
};

const families: readonly SkillFamily[] = [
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
		titles: [
			"customer service representative",
			"customer support specialist",
			"call center agent",
			"call centre agent",
			"ممثل خدمة عملاء",
			"ممثلة خدمة عملاء",
		],
		categories: ["customer service", "customer support", "call center", "call centre", "خدمة عملاء", "خدمة العملاء"],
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
		titles: ["nurse", "registered nurse", "staff nurse", "RN", "ممرض", "ممرضة", "أخصائي تمريض", "أخصائية تمريض"],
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
	{
		titles: [
			"software engineer",
			"software developer",
			"backend developer",
			"back end developer",
			"frontend developer",
			"front end developer",
			"full stack developer",
			"web developer",
			"mobile developer",
			"مبرمج",
			"مبرمجة",
			"مطور برمجيات",
			"مطورة برمجيات",
			"مهندس برمجيات",
			"مهندسة برمجيات",
		],
		categories: ["software development", "software engineering", "تطوير البرمجيات", "هندسة البرمجيات"],
		ar: [
			"Git",
			"اختبار البرمجيات",
			"مراجعة الشفرة",
			"تصحيح الأخطاء",
			"تصميم واجهات API",
			"قواعد البيانات",
			"توثيق البرمجيات",
			"التكامل المستمر",
		],
		en: [
			"Git",
			"Software testing",
			"Code review",
			"Debugging",
			"API design",
			"Databases",
			"Software documentation",
			"Continuous integration",
		],
	},
	{
		titles: [
			"IT",
			"IT specialist",
			"IT manager",
			"IT technician",
			"IT officer",
			"IT support",
			"IT support technician",
			"help desk technician",
			"systems administrator",
			"network administrator",
			"أخصائي تقنية معلومات",
			"أخصائية تقنية معلومات",
			"فني دعم فني",
			"مسؤول تقنية المعلومات",
			"مسؤولة تقنية المعلومات",
		],
		categories: [
			"information technology",
			"technical support",
			"تقنية المعلومات",
			"تكنولوجيا المعلومات",
			"الدعم الفني",
		],
		ar: [
			"الدعم الفني",
			"استكشاف الأعطال",
			"إدارة حسابات المستخدمين",
			"إدارة تذاكر الدعم",
			"إعداد الأجهزة",
			"إدارة الشبكات",
			"النسخ الاحتياطي",
			"توثيق الإجراءات",
		],
		en: [
			"Technical support",
			"Troubleshooting",
			"User account administration",
			"Support ticket management",
			"Device setup",
			"Network administration",
			"Backups",
			"Procedure documentation",
		],
	},
	{
		titles: [
			"project manager",
			"project coordinator",
			"program manager",
			"programme manager",
			"PMO analyst",
			"مدير مشاريع",
			"مديرة مشاريع",
			"مدير المشروع",
			"مديرة المشروع",
			"مدير المشاريع",
			"مديرة المشاريع",
			"منسق مشاريع",
			"منسقة مشاريع",
		],
		categories: ["project management", "PMO", "إدارة المشاريع", "إدارة المشروعات", "إدارة البرامج"],
		ar: [
			"تخطيط المشاريع",
			"إدارة المخاطر",
			"إدارة أصحاب المصلحة",
			"الجدولة",
			"متابعة الميزانية",
			"إعداد تقارير التقدم",
			"إدارة نطاق المشروع",
			"تنسيق فرق العمل",
		],
		en: [
			"Project planning",
			"Risk management",
			"Stakeholder management",
			"Scheduling",
			"Budget tracking",
			"Progress reporting",
			"Project scope management",
			"Team coordination",
		],
	},
	{
		titles: [
			"marketing specialist",
			"digital marketer",
			"brand manager",
			"social media specialist",
			"أخصائي تسويق",
			"أخصائية تسويق",
			"مسوق رقمي",
			"مسوقة رقمية",
		],
		categories: ["marketing", "social media", "تسويق", "التسويق", "التواصل الاجتماعي"],
		ar: [
			"تحسين محركات البحث",
			"تخطيط الحملات",
			"أبحاث السوق",
			"استراتيجية المحتوى",
			"تحليل أداء الحملات",
			"إدارة وسائل التواصل",
			"تقسيم الجمهور",
			"كتابة المحتوى",
		],
		en: [
			"Search engine optimization",
			"Campaign planning",
			"Market research",
			"Content strategy",
			"Campaign analytics",
			"Social media management",
			"Audience segmentation",
			"Copywriting",
		],
	},
	{
		titles: [
			"financial analyst",
			"finance analyst",
			"FP&A analyst",
			"finance manager",
			"محلل مالي",
			"محللة مالية",
			"مدير مالي",
			"مديرة مالية",
		],
		categories: ["finance", "financial planning", "financial analysis", "التحليل المالي", "التخطيط المالي"],
		ar: [
			"النمذجة المالية",
			"إعداد الميزانيات",
			"التنبؤ المالي",
			"تحليل الانحرافات",
			"تحليل التدفق النقدي",
			"التقارير المالية",
			"Excel",
			"تحليل التكاليف",
		],
		en: [
			"Financial modeling",
			"Budgeting",
			"Financial forecasting",
			"Variance analysis",
			"Cash flow analysis",
			"Financial reporting",
			"Excel",
			"Cost analysis",
		],
	},
	{
		titles: [
			"operations manager",
			"operations coordinator",
			"operations supervisor",
			"مدير عمليات",
			"مديرة عمليات",
			"منسق عمليات",
			"منسقة عمليات",
		],
		categories: ["operations", "إدارة العمليات", "العمليات التشغيلية"],
		ar: [
			"تحسين العمليات",
			"متابعة مؤشرات الأداء",
			"تخطيط الموارد",
			"تنسيق فرق العمل",
			"جدولة المناوبات",
			"إعداد التقارير التشغيلية",
			"توثيق الإجراءات",
			"إدارة الجودة",
		],
		en: [
			"Process improvement",
			"KPI tracking",
			"Resource planning",
			"Team coordination",
			"Shift scheduling",
			"Operational reporting",
			"Procedure documentation",
			"Quality management",
		],
	},
	{
		titles: [
			"logistics coordinator",
			"supply chain specialist",
			"warehouse supervisor",
			"procurement specialist",
			"منسق لوجستي",
			"منسقة لوجستية",
			"مشرف مستودع",
			"مشرفة مستودع",
			"أخصائي مشتريات",
			"أخصائية مشتريات",
		],
		categories: [
			"logistics",
			"supply chain",
			"warehousing",
			"procurement",
			"اللوجستيات",
			"سلسلة الإمداد",
			"سلاسل الإمداد",
			"المشتريات",
		],
		ar: [
			"إدارة المخزون",
			"تخطيط الشحنات",
			"تنسيق الموردين",
			"إدارة المستودعات",
			"تتبع الطلبات",
			"تخطيط التوريد",
			"توثيق الشحن",
			"تحليل تكاليف النقل",
		],
		en: [
			"Inventory management",
			"Shipment planning",
			"Supplier coordination",
			"Warehouse management",
			"Order tracking",
			"Supply planning",
			"Shipping documentation",
			"Transport cost analysis",
		],
	},
	{
		titles: [
			"mechanical engineer",
			"maintenance engineer",
			"مهندس ميكانيكي",
			"مهندسة ميكانيكية",
			"مهندس صيانة",
			"مهندسة صيانة",
		],
		categories: ["mechanical engineering", "mechanical maintenance", "هندسة ميكانيكية", "الصيانة الميكانيكية"],
		ar: [
			"الصيانة الوقائية",
			"تحليل الأعطال",
			"قراءة الرسومات الهندسية",
			"تصميم الأنظمة الميكانيكية",
			"اختبار المعدات",
			"إدارة قطع الغيار",
			"السلامة الصناعية",
			"إعداد التقارير الفنية",
		],
		en: [
			"Preventive maintenance",
			"Failure analysis",
			"Engineering drawing interpretation",
			"Mechanical system design",
			"Equipment testing",
			"Spare parts management",
			"Industrial safety",
			"Technical reporting",
		],
	},
	{
		titles: [
			"electrical engineer",
			"power engineer",
			"مهندس كهرباء",
			"مهندسة كهرباء",
			"مهندس كهربائي",
			"مهندسة كهربائية",
		],
		categories: ["electrical engineering", "electrical maintenance", "هندسة كهربائية", "الصيانة الكهربائية"],
		ar: [
			"تصميم الأنظمة الكهربائية",
			"مراجعة المخططات",
			"السلامة الكهربائية",
			"اختبار المعدات الكهربائية",
			"تحليل الأعطال",
			"حساب الأحمال",
			"الصيانة الوقائية",
			"إعداد التقارير الفنية",
		],
		en: [
			"Electrical system design",
			"Drawing review",
			"Electrical safety",
			"Electrical equipment testing",
			"Fault analysis",
			"Load calculations",
			"Preventive maintenance",
			"Technical reporting",
		],
	},
	{
		titles: ["teacher", "school teacher", "معلم", "معلمة", "مدرس", "مدرسة"],
		categories: ["teaching", "التدريس", "التعليم المدرسي"],
		ar: [
			"تخطيط الدروس",
			"إدارة الصف",
			"تقييم الطلاب",
			"التعليم المتمايز",
			"تصميم الأنشطة التعليمية",
			"التواصل مع أولياء الأمور",
			"التعليم الرقمي",
			"متابعة تقدم الطلاب",
		],
		en: [
			"Lesson planning",
			"Classroom management",
			"Student assessment",
			"Differentiated instruction",
			"Learning activity design",
			"Parent communication",
			"Digital teaching",
			"Student progress monitoring",
		],
	},
	{
		titles: [
			"healthcare coordinator",
			"patient care coordinator",
			"medical receptionist",
			"منسق رعاية صحية",
			"منسقة رعاية صحية",
			"موظف استقبال طبي",
			"موظفة استقبال طبي",
		],
		categories: ["healthcare administration", "hospital administration", "إدارة الرعاية الصحية", "إدارة المستشفيات"],
		ar: [
			"تنسيق المواعيد",
			"تسجيل المرضى",
			"إدارة السجلات الطبية",
			"سرية معلومات المرضى",
			"تنسيق الإحالات",
			"خدمة المرضى",
			"التنسيق مع الفرق الصحية",
			"إعداد التقارير",
		],
		en: [
			"Appointment scheduling",
			"Patient registration",
			"Medical records administration",
			"Patient confidentiality",
			"Referral coordination",
			"Patient service",
			"Healthcare team coordination",
			"Reporting",
		],
	},
	{
		titles: [
			"administrative assistant",
			"admin assistant",
			"executive assistant",
			"office administrator",
			"office manager",
			"مساعد إداري",
			"مساعدة إدارية",
			"سكرتير",
			"سكرتيرة",
			"مدير مكتب",
			"مديرة مكتب",
		],
		categories: ["office administration", "administrative support", "الدعم الإداري", "إدارة المكاتب"],
		ar: [
			"إدارة المواعيد",
			"تنسيق الاجتماعات",
			"إعداد المراسلات",
			"إدارة الملفات",
			"إعداد محاضر الاجتماعات",
			"Microsoft Office",
			"تنظيم السفر",
			"إدخال البيانات",
		],
		en: [
			"Calendar management",
			"Meeting coordination",
			"Business correspondence",
			"Records management",
			"Meeting minutes",
			"Microsoft Office",
			"Travel coordination",
			"Data entry",
		],
	},
];

export function skillKey(value: string): string {
	return value.normalize("NFKC").toLowerCase().trim().replace(/\s+/gu, " ");
}

const seniority = new Set(["اول", "اولي", "senior", "junior", "lead", "sr", "jr"]);

function titleKey(value: string): string {
	return removeArabicDiacritics(skillKey(value))
		.replace(/ـ/gu, "")
		.replace(/[أإآٱ]/gu, "ا")
		.replace(/ى/gu, "ي")
		.replace(/ة/gu, "ه")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.split(" ")
		.filter((word) => word && !seniority.has(word))
		.join(" ");
}

const titleIndex = new Map(
	families.flatMap((family) => family.titles.map((title) => [titleKey(title), family] as const)),
);
const titlePhrases = [...titleIndex].filter(([alias]) => alias.length > 3).sort(([a], [b]) => b.length - a.length);
const categories = families
	.flatMap((family) => family.categories.map((category) => [titleKey(category), family] as const))
	.sort(([a], [b]) => b.length - a.length);

// Allow one missing, extra, changed or transposed character in a substantial word.
function isOneTypo(a: string, b: string): boolean {
	const shorter = a.length <= b.length ? a : b;
	const longer = a.length <= b.length ? b : a;
	if (shorter.length < 4 || longer.length < 5 || longer.length - shorter.length > 1) return false;
	let index = 0;
	while (index < shorter.length && shorter[index] === longer[index]) index++;
	if (shorter.length !== longer.length) return shorter.slice(index) === longer.slice(index + 1);
	return (
		shorter.slice(index + 1) === longer.slice(index + 1) ||
		(shorter[index] === longer[index + 1] &&
			shorter[index + 1] === longer[index] &&
			shorter.slice(index + 2) === longer.slice(index + 2))
	);
}

function matchTitleTypo(title: string): SkillFamily | undefined {
	const words = title.split(" ");
	let match: SkillFamily | undefined;
	for (const [alias, family] of titleIndex) {
		const aliasWords = alias.split(" ");
		if (aliasWords.length !== words.length) continue;
		const differences = aliasWords.flatMap((word, index) => {
			const inputWord = words[index];
			return inputWord && word !== inputWord ? [[word, inputWord] as const] : [];
		});
		const [difference] = differences;
		if (!difference || differences.length !== 1 || !isOneTypo(...difference)) continue;
		if (match && match !== family) return undefined;
		match = family;
	}
	return match;
}

export function suggestSkills(headline: string, locale: string, currentNames: readonly string[]): string[] {
	const title = titleKey(headline);
	const containsPhrase = ([phrase]: readonly [string, SkillFamily]) => ` ${title} `.includes(` ${phrase} `);
	const match =
		titleIndex.get(title) ??
		titlePhrases.find(containsPhrase)?.[1] ??
		matchTitleTypo(title) ??
		categories.find(containsPhrase)?.[1];
	if (!match) return [];
	const current = new Set(currentNames.map(skillKey));
	return match[locale.startsWith("ar") ? "ar" : "en"].filter((name) => !current.has(skillKey(name)));
}
