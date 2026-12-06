import type { LabSetting, RangeSetting, StylePreferences, StyleSetting } from "./choices";
import type { Selection } from "./selection";
import type { PreviewOption } from "./use-style-highlight";
import type { AssetControl, AssetLoading } from "./use-style-loading";
import type { IconName } from "@reactive-resume/ui/components/icon";
import type { ReactNode, RefObject } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { debounce } from "es-toolkit";
import { memo, useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@reactive-resume/ui/components/accordion";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogTitle,
} from "@reactive-resume/ui/components/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@reactive-resume/ui/components/dropdown-menu";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { Input } from "@reactive-resume/ui/components/input";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { Spinner } from "@reactive-resume/ui/components/spinner";
import { Tabs, TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { createTooltipHandle, Tooltip, TooltipContent } from "@reactive-resume/ui/components/tooltip";
import { setBreakpointPreview } from "@reactive-resume/ui/hooks/use-breakpoint";
import { accentPalette } from "./accent";
import {
	chooseReading,
	chooseRange,
	chooseStyle,
	chooseSurface,
	chooseTypeScale,
	typeScaleLabels,
	typeScales,
} from "./basic-look";
import {
	advancedGroups,
	basicSettings,
	choices,
	defaults,
	isRangeSetting,
	isRangeValue,
	isStyleChoice,
	presetDefault,
	presetDescriptions,
	ranges,
	settingLabels,
} from "./choices";
import { ColorControl, ReadabilityMeter, useReadability } from "./color-controls";
import { controlTargets } from "./control-targets";
import { fontPairs, headingWeights } from "./fonts";
import { ComponentGallery } from "./gallery";
import { createGalleryActions, GalleryAction, GalleryActionContext } from "./gallery-action";
import { bufferHistory } from "./history";
import { formatLookFragment, parseLookFragment } from "./look-link";
import { LooksPanel } from "./looks-panel";
import { usePageMotionSample } from "./motion-preview";
import { accentSwatches, palettes, secondaryColors } from "./palettes";
import { panelCopy } from "./panel-copy";
import {
	applyStylePreferences,
	commitStylePreview,
	parseStylePreferences,
	readStylePreferences,
	scheduleStyleScrub,
	storeStylePreferences,
} from "./preferences";
import { createSelection, useLook, useSelection } from "./selection";
import { formatStyleLook } from "./share-look";
import { PaletteSpecimen, StyleSpecimen, paletteReadability } from "./specimen";
import { stylePreviewEvent } from "./storage";
import { comparableSettingsCount, currentDifferences, resetSetting } from "./style-differences";
import { StyleValueSummary, rangeSummary } from "./style-summary";
import { useGallery } from "./use-gallery";
import { useStyleHighlight } from "./use-style-highlight";
import { useStyleLoading, useAssetLoading } from "./use-style-loading";
import { WhatChanged } from "./what-changed";
import { StyleWizard } from "./wizard-panel";
import { useUiLocale } from "@/features/locale/provider";
import { useTheme } from "@/features/theme/provider";

type PreviewChoice = (name: LabSetting, value?: string | number, surface?: boolean) => void;

const previewWidthIcons = {
	desktop: "monitor",
	tablet: "device-tablet",
	phone: "device-mobile",
} as const satisfies Record<string, IconName>;

const presetSettings = ["preset"] as const;
const paletteSettings = ["palette"] as const;
const fontSettings = ["preset", "font", "headingFont"] as const;
const readingSettings = ["baseSize", "textSize", "contrast", "motion"] as const;
const typeSettings = ["baseSize", "lineHeight", "titleScale", "arabicLeading", "textSize"] as const;
const colorSettings = ["palette", "accent", "secondaryAccent", "customAccent", "customSecondary"] as const;
const basicSummarySettings: readonly LabSetting[] = [...fontSettings, ...basicSettings];
const fontPairKey = (body: string, heading: string) => `${body}/${heading}`;

function LookLeaf({
	selection,
	names,
	children,
}: {
	selection: Selection;
	names?: readonly LabSetting[];
	children: (look: StylePreferences) => ReactNode;
}) {
	return children(useLook(selection, names));
}

function lookColor(look: StylePreferences, dark: boolean, secondary: boolean) {
	const palette = look.palette === "preset" ? undefined : palettes[look.palette];
	const mode = dark ? 1 : 0;
	if (!secondary)
		return look.accent === "preset"
			? (palette?.accent[mode] ?? accentSwatches.brand[mode])
			: accentSwatches[look.accent][mode];
	return look.secondaryAccent === "preset" || look.secondaryAccent === "none"
		? (palette?.secondary[mode] ?? secondaryColors.sand[mode])
		: secondaryColors[look.secondaryAccent][mode];
}

function PaletteRating({ palette, dark }: { palette: (typeof palettes)[keyof typeof palettes]; dark: boolean }) {
	return useReadability()[paletteReadability(palette, dark)];
}

type ChoiceProps = {
	name: StyleSetting;
	label: string;
	selection: Selection;
	describedBy: string;
	onChange: (name: StyleSetting, value: string, surface?: boolean) => void;
	onHover: PreviewChoice;
	loading: AssetLoading;
	font?: StylePreferences["font"];
	headingFont?: StylePreferences["headingFont"];
	preset?: StylePreferences["preset"];
	palette?: StylePreferences["palette"];
	dark: boolean;
	surface: boolean;
};

type OptionCardsProps = {
	name: string;
	label: string;
	describedBy: string;
	options: readonly { key: string; label: string; specimen: ReactNode }[];
	value: string;
	onChange: (value: string) => void;
	onHover: (value?: string) => void;
	loading?: AssetLoading;
};

const OptionCards = memo(function OptionCards({
	name,
	label,
	describedBy,
	options,
	value,
	onChange,
	onHover,
	loading,
}: OptionCardsProps) {
	const id = useId();
	return (
		<div data-style-lab-choice={name} role="radiogroup" aria-labelledby={id} aria-describedby={describedBy}>
			<div id={id} className="flex items-center gap-1.5 type-label font-semibold">
				{label}
				{loading && <AssetSpinner loading={loading} name={name} />}
			</div>
			<div data-style-lab-options>
				{options.map((option) => (
					<div
						key={option.key}
						data-style-lab-option-wrap
						onPointerEnter={(event) => {
							if (event.pointerType === "mouse" && event.buttons === 0) onHover(option.key);
						}}
						onPointerLeave={() => onHover()}
					>
						<label data-style-lab-option={option.key}>
							<input
								type="radio"
								name={`${id}-${name}`}
								value={option.key}
								checked={value === option.key}
								onChange={() => onChange(option.key)}
								onClick={() => {
									if (value === option.key) onChange(option.key);
								}}
							/>
							{option.specimen}
							<span data-style-lab-option-label>
								<span data-style-lab-option-mark aria-hidden="true" />
								<span>{option.label}</span>
							</span>
						</label>
						<GalleryAction group={name} value={option.key} />
					</div>
				))}
			</div>
		</div>
	);
});

function AssetSpinner({ loading, name }: { loading: AssetLoading; name: string }) {
	const { i18n } = useLingui();
	return useAssetLoading(loading, name) ? <Spinner data-lab-loading label={i18n._(panelCopy.loadingStyle)} /> : null;
}

const Choice = memo(function Choice({
	name,
	label,
	selection,
	describedBy,
	onChange,
	onHover,
	loading,
	font = "preset",
	headingFont = "preset",
	preset = "current",
	palette,
	dark,
	surface,
}: ChoiceProps) {
	const { i18n } = useLingui();
	const { value } = useSelection(selection, name);
	const available = name === "headingWeight" ? headingWeights({ ...defaults, preset, headingFont }) : undefined;
	return (
		<OptionCards
			name={name}
			label={label}
			describedBy={describedBy}
			value={value}
			loading={loading}
			onChange={(next) => onChange(name, next, surface)}
			onHover={(next) => onHover(name, next, surface)}
			options={Object.entries(choices[name])
				.filter(([key]) => !available || key === "preset" || available.some((weight) => weight === key))
				.map(([key, option]) => ({
					key,
					label: i18n._(name === "logoSize" && key === "preset" ? panelCopy.defaultLogoSize : option),
					specimen: (
						<StyleSpecimen
							name={name}
							value={key}
							dark={dark}
							font={name === "font" ? (key as StylePreferences["font"]) : font}
							headingFont={name === "headingFont" ? (key as StylePreferences["headingFont"]) : headingFont}
							preset={preset}
							palette={palette}
						/>
					),
				}))}
		/>
	);
});

type SectionHeaderProps = {
	icon: IconName;
	title: string;
	summary: ReactNode;
	count: number;
	countLabel: string;
};

function SectionHeader({ icon, title, summary, count, countLabel }: SectionHeaderProps) {
	return (
		<AccordionTrigger
			icon={icon}
			trailing={
				<Badge data-style-lab-section-count aria-label={`${count} ${countLabel}`}>
					{count}
				</Badge>
			}
		>
			<span className="block font-semibold">{title}</span>
			<span className="flex flex-wrap items-center gap-x-2 type-metadata text-ink-2">{summary}</span>
		</AccordionTrigger>
	);
}

type FineControlProps = {
	name: RangeSetting;
	label: string;
	selection: Selection;
	describedBy: string;
	onChange: (name: RangeSetting, value: number | undefined) => void;
	onPreview: (name: RangeSetting, value: number, dragging: boolean, updateReadout: () => void) => void;
	onCommit: () => void;
	onHover: PreviewChoice;
};

const FineControl = memo(function FineControl({
	name,
	label,
	selection,
	describedBy,
	onChange,
	onPreview,
	onCommit,
	onHover,
}: FineControlProps) {
	const id = useId();
	const { i18n } = useLingui();
	const { min, max, step, initial, unit } = ranges[name];
	const selected = useSelection(selection, name);
	const { value } = selected;
	const input = useRef<HTMLInputElement>(null);
	const output = useRef<HTMLOutputElement>(null);
	const reset = useRef<HTMLButtonElement>(null);
	const dragging = useRef(false);
	const display = useCallback(
		(amount: number | undefined) => (amount === undefined ? i18n._(presetDefault) : i18n._(rangeSummary(name, amount))),
		[i18n, name],
	);
	const updateReadout = useCallback(
		(amount: number | undefined) => {
			const text = display(amount);
			const readout = output.current;
			const empty = amount === undefined;
			if (readout) {
				readout.title = empty ? "" : amount + unit;
				if (readout.hidden !== empty) readout.hidden = empty;
				const content = empty ? "" : text;
				if (readout.firstChild instanceof Text) readout.firstChild.data = content;
				else readout.textContent = content;
			}
			if (reset.current && reset.current.disabled !== empty) reset.current.disabled = empty;
		},
		[display, unit],
	);
	useEffect(() => {
		if (input.current) {
			input.current.valueAsNumber = selected.value ?? initial;
			input.current.setAttribute("aria-valuetext", display(selected.value));
		}
		updateReadout(selected.value);
	}, [display, initial, selected, updateReadout]);
	useEffect(
		() => () => {
			if (dragging.current) onCommit();
		},
		[onCommit],
	);
	const release = () => {
		dragging.current = false;
		onCommit();
	};
	return (
		<div className="grid gap-1">
			<label htmlFor={id} className="type-label font-semibold">
				{label}
			</label>
			<div data-style-lab-options data-style-lab-range-options>
				{[min, initial === min ? max : initial, max]
					.filter((amount, index, values) => values.indexOf(amount) === index)
					.map((amount) => (
						<div
							key={amount}
							data-style-lab-option-wrap
							onPointerEnter={(event) => {
								if (event.pointerType === "mouse" && event.buttons === 0) onHover(name, amount);
							}}
							onPointerLeave={() => onHover(name)}
						>
							<button
								type="button"
								data-style-lab-option={amount}
								aria-pressed={value === amount}
								title={amount + unit}
								onClick={() => onChange(name, amount)}
							>
								<StyleSpecimen name={name} value={amount} />
								<span data-style-lab-option-label>
									<span data-style-lab-option-mark aria-hidden="true" />
									{i18n._(rangeSummary(name, amount))}
								</span>
							</button>
							<GalleryAction group={name} value={amount} />
						</div>
					))}
			</div>
			<input
				ref={input}
				id={id}
				name={name}
				type="range"
				dir="ltr"
				className="w-full accent-accent"
				min={min}
				max={max}
				step={step}
				defaultValue={value ?? initial}
				aria-describedby={describedBy}
				aria-valuetext={display(value)}
				onInput={(event) => {
					const next = event.currentTarget.valueAsNumber;
					if (!isRangeValue(name, next)) return;
					event.currentTarget.setAttribute("aria-valuetext", display(next));
					onPreview(name, next, dragging.current, () => updateReadout(next));
				}}
				onPointerDown={(event) => {
					if (event.button !== 0 || !event.isPrimary) return;
					dragging.current = true;
					event.currentTarget.setPointerCapture(event.pointerId);
				}}
				onLostPointerCapture={release}
				onBlur={release}
			/>
			<div className="flex flex-wrap items-center justify-between gap-1">
				<output ref={output} className="type-metadata" hidden={value === undefined}>
					{value === undefined ? "" : display(value)}
				</output>
				<Button
					ref={reset}
					size="sm"
					variant="quiet"
					disabled={value === undefined}
					onClick={() => onChange(name, undefined)}
				>
					{i18n._(presetDefault)}
				</Button>
			</div>
		</div>
	);
});

const copy = {
	reading: msg({ message: "Reading presets", context: "styleLab.audit" }),
	easierReading: msg({ message: "Easier to read", context: "styleLab.audit" }),
	standardReading: msg({ message: "Standard", context: "styleLab.auditOption" }),
	readingHint: msg({
		message:
			"Easier to read makes text larger, increases contrast, and reduces motion. Standard restores these three settings.",
		context: "styleLab.auditHint",
	}),
	preview: msg({ message: "Preview", context: "styleLab" }),
	search: msg({ message: "Search controls", context: "styleLab" }),
	noMatch: msg({ message: "No controls match your search.", context: "styleLab" }),
	preset: msg({ message: "Preset", context: "styleLab" }),
	shape: msg({ message: "Shape", context: "styleLab" }),
	surface: msg({ message: "Surface", context: "styleLab" }),
	typeScale: msg({ message: "Type scale", context: "styleLab" }),
	shapeHint: msg({ message: "Changes the corners of cards, buttons, fields, and checkboxes.", context: "styleLab" }),
	densityHint: msg({
		message: "Changes spacing in cards, rows, popups, menus, loading placeholders, and mobile tabs.",
		context: "styleLab",
	}),
	surfaceHint: msg({ message: "Changes card borders and shadows together.", context: "styleLab" }),
	typeHint: msg({ message: "Changes text size, line spacing and title size together.", context: "styleLab" }),
	custom: msg({ message: "Custom", context: "styleLab" }),
	copy: msg({ message: "Copy my look", context: "styleLab" }),
	reset: msg({ message: "Reset all", context: "styleLab" }),
	input: msg({ message: "Shared look or settings code", context: "styleLab" }),
	apply: msg({ message: "Apply", context: "styleLab" }),
	cancel: msg({ message: "Cancel", context: "styleLab" }),
	copied: msg({ message: "Copied", context: "styleLab" }),
	copyFailed: msg({ message: "Copy the selected text to share this look.", context: "styleLab" }),
	invalid: msg({ message: "Paste valid Style lab settings.", context: "styleLab" }),
	applied: msg({ message: "Settings applied.", context: "styleLab" }),
	resetDone: msg({ message: "All settings reset.", context: "styleLab" }),
} as const;

type ExactColor = "customAccent" | "customSecondary";
type Tab = "basic" | "advanced";
type DialogType = "paste" | "saved" | "changed" | "clipboard";

export default function StyleLab({
	compareSlot,
	minimizeButton,
}: {
	compareSlot: HTMLSpanElement | null;
	minimizeButton: RefObject<HTMLButtonElement | null>;
}) {
	const { i18n } = useLingui();
	const label = (key: keyof typeof copy) => i18n._(copy[key]);
	const text = (key: keyof typeof panelCopy) => i18n._(panelCopy[key]);

	const { resolvedTheme } = useTheme();
	const { locale, pending, previewLocale } = useUiLocale();
	const [initial] = useState(() => readStylePreferences() ?? defaults);
	const [history] = useState(() => bufferHistory(initial));
	const [selection] = useState(() => createSelection(initial));

	const [historyButtons, setHistoryButtons] = useState({ undo: false, redo: false });
	const [swatchTooltip] = useState(() => createTooltipHandle<string>());
	const persist = useMemo(
		() =>
			debounce(() => {
				history.flush();
				storeStylePreferences(history.present());
			}, 250),
		[history],
	);
	const [tab, setTab] = useState<Tab>("basic");
	const [search, setSearch] = useState("");
	const deferredSearch = useDeferredValue(search);
	const [expanded, setExpanded] = useState(["color"]);
	const [dialog, setDialog] = useState<DialogType | null>(null);
	const [pasted, setPasted] = useState("");
	const [status, setStatus] = useState<keyof typeof copy | "languageFailed" | null>(null);
	const [fallback, setFallback] = useState("");
	const clipboardText = useRef<HTMLTextAreaElement>(null);
	const [exact, setExact] = useState<ExactColor>();
	const [before, setBefore] = useState(false);
	const held = useRef(false);
	const compareButton = useRef<HTMLButtonElement>(null);
	const hovered = useRef<StylePreferences>(null);

	const hoverTimer = useRef(0);
	const revertTimer = useRef(0);
	const hoverDwell = useRef(0);
	const cancelHover = useCallback(() => {
		window.clearTimeout(hoverTimer.current);
		window.clearTimeout(revertTimer.current);
		window.clearTimeout(hoverDwell.current);
	}, []);
	const exactRef = useRef<ExactColor>(undefined);
	const [width, setWidth] = useState<keyof typeof previewWidthIcons>("desktop");
	const [wizard, setWizard] = useState(false);
	const wizardPreview = useRef<StylePreferences>(null);
	const setWizardPreview = useCallback((look: StylePreferences | null) => {
		wizardPreview.current = look;
	}, []);
	const [workspace] = useState(() => document.querySelector("[data-style-lab-workspace]"));
	const playMotionSample = usePageMotionSample(workspace);
	const panelBody = useRef<HTMLDivElement>(null);
	const hintId = useId();
	const [galleryActions] = useState(createGalleryActions);
	const { gallery, show, back, pageName } = useGallery(workspace, minimizeButton);
	const { highlight: markTargets, clearHighlight } = useStyleHighlight(workspace, galleryActions.set);
	const lastChoice = useRef<PreviewOption>(null);
	const clearPreview = useCallback(() => {
		lastChoice.current = null;
		galleryActions.set(undefined);
		clearHighlight();
	}, [clearHighlight, galleryActions]);
	const highlight = useCallback(
		(option: PreviewOption) => {
			window.clearTimeout(hoverDwell.current);
			lastChoice.current = option;
			markTargets(option, true);
		},
		[markTargets],
	);
	const openGallery = useCallback(
		(option?: PreviewOption) => {
			cancelHover();
			show();
			galleryActions.set(undefined);
			if (option) markTargets(option, true);
		},
		[cancelHover, galleryActions, markTargets, show],
	);
	const galleryContext = useMemo(() => ({ actions: galleryActions, open: openGallery }), [galleryActions, openGallery]);
	const closeGallery = useCallback(() => {
		cancelHover();
		hovered.current = null;
		applyStylePreferences(history.present(), exactRef.current);
		clearPreview();
		back();
	}, [back, cancelHover, clearPreview, history]);

	const { loading, select: selectLoading, afterPreview } = useStyleLoading();
	const dark = resolvedTheme === "dark";
	const syncHistory = useCallback(() => {
		const next = history.present();
		exactRef.current = undefined;
		const undo = history.canUndo();
		const redo = history.canRedo();
		selection.publish(next);
		setHistoryButtons((previous) => (previous.undo === undo && previous.redo === redo ? previous : { undo, redo }));
		setExact(undefined);
		setBefore(false);
		setStatus(null);
	}, [history, selection]);

	const scrubbing = useRef<RangeSetting | ExactColor>(null);
	const scrubTimer = useRef(0);
	const commitScrub = useCallback(() => {
		window.clearTimeout(scrubTimer.current);
		if (scrubbing.current === null) return;
		scrubbing.current = null;
		history.endScrub();
		persist();
		syncHistory();
	}, [history, persist, syncHistory]);
	const previewScrub = useCallback(
		(name: RangeSetting | ExactColor, value: number | string, dragging = false, updateReadout?: () => void) => {
			if (scrubbing.current !== name) {
				commitScrub();
				scrubbing.current = name;
				highlight({ name, group: `${name}-input` });
			}
			persist.cancel();
			cancelHover();
			hovered.current = null;
			const look = isRangeSetting(name)
				? chooseRange(history.present(), name, Number(value))
				: { ...history.present(), [name]: String(value) };
			history.change(look, name);
			scheduleStyleScrub(look, name, afterPreview, updateReadout);
			window.clearTimeout(scrubTimer.current);
			if (!dragging) scrubTimer.current = window.setTimeout(commitScrub, 250);
		},
		[afterPreview, cancelHover, commitScrub, highlight, history, persist],
	);

	const navigateHistory = (
		action: StylePreferences | "undo" | "redo",
		changed?: LabSetting,
		asset?: AssetControl,
		value?: string | number,
		group?: string,
	) => {
		commitScrub();
		cancelHover();
		hovered.current = null;
		held.current = false;
		const current = history.present();
		const updated = typeof action === "string" ? history.navigate(action) : history.change(action);
		if (changed)
			highlight({ name: changed, value, group: group ?? (value === undefined ? `${changed}-input` : undefined) });
		if (!updated && typeof action === "string") return;
		const next = history.present();
		if (
			asset ||
			next.font !== current.font ||
			next.headingFont !== current.headingFont ||
			next.preset !== current.preset ||
			next.headingWeight !== current.headingWeight ||
			next.iconSet !== current.iconSet
		)
			selectLoading(asset, next);
		commitStylePreview(next, afterPreview);
		if (updated) persist();
		syncHistory();
	};
	const navigateRef = useRef(navigateHistory);
	useEffect(() => {
		navigateRef.current = navigateHistory;
	});
	const changeRange = useCallback(
		(name: RangeSetting, value: number | undefined) => {
			navigateRef.current(chooseRange(history.present(), name, value), name, undefined, value);
		},
		[history],
	);
	const changeAccent = useCallback(
		(value: string | undefined, swatch?: boolean) => {
			navigateRef.current(
				{ ...history.present(), customAccent: value },
				"customAccent",
				undefined,
				value,
				swatch ? undefined : "customAccent-input",
			);
		},
		[history],
	);
	const changeSecondary = useCallback(
		(value: string | undefined, swatch?: boolean) => {
			navigateRef.current(
				{ ...history.present(), customSecondary: value },
				"customSecondary",
				undefined,
				value,
				swatch ? undefined : "customSecondary-input",
			);
		},
		[history],
	);
	const previewExact = useCallback(
		(name: ExactColor, value: boolean) => {
			commitScrub();
			const next = value ? name : undefined;
			cancelHover();
			hovered.current = null;
			exactRef.current = next;
			setExact(next);
			applyStylePreferences(history.present(), next, afterPreview);
		},
		[afterPreview, cancelHover, commitScrub, history],
	);
	useEffect(() => {
		const panel = panelBody.current?.closest("[data-style-lab-panel]");
		const root = document.documentElement;
		root.setAttribute("data-style-lab-active", "");
		window.dispatchEvent(new Event(stylePreviewEvent));
		function shortcut(event: Event) {
			if (!(event instanceof KeyboardEvent) || !event.ctrlKey || event.altKey || event.key.toLowerCase() !== "z")
				return;
			if (
				event.target instanceof HTMLElement &&
				event.target.closest("textarea, input:not([type=range], [type=color]), [contenteditable]")
			)
				return;
			event.preventDefault();
			event.stopPropagation();
			navigateRef.current(event.shiftKey ? "redo" : "undo");
		}
		panel?.addEventListener("keydown", shortcut);
		const flush = () => {
			commitScrub();
			persist.flush();
		};
		window.addEventListener("pagehide", flush);
		return () => {
			panel?.removeEventListener("keydown", shortcut);
			window.removeEventListener("pagehide", flush);
			cancelHover();
			flush();
			applyStylePreferences(history.present());
			root.removeAttribute("data-style-lab-active");
			window.dispatchEvent(new Event(stylePreviewEvent));
		};
	}, [cancelHover, commitScrub, history, persist]);

	useEffect(() => {
		if (width === "desktop") return;
		workspace?.setAttribute("data-style-lab-width", width);
		setBreakpointPreview(width === "phone" ? "mobile" : "tablet");
		return () => {
			workspace?.removeAttribute("data-style-lab-width");
			setBreakpointPreview(undefined);
		};
	}, [workspace, width]);

	useEffect(() => {
		if (dialog === "clipboard") {
			clipboardText.current?.focus();
			clipboardText.current?.select();
		}
	}, [dialog, fallback]);

	const optionLook = useCallback(
		(name: LabSetting, value: string | number, surface = false) => {
			const current = history.present();
			if (isRangeSetting(name)) return typeof value === "number" ? chooseRange(current, name, value) : current;
			if (name === "customAccent" || name === "customSecondary") return { ...current, [name]: String(value) };
			if (!isStyleChoice(name, value)) return current;
			return name === "surfaces" && surface && isStyleChoice("surfaces", value)
				? chooseSurface(current, value)
				: chooseStyle(current, name, value);
		},
		[history],
	);

	const preview = useCallback(
		(look: StylePreferences | null, option?: PreviewOption) => {
			cancelHover();
			if (look && option) {
				if (look.iconSet === history.present().iconSet) {
					hoverTimer.current = window.setTimeout(() => {
						hovered.current = look;
						if (!held.current) {
							applyStylePreferences(look, undefined, afterPreview);
							if (option.name === "motion") playMotionSample(look.motion);
						}
					}, 120);
				}
				hoverDwell.current = window.setTimeout(() => markTargets(option), 275);
				return;
			}
			revertTimer.current = window.setTimeout(() => {
				if (lastChoice.current) markTargets(lastChoice.current);
				else {
					galleryActions.set(undefined);
					clearHighlight();
				}
				if (!hovered.current) return;
				hovered.current = null;
				if (!held.current) applyStylePreferences(history.present(), exactRef.current, afterPreview);
			}, 80);
		},
		[history, afterPreview, cancelHover, markTargets, clearHighlight, galleryActions, playMotionSample],
	);

	const hover: PreviewChoice = useCallback(
		(name, value, surface) => {
			if (scrubbing.current !== null) return;
			preview(value === undefined ? null : optionLook(name, value, surface), { name, value });
		},
		[optionLook, preview],
	);

	const choose = useCallback(
		(name: StyleSetting, value: string, surface?: boolean) => {
			if (!isStyleChoice(name, value)) return;
			const look = optionLook(name, value, surface);
			navigateRef.current(
				look,
				name,
				name === "font" || name === "headingFont" || name === "preset" || name === "headingWeight" || name === "iconSet"
					? name
					: undefined,
				value,
			);
			if (name === "motion") playMotionSample(look.motion);
		},
		[optionLook, playMotionSample],
	);

	const peek = useCallback(
		(press: boolean) => {
			if (held.current === press) return;
			commitScrub();
			held.current = press;
			setBefore(press);
			applyStylePreferences(
				press ? initial : (hovered.current ?? wizardPreview.current ?? history.present()),
				press ? undefined : exactRef.current,
				afterPreview,
			);
		},
		[commitScrub, history, initial, afterPreview],
	);
	const toggleWizard = (open: boolean) => {
		setWizard(open);
		if (!open) applyStylePreferences(history.present(), exact, afterPreview);
	};

	async function copyToClipboard(value: string) {
		setStatus(null);
		try {
			await navigator.clipboard.writeText(value);
			setStatus("copied");
		} catch {
			setFallback(value);
			setDialog("clipboard");
		}
	}

	const copyLook = (look: StylePreferences) =>
		copyToClipboard(formatStyleLook(look, (message) => i18n._(message), dark));
	const copyLink = () => {
		const url = new URL("/", window.location.origin);
		url.hash = formatLookFragment(history.present());
		return copyToClipboard(url.href);
	};
	const setPanelDialog = (next: DialogType | null) => {
		setPasted("");
		setStatus(null);
		setDialog(next);
	};
	const applyPasted = () => {
		let next = parseStylePreferences(pasted);
		if (!next) {
			try {
				next = parseLookFragment(new URL(pasted.trim(), window.location.href).hash);
			} catch {
				/* invalid link */
			}
		}
		if (!next) {
			setStatus("invalid");
			return;
		}
		navigateHistory(next);
		setPanelDialog(null);
		setStatus("applied");
	};

	const normalized = (input: string) => input.trim().normalize("NFKC").toLocaleLowerCase(i18n.locale);
	const query = normalized(deferredSearch);
	const matches = (input: string) => normalized(input).includes(query);
	const isColorControl = (name: LabSetting): name is ExactColor =>
		name === "customAccent" || name === "customSecondary";
	const matchesControl = (name: LabSetting | "reading", title: string) =>
		!query ||
		matches(title) ||
		(name === "reading"
			? matches(label("readingHint"))
			: matches(i18n._(controlTargets[name].hint)) ||
				(!isRangeSetting(name) &&
					!isColorControl(name) &&
					Object.entries(choices[name]).some(([key, option]) => key !== "preset" && matches(i18n._(option)))));

	const renderControl = (name: LabSetting, title: string, describedBy: string, surface: boolean) => {
		if (isRangeSetting(name))
			return (
				<FineControl
					name={name}
					label={title}
					selection={selection}
					describedBy={describedBy}
					onChange={changeRange}
					onPreview={previewScrub}
					onCommit={commitScrub}
					onHover={hover}
				/>
			);
		if (isColorControl(name))
			return (
				<LookLeaf selection={selection} names={colorSettings}>
					{(look) => (
						<ColorControl
							name={name}
							label={title}
							selection={selection}
							value={look[name]}
							fallback={lookColor(look, dark, name === "customSecondary")}
							dark={dark}
							exact={exact === name}
							describedBy={describedBy}
							onChange={name === "customAccent" ? changeAccent : changeSecondary}
							onExact={previewExact}
							onHover={hover}
							onPreview={previewScrub}
							onCommit={commitScrub}
							tooltip={swatchTooltip}
						/>
					)}
				</LookLeaf>
			);
		const choice = (
			<Choice
				name={name}
				label={title}
				selection={selection}
				dark={dark}
				surface={surface}
				onHover={hover}
				describedBy={describedBy}
				onChange={choose}
				loading={loading}
			/>
		);
		if (name === "font" || name === "headingFont" || name === "headingWeight" || name === "neutralTone")
			return (
				<LookLeaf selection={selection} names={name === "neutralTone" ? paletteSettings : fontSettings}>
					{({ font, headingFont, preset, palette }) => (
						<Choice
							name={name}
							label={title}
							selection={selection}
							dark={dark}
							surface={surface}
							onHover={hover}
							describedBy={describedBy}
							onChange={choose}
							loading={loading}
							font={font}
							headingFont={headingFont}
							preset={preset}
							palette={palette}
						/>
					)}
				</LookLeaf>
			);
		if (name !== "accent" && name !== "secondaryAccent") return choice;
		return (
			<>
				{choice}
				<LookLeaf selection={selection} names={colorSettings}>
					{(look) =>
						name === "secondaryAccent" && look.secondaryAccent === "none" ? null : (
							<ReadabilityMeter
								color={
									accentPalette(
										(name === "accent" ? look.customAccent : look.customSecondary) ??
											lookColor(look, dark, name === "secondaryAccent"),
										dark,
									).accent
								}
								dark={dark}
							/>
						)
					}
				</LookLeaf>
			</>
		);
	};

	const withHint = (name: LabSetting, title: string, hint?: string, surface = false) => {
		const id = `${hintId}-${name}`;
		return (
			<div key={name} data-style-lab-control={name}>
				{renderControl(name, title, id, surface)}
				{(isRangeSetting(name) || isColorControl(name)) && <GalleryAction group={`${name}-input`} />}
				<p id={id} className="type-metadata text-ink-2">
					{name === "preset" ? (
						<LookLeaf selection={selection} names={presetSettings}>
							{(look) => i18n._(presetDescriptions[look.preset])}
						</LookLeaf>
					) : (
						(hint ?? i18n._(controlTargets[name].hint))
					)}
				</p>
			</div>
		);
	};

	const changeTab = (next: Tab) => {
		preview(null);
		clearPreview();
		setSearch("");
		setTab(next);
	};
	const basicControls =
		tab === "basic" || query
			? ([
					{
						name: "reading",
						title: label("reading"),
						content: (
							<LookLeaf selection={selection} names={readingSettings}>
								{(preferences) => {
									const reading = (["standard", "easier"] as const).find((value) => {
										const look = chooseReading(preferences, value === "easier");
										return (
											look.baseSize === preferences.baseSize &&
											look.textSize === preferences.textSize &&
											look.contrast === preferences.contrast &&
											look.motion === preferences.motion
										);
									});
									return (
										<div data-style-lab-control>
											<OptionCards
												name="reading"
												label={label("reading")}
												describedBy={`${hintId}-reading`}
												value={reading ?? ""}
												options={(["standard", "easier"] as const).map((key) => ({
													key,
													label: label(key === "easier" ? "easierReading" : "standardReading"),
													specimen: <StyleSpecimen name="reading" value={key} />,
												}))}
												onChange={(key) =>
													navigateHistory(
														chooseReading(history.present(), key === "easier"),
														"textSize",
														undefined,
														key,
														"reading",
													)
												}
												onHover={(key) =>
													preview(key ? chooseReading(history.present(), key === "easier") : null, {
														name: "textSize",
														value: key,
														group: "reading",
													})
												}
											/>
											<p id={`${hintId}-reading`} className="type-metadata text-ink-2">
												{label("readingHint")}
											</p>
										</div>
									);
								}}
							</LookLeaf>
						),
					},
					{
						name: "preset",
						title: label("preset"),
						content: withHint("preset", label("preset")),
					},
					{
						name: "palette",
						title: i18n._(settingLabels.palette),
						content: (
							<LookLeaf selection={selection} names={paletteSettings}>
								{(preferences) => (
									<div data-style-lab-control>
										<div className="flex flex-wrap items-center justify-between gap-1">
											<span id={`${hintId}-palettes`} className="type-label font-semibold">
												{i18n._(settingLabels.palette)}
											</span>
											<Button
												size="sm"
												variant="quiet"
												data-style-lab-palette-default
												disabled={preferences.palette === "preset"}
												onClick={() => choose("palette", "preset")}
											>
												{i18n._(presetDefault)}
											</Button>
										</div>
										<p className="type-metadata text-ink-2">{text("fixedPalette")}</p>
										<div data-style-lab-palette-grid role="group" aria-labelledby={`${hintId}-palettes`}>
											{Object.entries(palettes).map(([key, palette]) => (
												<button
													key={key}
													type="button"
													data-style-lab-palette={key}
													aria-pressed={preferences.palette === key}
													onPointerEnter={(event) => {
														if (event.pointerType === "mouse" && event.buttons === 0) hover("palette", key);
													}}
													onPointerLeave={() => hover("palette")}
													onClick={() => choose("palette", key)}
												>
													<PaletteSpecimen palette={palette} dark={dark} />
													<span data-style-lab-option-label className="type-label font-semibold">
														<span data-style-lab-option-mark aria-hidden="true" />
														{i18n._(choices.palette[key as keyof typeof palettes])}
													</span>
													<span className="type-metadata text-ink-2">
														<PaletteRating palette={palette} dark={dark} />
													</span>
												</button>
											))}
										</div>
									</div>
								)}
							</LookLeaf>
						),
					},
					{
						name: "font",
						title: text("fontPair"),
						content: (
							<LookLeaf selection={selection} names={fontSettings}>
								{(preferences) => {
									const pair = fontPairKey(preferences.font, preferences.headingFont);
									const matchedPair = fontPairs.some(([body, heading]) => fontPairKey(body, heading) === pair);
									return (
										<div data-style-lab-control>
											<OptionCards
												name="fontPair"
												label={text("fontPair")}
												describedBy={`${hintId}-pair`}
												value={matchedPair ? pair : ""}
												loading={loading}
												options={fontPairs.map(([font, headingFont]) => ({
													key: fontPairKey(font, headingFont),
													label:
														i18n._(choices.font[font]) +
														(font === headingFont ? "" : ` + ${i18n._(choices.headingFont[headingFont])}`),
													specimen: (
														<StyleSpecimen
															name="fontPair"
															value={fontPairKey(font, headingFont)}
															font={font}
															headingFont={headingFont}
															preset={preferences.preset}
														/>
													),
												}))}
												onChange={(value) => {
													const pair = fontPairs.find(([font, heading]) => fontPairKey(font, heading) === value);
													if (pair)
														navigateHistory(
															{ ...history.present(), font: pair[0], headingFont: pair[1] },
															"font",
															"fontPair",
															value,
															"fontPair",
														);
												}}
												onHover={(value) => {
													const pair = fontPairs.find(([font, heading]) => fontPairKey(font, heading) === value);
													preview(pair ? { ...history.present(), font: pair[0], headingFont: pair[1] } : null, {
														name: "font",
														value,
														group: "fontPair",
													});
												}}
											/>
											<p id={`${hintId}-pair`} className="type-metadata text-ink-2">
												{!matchedPair && `${text("differentFonts")}. `}
												{text("fontPairHint")}
											</p>
										</div>
									);
								}}
							</LookLeaf>
						),
					},
					{
						name: "accent",
						title: i18n._(settingLabels.accent),
						content: withHint("accent", i18n._(settingLabels.accent)),
					},
					{ name: "corners", title: label("shape"), content: withHint("corners", label("shape"), label("shapeHint")) },
					{
						name: "density",
						title: i18n._(settingLabels.density),
						content: withHint("density", i18n._(settingLabels.density), label("densityHint")),
					},
					{
						name: "surfaces",
						title: label("surface"),
						content: withHint("surfaces", label("surface"), label("surfaceHint"), true),
					},
					{
						name: "baseSize",
						title: label("typeScale"),
						content: (
							<LookLeaf selection={selection} names={typeSettings}>
								{(preferences) => {
									const basicTypeScale =
										Object.entries(typeScales).find(
											([, scale]) =>
												Object.entries(scale).every(
													([name, value]) => preferences[name as keyof typeof scale] === value,
												) && preferences.textSize === "preset",
										)?.[0] ??
										(preferences.baseSize === undefined &&
										preferences.lineHeight === undefined &&
										preferences.titleScale === "preset" &&
										preferences.arabicLeading === "preset" &&
										preferences.textSize === "preset"
											? "preset"
											: "");
									return (
										<div data-style-lab-control>
											<OptionCards
												name="typeScale"
												label={label("typeScale")}
												describedBy={`${hintId}-scale`}
												value={basicTypeScale}
												options={(["preset", "compact", "standard", "large"] as const).map((key) => ({
													key,
													label: i18n._(key === "preset" ? presetDefault : typeScaleLabels[key]),
													specimen: (
														<StyleSpecimen name="typeScale" value={key} look={chooseTypeScale(defaults, key)} />
													),
												}))}
												onChange={(next) =>
													navigateHistory(
														chooseTypeScale(history.present(), next as keyof typeof typeScales | "preset"),
														"baseSize",
														undefined,
														next,
														"typeScale",
													)
												}
												onHover={(next) =>
													preview(
														next
															? chooseTypeScale(history.present(), next as keyof typeof typeScales | "preset")
															: null,
														{ name: "baseSize", value: next, group: "typeScale" },
													)
												}
											/>
											<p id={`${hintId}-scale`} className="type-metadata text-ink-2">
												{!basicTypeScale && `${label("custom")}. `}
												{label("typeHint")}
											</p>
										</div>
									);
								}}
							</LookLeaf>
						),
					},
				] as const)
			: [];
	const visibleBasic = !query ? basicControls : basicControls.filter(({ name, title }) => matchesControl(name, title));

	const visibleAdvanced = !query
		? advancedGroups
		: advancedGroups
				.map((group) => ({
					...group,
					settings: group.settings.filter(
						([name, title]) =>
							(!query ||
								tab === "advanced" ||
								!visibleBasic.some((basic) => basic.name === name && name !== "baseSize")) &&
							(matches(i18n._(group.label)) || matchesControl(name, i18n._(title))),
					),
				}))
				.filter((group) => group.settings.length);

	return (
		<GalleryActionContext value={galleryContext}>
			<Tabs
				value={tab}
				onValueChange={(value) => {
					if (value === "basic" || value === "advanced") changeTab(value);
				}}
				data-style-lab-content
			>
				<Tooltip handle={swatchTooltip}>
					{({ payload }) => <TooltipContent data-style-lab-tooltip>{payload}</TooltipContent>}
				</Tooltip>
				{compareSlot &&
					createPortal(
						<IconButton
							ref={compareButton}
							icon="eye"
							label={i18n._(msg({ message: "Hold to compare with before", context: "styleLab" }))}
							variant="quiet"
							size="icon-sm"
							aria-pressed={before}
							data-style-lab-compare
							onPointerDown={(event) => {
								if (event.button !== 0 || !event.isPrimary) return;
								event.currentTarget.setPointerCapture(event.pointerId);
								peek(true);
							}}
							onLostPointerCapture={() => peek(false)}
							onPointerUp={() => peek(false)}
							onBlur={() => peek(false)}
							onKeyDown={(event) => {
								if (event.key !== " " && event.key !== "Enter") return;
								event.preventDefault();
								if (!event.repeat) peek(true);
							}}
							onKeyUp={(event) => {
								if (event.key === " " || event.key === "Enter") peek(false);
							}}
						/>,
						compareSlot,
					)}
				{gallery &&
					workspace &&
					createPortal(<ComponentGallery pageName={pageName} onBack={closeGallery} />, workspace)}
				<div data-style-lab-settings>
					<div ref={panelBody} data-style-lab-scroll>
						<div data-style-lab-toolbar>
							<div data-style-lab-main-actions>
								<Button size="toolbar" onClick={() => void copyLook(history.present())}>
									<Icon name="copy" />
									{label("copy")}
								</Button>
								<DropdownMenu>
									<DropdownMenuTrigger render={<Button size="toolbar" variant="secondary" />}>
										{text("share")}
										<Icon name="caret-down" />
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end">
										<DropdownMenuItem onClick={() => void copyLink()}>
											<Icon name="link" />
											{text("copyLink")}
										</DropdownMenuItem>
										<DropdownMenuItem onClick={() => setPanelDialog("paste")}>
											<Icon name="clipboard-text" />
											{text("pasteLook")}
										</DropdownMenuItem>
									</DropdownMenuContent>
								</DropdownMenu>
							</div>
							<div data-style-lab-utilities>
								<Button size="toolbar" variant="quiet" aria-pressed={wizard} onClick={() => toggleWizard(!wizard)}>
									<Icon name="arrows-left-right" />
									{text("help")}
								</Button>
								<div className="flex items-center">
									<IconButton
										size="toolbar-icon"
										variant="quiet"
										icon="bookmark-simple"
										label={i18n._(savedTitle)}
										onClick={() => setPanelDialog("saved")}
									/>
									<IconButton
										size="toolbar-icon"
										variant="quiet"
										icon="arrow-u-up-left"
										label={text("undo")}
										shortcut="Ctrl+Z"
										aria-disabled={!historyButtons.undo}
										className="aria-disabled:opacity-50"
										onClick={() => navigateHistory("undo")}
									/>
									<IconButton
										size="toolbar-icon"
										variant="quiet"
										icon="arrow-u-up-right"
										label={text("redo")}
										shortcut="Ctrl+Shift+Z"
										aria-disabled={!historyButtons.redo}
										className="aria-disabled:opacity-50"
										onClick={() => navigateHistory("redo")}
									/>
								</div>
							</div>
							<div data-style-lab-context>
								<SegmentedControl
									size="toolbar"
									aria-label={text("language")}
									disabled={pending}
									aria-busy={pending || undefined}
									value={locale}
									onValueChange={(next) => {
										if (next !== "ar-SA" && next !== "en-US") return;
										setStatus((current) => (current === "languageFailed" ? null : current));
										void previewLocale(next).catch(() => setStatus("languageFailed"));
									}}
								>
									<SegmentedControlItem value="ar-SA">
										<span lang="ar" dir="rtl">
											العربية
										</span>
									</SegmentedControlItem>
									<SegmentedControlItem value="en-US">
										<span lang="en" dir="ltr">
											English
										</span>
									</SegmentedControlItem>
								</SegmentedControl>
								<SegmentedControl
									size="toolbar"
									aria-label={text("previewWidth")}
									value={width}
									onValueChange={(next) => {
										if (next === "desktop" || next === "tablet" || next === "phone") setWidth(next);
									}}
								>
									{(["desktop", "tablet", "phone"] as const).map((size) => (
										<SegmentedControlItem key={size} value={size} aria-label={text(size)}>
											<Icon name={previewWidthIcons[size]} />
										</SegmentedControlItem>
									))}
								</SegmentedControl>
							</div>
							<SegmentedControl
								size="toolbar"
								aria-label={text("previewTarget")}
								value={gallery ? "gallery" : "page"}
								onValueChange={(value) => {
									if (value === "gallery") openGallery();
									else if (value === "page") closeGallery();
								}}
							>
								<SegmentedControlItem value="page">{text("thisPage")}</SegmentedControlItem>
								<SegmentedControlItem value="gallery">{text("componentGallery")}</SegmentedControlItem>
							</SegmentedControl>
							{status && status !== "invalid" && (
								<p className="type-metadata text-ink-2" role="status">
									{status === "languageFailed" ? text(status) : label(status)}
								</p>
							)}
							<Input
								size="toolbar"
								type="search"
								aria-label={label("search")}
								placeholder={label("search")}
								value={search}
								onChange={(event) => {
									preview(null);
									setSearch(event.currentTarget.value);
								}}
							/>
							<TabsList
								size="toolbar"
								data-instant=""
								aria-label={label("preview")}
								className="mb-3 grid w-full grid-cols-2"
							>
								<TabsTrigger value="basic">{text("basic")}</TabsTrigger>
								<TabsTrigger value="advanced">{text("advanced")}</TabsTrigger>
							</TabsList>
						</div>
						{wizard ? (
							<StyleWizard
								initial={history.present()}
								onPreview={setWizardPreview}
								onApply={navigateHistory}
								onClose={() => toggleWizard(false)}
							/>
						) : (
							<>
								{(tab === "basic" || query) && visibleBasic.length > 0 && (
									<Accordion defaultValue={["basic"]} data-style-lab-accordion>
										<AccordionItem value="basic">
											<LookLeaf selection={selection} names={basicSummarySettings}>
												{(preferences) => {
													const basicTitle =
														preferences.palette === "preset"
															? i18n._(choices.preset[preferences.preset])
															: i18n._(choices.palette[preferences.palette]);
													const modeTitle = i18n._(choices.appearance[dark ? "dark" : "light"]);
													return (
														<SectionHeader
															icon="sliders-horizontal"
															title={text("lookAndFeel")}
															summary={`${basicTitle}, ${modeTitle}`}
															countLabel={text("settingCount")}
															count={
																currentDifferences(preferences).filter(({ name }) =>
																	basicSummarySettings.includes(name),
																).length
															}
														/>
													);
												}}
											</LookLeaf>
											<AccordionContent className="grid gap-4">
												{visibleBasic.map(({ name, content }) => (
													<div key={name}>{content}</div>
												))}
											</AccordionContent>
										</AccordionItem>
									</Accordion>
								)}
								{(tab === "advanced" || query) && (
									<Accordion
										data-style-lab-accordion
										multiple={Boolean(query)}
										value={query ? visibleAdvanced.map(({ id }) => id) : expanded}
										onValueChange={(next) => {
											preview(null);
											if (!query) setExpanded(next);
										}}
									>
										{visibleAdvanced.map(({ id, icon, label: groupLabel, settings }) => (
											<AccordionItem key={id} value={id}>
												<LookLeaf selection={selection} names={settings.map(([name]) => name)}>
													{(preferences) => {
														const changes = currentDifferences(preferences).filter(({ name }) =>
															settings.some(([setting]) => setting === name),
														);
														const summary = changes.length
															? changes
																	.slice(0, 2)
																	.map(({ name, value }) => (
																		<StyleValueSummary
																			key={name}
																			name={name}
																			value={value}
																			look={preferences}
																			color={
																				name === "accent" || name === "secondaryAccent"
																					? lookColor(preferences, dark, name === "secondaryAccent")
																					: undefined
																			}
																		/>
																	))
															: settings
																	.slice(0, 2)
																	.map(([, name]) => i18n._(name))
																	.join(" · ");
														return (
															<SectionHeader
																icon={icon}
																title={i18n._(groupLabel)}
																summary={summary}
																count={changes.length}
																countLabel={text("settingCount")}
															/>
														);
													}}
												</LookLeaf>
												<AccordionContent className="grid gap-4">
													{settings.map(([name, title]) => withHint(name, i18n._(title)))}
												</AccordionContent>
											</AccordionItem>
										))}
									</Accordion>
								)}
								{query && !visibleBasic.length && !visibleAdvanced.length && (
									<p role="status" className="type-label text-ink-2">
										{label("noMatch")}
									</p>
								)}
							</>
						)}
					</div>
				</div>
				<div data-style-lab-footer>
					<LookLeaf selection={selection}>
						{(look) => {
							const count = currentDifferences(look).length;
							const total = comparableSettingsCount;
							const changeCount = i18n._(msg({ message: `${count} of ${total}`, context: "styleLab" }));
							const changeLabel = i18n._(
								msg({ message: `What changed: ${count} of ${total} settings`, context: "styleLab" }),
							);
							return (
								<Button
									size="compact"
									variant="quiet"
									aria-label={changeLabel}
									onClick={() => setPanelDialog("changed")}
								>
									<Icon name="list-checks" />
									<span>{i18n._(changedTitle)}</span>
									<Badge aria-hidden="true">{changeCount}</Badge>
								</Button>
							);
						}}
					</LookLeaf>
					<Button
						size="compact"
						variant="quiet"
						onClick={() => {
							setWizard(false);
							navigateHistory(defaults);
							clearPreview();
							setStatus("resetDone");
						}}
					>
						{label("reset")}
					</Button>
				</div>
				<Dialog
					open={dialog !== null}
					onOpenChange={(open) => {
						if (!open) setPanelDialog(null);
					}}
				>
					<DialogContent data-style-lab-dialog size={dialog === "saved" ? "wide" : "default"}>
						{dialog === "paste" && (
							<>
								<DialogTitle>{text("pasteLook")}</DialogTitle>
								<form
									className="grid gap-2"
									onSubmit={(event) => {
										event.preventDefault();
										applyPasted();
									}}
								>
									<label className="grid gap-1 type-label">
										{label("input")}
										<Textarea
											dir="ltr"
											value={pasted}
											aria-invalid={status === "invalid"}
											onChange={(event) => {
												setPasted(event.target.value);
												setStatus(null);
											}}
										/>
									</label>
									{status === "invalid" && (
										<p className="type-label text-danger-text" role="alert">
											{label("invalid")}
										</p>
									)}
									<DialogFooter>
										<Button variant="secondary" onClick={() => setPanelDialog(null)}>
											{label("cancel")}
										</Button>
										<Button type="submit">{label("apply")}</Button>
									</DialogFooter>
								</form>
							</>
						)}
						{dialog === "clipboard" && (
							<>
								<DialogTitle>{text("share")}</DialogTitle>
								<DialogDescription>{label("copyFailed")}</DialogDescription>
								<Textarea
									dir="auto"
									ref={clipboardText}
									aria-label={label("copy")}
									readOnly
									value={fallback}
									onFocus={(event) => event.currentTarget.select()}
								/>
							</>
						)}
						{dialog === "saved" && (
							<>
								<DialogTitle>{i18n._(savedTitle)}</DialogTitle>
								<LookLeaf selection={selection}>
									{(look) => (
										<LooksPanel
											preferences={look}
											dark={dark}
											apply={navigateHistory}
											copyLook={(look) => void copyLook(look)}
										/>
									)}
								</LookLeaf>
							</>
						)}
						{dialog === "changed" && (
							<LookLeaf selection={selection}>
								{(look) => {
									const count = currentDifferences(look).length;
									const total = comparableSettingsCount;
									return (
										<>
											<DialogTitle className="flex flex-wrap items-center gap-2">
												<span>{i18n._(changedTitle)}</span>
												<Badge>{i18n._(msg({ message: `${count} of ${total}`, context: "styleLab" }))}</Badge>
											</DialogTitle>
											<WhatChanged
												preferences={look}
												onReset={(name) => navigateHistory(resetSetting(history.present(), name), name)}
											/>
										</>
									);
								}}
							</LookLeaf>
						)}
					</DialogContent>
				</Dialog>
			</Tabs>
		</GalleryActionContext>
	);
}

const savedTitle = msg({ message: "Saved looks", context: "styleLab" });
const changedTitle = msg({ message: "What changed", context: "styleLab" });
