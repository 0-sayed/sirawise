import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { Template } from "@reactive-resume/schema/templates";
import type { FocusEvent, KeyboardEvent, PointerEvent } from "react";
import { t } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { use, useEffect, useId, useRef, useState } from "react";
import { templateLayouts } from "@reactive-resume/schema/templates";
import { FilterChip, FilterChips } from "@reactive-resume/ui/components/filter-chips";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { Slider } from "@reactive-resume/ui/components/slider";
import { TemplateThumbnail } from "@reactive-resume/ui/components/template-thumbnail";
import { toast } from "@reactive-resume/ui/components/toast";
import { isRTL } from "@reactive-resume/utils/locale";
import { useEditorStore } from "../store";
import { TemplateThumbnailVisibility } from "./thumbnail-visibility";
import { useTemplateThumbnail } from "./thumbnails";
import { getTemplateImageUrl, templates } from "@/dialogs/resume/template/data";
import { useResumeData, useResumeStore, useUpdateResumeData } from "@/features/resume/builder/draft";
import { wordRequirements } from "@/features/resume/export/word-availability";

type Filter = "all" | "one" | "two" | "ats";

const TEMPLATE_IDS = Object.keys(templates) as Template[];

const matchesFilter = (id: Template, filter: Filter) => {
	const layout = templateLayouts[id];
	if (filter === "one") return layout.columns === 1;
	if (filter === "two") return layout.columns === 2;
	if (filter === "ats") return layout.atsSafe;
	return true;
};

const layoutTags = (id: Template) => {
	const layout = templateLayouts[id];
	return [layout.columns === 1 ? t`One column` : t`Two columns`, layout.atsSafe ? t`ATS-safe` : null]
		.filter(Boolean)
		.join(" · ");
};

/** Applies a template with the page's cross-fade and an Undo toast. Font, size and colour carry across. */
function applyTemplate(template: Template) {
	const { resume, updateResumeData, undo } = useResumeStore.getState();
	useEditorStore.getState().setPreviewTemplate(null);
	if (!resume || resume.data.metadata.template === template) return;

	updateResumeData(
		(draft) => {
			draft.metadata.template = template;
		},
		{ newStep: true },
	);
	toast.add({
		description: t`Template changed to ${templates[template].name}`,
		actionProps: { children: t`Undo`, onClick: undo },
	});
}

// Touch has no hover: holding a card this long previews it instead.
const HOLD_TO_PREVIEW_MS = 400;

type TemplateGroupProps = {
	/** Phones: one horizontal strip of cards in the bottom sheet, instead of the two-column grid. */
	layout?: "grid" | "strip";
};

/**
 * Template: filter chips, then thumbnails drawn from the user's own content. Hovering or focusing one (holding
 * it, on touch) previews it on the page; leaving the cards or pressing Esc restores the page; a click applies it.
 */
export function TemplateGroup({ layout = "grid" }: TemplateGroupProps) {
	const data = useResumeData();
	const [filter, setFilter] = useState<Filter>("all");
	const setPreview = useEditorStore((state) => state.setPreviewTemplate);
	// Leaving Design (by shortcut, say) never leaves a preview on the page.
	useEffect(() => () => setPreview(null), [setPreview]);
	if (!data) return null;

	const current = data.metadata.template;
	const shown = TEMPLATE_IDS.filter((id) => matchesFilter(id, filter));
	const filters: { id: Filter; label: string }[] = [
		{ id: "all", label: t`All` },
		{ id: "one", label: t`One column` },
		{ id: "two", label: t`Two columns` },
		{ id: "ats", label: t`ATS-safe` },
	];

	const onGridBlur = (event: FocusEvent<HTMLDivElement>) => {
		if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPreview(null);
	};
	const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key !== "Escape" || !useEditorStore.getState().previewTemplate) return;
		event.stopPropagation();
		setPreview(null);
	};

	return (
		<div className="grid gap-3">
			<p className="type-metadata text-ink-2">{wordRequirements()}</p>
			<FilterChips
				aria-label={t`Show templates`}
				value={filter}
				onValueChange={(value) => setFilter(value as Filter)}
				className="flex flex-wrap items-center gap-1.5"
			>
				{filters.map((option) => (
					<FilterChip key={option.id} value={option.id}>
						{option.label}
					</FilterChip>
				))}
				<span className="ms-auto text-xs text-ink-3">
					<Trans>
						{shown.length} of {TEMPLATE_IDS.length} shown
					</Trans>
				</span>
			</FilterChips>

			{/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- listens for Esc and pointer exit from the cards; each card is a button. */}
			<div
				className={
					layout === "grid"
						? "editor-panel-templates grid grid-cols-2 gap-3"
						: "-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 *:w-28 *:shrink-0 *:snap-start"
				}
				onPointerLeave={() => setPreview(null)}
				onBlur={onGridBlur}
				onKeyDown={onGridKeyDown}
			>
				{shown.map((id) => (
					<TemplateCard
						key={id}
						id={id}
						data={data}
						selected={id === current}
						onPreview={() => setPreview(id === current ? null : id)}
					/>
				))}
			</div>

			{templateLayouts[current].columns === 2 && <SidebarPanel data={data} template={current} />}
		</div>
	);
}

