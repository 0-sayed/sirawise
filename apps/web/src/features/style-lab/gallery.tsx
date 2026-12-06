import { useLingui } from "@lingui/react/macro";
import { memo, useState } from "react";
import { Avatar, AvatarFallback } from "@reactive-resume/ui/components/avatar";
import { Badge, CountBadge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { DataTable } from "@reactive-resume/ui/components/data-table";
import { DialogFooter } from "@reactive-resume/ui/components/dialog";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { Input } from "@reactive-resume/ui/components/input";
import { ProgressRing } from "@reactive-resume/ui/components/progress-ring";
import { ScrollArea } from "@reactive-resume/ui/components/scroll-area";
import { SectionCard, SectionCardTitle } from "@reactive-resume/ui/components/section-card";
import { Spinner } from "@reactive-resume/ui/components/spinner";
import { Tabs, TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { DashboardHeader, DashboardPage, PageHeader } from "@/components/layout/page-header";
import { SidebarFrame, SidebarLabel, sidebarItemProps } from "@/components/layout/sidebar";
import { BrandIcon } from "@/components/ui/brand-icon";
import { CalendarEvent } from "@/features/applications/components/calendar-event";
import { InsightBar } from "@/features/applications/components/insight-chart";
import { ShellSearchButton } from "@/features/command-palette/trigger";

const doNothing = () => {};

type GalleryProps = {
	pageName: string;
	onBack: () => void;
};

export function ComponentGallery({ pageName, onBack }: GalleryProps) {
	const { t } = useLingui();
	const title = t({ message: "Component gallery", context: "styleLab.gallery" });
	const compareLabel = t({ message: "Compare light and dark", context: "styleLab.audit" });
	const [compare, setCompare] = useState(false);
	return (
		<section data-style-lab-gallery data-style-part="page" aria-label={title} className="bg-bg">
			<div
				data-style-gallery-back
				className="sticky top-0 z-40 flex items-center gap-2 border-b border-line bg-raised px-4 py-2"
			>
				<Button variant="secondary" onClick={onBack}>
					<Icon name="arrow-left" className="rtl:rotate-180" />
					{t({ message: `Back to ${pageName}`, context: "styleLab.gallery" })}
				</Button>
				<IconButton
					icon="circle-half"
					label={compareLabel}
					aria-pressed={compare}
					variant="control"
					onClick={() => setCompare(!compare)}
				/>
			</div>
			{compare && (
				<div data-lab-mode-pair className="grid grid-cols-2 gap-2 p-3">
					{(["light", "dark"] as const).map((mode) => (
						<div
							key={mode}
							data-style-lab-mode={mode}
							className={mode === "dark" ? "dark grid gap-2 rounded-lg p-3" : "grid gap-2 rounded-lg p-3"}
						>
							<Button>{title}</Button>
						</div>
					))}
				</div>
			)}
			<GallerySpecimens title={title} />
		</section>
	);
}

const GallerySpecimens = memo(function GallerySpecimens({ title }: { title: string }) {
	const { i18n } = useLingui();
	const ar = i18n.locale === "ar-SA";
	const documents = ar ? "المستندات" : "Documents";
	const applications = ar ? "طلبات التوظيف" : "Applications";
	const interview = ar ? "مقابلة" : "Interview";
	const draft = ar ? "مسودة" : "Draft";
	const role = ar ? "مصمم منتجات" : "Product designer";
	const company = ar ? "استوديو المثال" : "Example Studio";
	const example = ar ? "السيرة المهنية" : "Professional résumé";
	const save = ar ? "حفظ" : "Save";
	const cancel = ar ? "إلغاء" : "Cancel";
	const eventStart = new Date("2026-06-10T07:00:00Z");
	const eventEnd = new Date("2026-06-10T08:00:00Z");
	const calendar = (["screening", "technical"] as const).map((kind) => ({
		start: eventStart,
		end: eventEnd,
		application: { company, role },
		interview: { id: kind, kind, durationMinutes: 60, location: "" },
	}));

	return (
		<>
			<DashboardHeader start={<BrandIcon />} search={<ShellSearchButton onClick={doNothing} />}>
				<Avatar size="account">
					<AvatarFallback>{ar ? "س" : "S"}</AvatarFallback>
				</Avatar>
			</DashboardHeader>
			<div data-style-gallery-layout>
				<SidebarFrame label={ar ? "التنقل" : "Navigation"}>
					<span {...sidebarItemProps()} aria-current="page">
						<Icon name="file-text" />
						<SidebarLabel>{documents}</SidebarLabel>
						<CountBadge>
							<bdi dir="ltr">99+</bdi>
						</CountBadge>
					</span>
					<span {...sidebarItemProps()}>
						<Icon name="briefcase" />
						<SidebarLabel>{applications}</SidebarLabel>
					</span>
				</SidebarFrame>
				<DashboardPage density="compact">
					<PageHeader title={title} description={ar ? "معاينة بأمثلة تجريبية." : "Preview with sample content."} />
					<div data-style-gallery-grid>
						<SectionCard>
							<SectionCardTitle>{documents}</SectionCardTitle>
							<p className="type-body text-ink-2">{example}</p>
							<div className="flex flex-wrap items-center gap-2">
								<Badge shape="tag" variant="accent">
									{role}
								</Badge>
								<Badge shape="tag" variant="neutral">
									{ar ? "قريبًا" : "Upcoming"}
								</Badge>
								<Badge variant="warn">
									<Icon name="warning" />
									{draft}
								</Badge>
								<Badge variant="info">
									<Icon name="info" />
									{interview}
								</Badge>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<Button>
									<Icon name="check" />
									{save}
								</Button>
								<Button variant="secondary">{cancel}</Button>
								<IconButton icon="copy" label={ar ? "نسخ" : "Copy"} variant="quiet" />
							</div>
							<Tabs defaultValue="documents">
								<TabsList aria-label={ar ? "العرض" : "View"}>
									<TabsTrigger value="documents">{documents}</TabsTrigger>
									<TabsTrigger value="applications">{applications}</TabsTrigger>
								</TabsList>
							</Tabs>
						</SectionCard>
						<SectionCard>
							<SectionCardTitle>{ar ? "نموذج المستند" : "Document form"}</SectionCardTitle>
							<form className="grid gap-2" onSubmit={(event) => event.preventDefault()}>
								<label data-style-gallery-focus-target className="grid gap-1 type-label">
									{ar ? "اسم المستند" : "Document name"}
									<Input data-style-gallery-focused defaultValue={example} />
								</label>
								<label className="grid gap-1 type-label">
									{ar ? "نوع المستند" : "Document type"}
									<Input disabled value={ar ? "سيرة ذاتية" : "Résumé"} />
								</label>
								<label className="flex items-center gap-2 type-label">
									<Checkbox defaultChecked />
									{ar ? "تضمين الملخص" : "Include summary"}
								</label>
							</form>
						</SectionCard>
						<SectionCard data-style-gallery-wide>
							<SectionCardTitle>{applications}</SectionCardTitle>
							<DataTable className="application-list" data-style-part="table application-table">
								<thead>
									<tr>
										<th scope="col">{ar ? "الشركة" : "Company"}</th>
										<th scope="col">{ar ? "الحالة" : "Status"}</th>
									</tr>
								</thead>
								<tbody>
									<tr>
										<td>{company}</td>
										<td>
											<Badge variant="info">{interview}</Badge>
										</td>
									</tr>
									<tr>
										<td>{ar ? "شركة النموذج" : "Sample Co."}</td>
										<td>
											<Badge variant="warn">{draft}</Badge>
										</td>
									</tr>
									<tr>
										<td>{ar ? "فريق التجربة" : "Demo Team"}</td>
										<td>
											<Badge variant="accent">{ar ? "عرض" : "Offer"}</Badge>
										</td>
									</tr>
								</tbody>
							</DataTable>
						</SectionCard>
						<SectionCard>
							<SectionCardTitle>{ar ? "المواعيد" : "Calendar"}</SectionCardTitle>
							{calendar.map((item) => (
								<CalendarEvent
									key={item.interview.id}
									item={item}
									timeZone="Asia/Riyadh"
									presentation="agenda"
									onOpen={doNothing}
								/>
							))}
						</SectionCard>
						<SectionCard>
							<SectionCardTitle>{ar ? "إحصاءات الطلبات" : "Application insights"}</SectionCardTitle>
							<ul className="grid gap-3">
								<InsightBar label={applications} count={8} denominator={10} maximum={10} status="applied" />
								<InsightBar label={interview} count={3} denominator={10} maximum={10} status="interview" />
							</ul>
							<ProgressRing value={65} label={ar ? "اكتمال السيرة" : "Résumé progress"} compact />
						</SectionCard>
						<SectionCard>
							<SectionCardTitle>{ar ? "مساحة التحرير" : "Editor canvas"}</SectionCardTitle>
							<div data-slot="cv-canvas" className="grid justify-items-center rounded-md bg-stage p-4">
								<div className="border border-line bg-paper px-6 py-8 text-paper-ink">
									<p lang="en" className="type-body">
										Sample résumé
									</p>
									<p lang="ar" className="type-body">
										مثال للسيرة الذاتية
									</p>
								</div>
							</div>
						</SectionCard>
						<SectionCard>
							<SectionCardTitle>{ar ? "الحالات" : "Empty and loading states"}</SectionCardTitle>
							<EmptyState icon="file-text" title={ar ? "لا توجد مستندات" : "No documents yet"} />
							<ScrollArea data-style-gallery-scroll className="rounded-md border border-line">
								<div className="flex items-center gap-2 p-3 type-label">
									<Spinner label={ar ? "جارٍ التحميل" : "Loading"} />
									{ar ? "جارٍ التحميل" : "Loading"}
								</div>
								<div className="flex items-center gap-2 p-3 type-label">
									<Icon name="file-text" />
									{example}
								</div>
								<div className="flex items-center gap-2 p-3 type-label">
									<Icon name="briefcase" />
									{applications}
								</div>
							</ScrollArea>
						</SectionCard>
					</div>
					<SectionCard>
						<SectionCardTitle>{ar ? "التنبيهات والنوافذ" : "Messages and overlays"}</SectionCardTitle>
						<div data-style-gallery-grid>
							<div className="flex flex-wrap items-start gap-2">
								<div data-lab-example="toast" data-slot="toast" data-status="success">
									<Icon name="check-circle" />
									{ar ? "تم الحفظ" : "Changes saved"}
								</div>
								<div data-lab-example="tooltip" data-slot="tooltip-content">
									{ar ? "نسخ الرابط" : "Copy link"}
								</div>
							</div>
							<div
								data-slot="popover-content"
								className="grid gap-3 rounded-xl border border-line bg-raised p-4 shadow-e1"
							>
								<p className="type-label font-semibold">{ar ? "تفاصيل المستند" : "Document details"}</p>
								<p className="type-body text-ink-2">{role}</p>
							</div>
							<div
								data-slot="dropdown-menu-content"
								className="grid gap-1 rounded-xl border border-line bg-raised p-2 shadow-e1"
							>
								<Button data-slot="dropdown-menu-item" variant="quiet" size="row" className="justify-start">
									<Icon name="pencil-simple" />
									{ar ? "تعديل الاسم" : "Rename"}
								</Button>
								<Button data-slot="dropdown-menu-item" variant="quiet" size="row" className="justify-start">
									<Icon name="copy" />
									{ar ? "نسخ" : "Copy"}
								</Button>
							</div>
							<div data-style-gallery-scrim className="relative isolate grid rounded-xl bg-sunken p-3">
								<div data-slot="dialog-overlay" className="absolute inset-0 -z-10 rounded-xl bg-scrim" />
								<div
									data-slot="dialog-content"
									className="grid gap-4 rounded-2xl border border-line bg-raised p-6 type-body text-ink"
								>
									<p className="type-section">{ar ? "حفظ المستند" : "Save document"}</p>
									<DialogFooter>
										<Button variant="secondary">{cancel}</Button>
										<Button>{save}</Button>
									</DialogFooter>
								</div>
							</div>
						</div>
					</SectionCard>
				</DashboardPage>
			</div>
		</>
	);
});