/** The guided review applies a choice immediately. Its file preview always shows the selected template. */
export function ReviewTemplateChoices({ disabled }: { disabled: boolean }) {
	const data = useResumeData();
	const { i18n } = useLingui();
	if (!data) return null;
	const current = data.metadata.template;
	const recommended: Template[] = ["onyx", "lapras", "persian"];
	const options = recommended.includes(current) ? recommended : [...recommended.slice(0, 2), current];
	return (
		<fieldset disabled={disabled} className="grid min-w-0 gap-2">
			<legend className="mb-2 type-label">
				<Trans>CV template</Trans>
			</legend>
			<div className="grid grid-cols-3 gap-2">
				{options.map((id) => (
					<button
						key={id}
						type="button"
						aria-pressed={current === id}
						onClick={() => applyTemplate(id)}
						className="grid min-w-0 justify-items-center gap-2 rounded-lg border border-line bg-chrome p-2 text-center type-metadata hover:border-accent disabled:opacity-60 aria-pressed:border-accent aria-pressed:bg-accent-soft"
					>
						<span className="block w-12">
							<TemplateThumbnail
								src={getTemplateImageUrl(id, i18n.locale)}
								alternateSrc={getTemplateImageUrl(id, i18n.locale.startsWith("ar") ? "en-US" : "ar-SA")}
							/>
						</span>
						<bdi>{templates[id].name}</bdi>
					</button>
				))}
			</div>
		</fieldset>
	);
}

type TemplateCardProps = { id: Template; data: ResumeData; selected: boolean; onPreview: () => void };

function TemplateCard({ id, data, selected, onPreview }: TemplateCardProps) {
	const visible = use(TemplateThumbnailVisibility);
	const { data: thumbnail } = useTemplateThumbnail(id, data, visible);
	const metadata = templates[id];
	const { i18n } = useLingui();
	const hold = useRef<{ timer?: number; previewing: boolean }>({ previewing: false });

	const endHold = () => {
		window.clearTimeout(hold.current.timer);
		if (hold.current.previewing) useEditorStore.getState().setPreviewTemplate(null);
	};

	return (
		<button
			type="button"
			aria-pressed={selected}
			onPointerEnter={(event: PointerEvent) => {
				if (event.pointerType !== "touch") onPreview();
			}}
			onPointerDown={(event: PointerEvent) => {
				if (event.pointerType !== "touch") return;
				hold.current.previewing = false;
				hold.current.timer = window.setTimeout(() => {
					hold.current.previewing = true;
					onPreview();
				}, HOLD_TO_PREVIEW_MS);
			}}
			onPointerUp={endHold}
			onPointerCancel={endHold}
			// A long press shows the preview; it doesn't open the system menu or apply the template.
			onContextMenu={(event) => event.preventDefault()}
			onFocus={onPreview}
			onClick={() => {
				if (hold.current.previewing) {
					hold.current.previewing = false;
					return;
				}
				applyTemplate(id);
			}}
			className="group/card grid gap-1.5 rounded-lg text-start"
		>
			<TemplateThumbnail
				src={thumbnail ?? getTemplateImageUrl(id, i18n.locale)}
				alternateSrc={getTemplateImageUrl(id, i18n.locale.startsWith("ar") ? "en-US" : "ar-SA")}
				selected={selected}
			>
				{selected && (
					<span className="absolute end-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-accent text-on-accent">
						<Icon name="check" size={14} />
					</span>
				)}
			</TemplateThumbnail>
			<span className="text-sm leading-4 font-medium">{metadata.name}</span>
			<span className="text-xs leading-4 text-ink-3">{layoutTags(id)}</span>
		</button>
	);
}

type SidebarPanelProps = { data: ResumeData; template: Template };

/** Two-column templates: the sidebar's side and width. Write moves sections between columns. */
function SidebarPanel({ data, template }: SidebarPanelProps) {
	const updateResumeData = useUpdateResumeData();
	// The side the page shows now: the chosen one, else the template's own (mirrored on right-to-left pages).
	const ownSide = templateLayouts[template].sidebarSide ?? "left";
	const shownOwnSide = isRTL(data.metadata.page.locale) ? (ownSide === "left" ? "right" : "left") : ownSide;
	const side = data.metadata.layout.sidebarSide ?? shownOwnSide;
	const width = data.metadata.layout.sidebarWidth;
	const titleId = useId();
	const widthId = useId();

	return (
		<div className="grid gap-3 rounded-lg border border-line bg-bg p-3">
			<p id={titleId} className="text-sm font-medium">
				<Trans>Sidebar</Trans>
			</p>
			<SegmentedControl
				aria-label={t`Sidebar side`}
				value={side}
				onValueChange={(value) =>
					updateResumeData(
						(draft) => {
							draft.metadata.layout.sidebarSide = value === "right" ? "right" : "left";
						},
						{ newStep: true },
					)
				}
				className="w-full"
			>
				<SegmentedControlItem value="left">
					<Trans>Left</Trans>
				</SegmentedControlItem>
				<SegmentedControlItem value="right">
					<Trans>Right</Trans>
				</SegmentedControlItem>
			</SegmentedControl>
			<div className="grid gap-2">
				<div className="flex items-center justify-between text-[13px]">
					<span id={widthId}>
						<Trans>Width</Trans>
					</span>
					<span className="font-mono text-xs text-ink-2">{width}%</span>
				</div>
				<Slider
					aria-labelledby={`${titleId} ${widthId}`}
					min={10}
					max={50}
					step={1}
					value={[width]}
					onValueChange={(value) =>
						updateResumeData(
							(draft) => {
								draft.metadata.layout.sidebarWidth = Array.isArray(value) ? (value[0] ?? width) : value;
							},
							{ coalesceKey: "design.sidebarWidth" },
						)
					}
				/>
			</div>
		</div>
	);
}
