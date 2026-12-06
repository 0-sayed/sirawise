import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

export const presetDefault = msg({ message: "Preset default", context: "styleLab" });
const inherited = { preset: presetDefault } as const;
const fonts = {
	...inherited,
	plex: msg({ message: "IBM Plex", context: "styleLab" }),
	alexandria: msg({ message: "Alexandria", context: "styleLab" }),
	readex: msg({ message: "Readex Pro", context: "styleLab" }),
	almarai: msg({ message: "Almarai", context: "styleLab" }),
	tajawal: msg({ message: "Tajawal", context: "styleLab" }),
	cairo: msg({ message: "Cairo", context: "styleLab" }),
	"noto-kufi-arabic": msg({ message: "Noto Kufi Arabic", context: "styleLab" }),
} as const satisfies Record<string, MessageDescriptor>;

const shapes = {
	...inherited,
	circle: msg({ message: "Circle", context: "styleLab" }),
	square: msg({ message: "Rounded square", context: "styleLab" }),
} as const;

export const choices = {
	iconSize: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		small: msg({ message: "Small", context: "styleLab.auditOption" }),
		large: msg({ message: "Large", context: "styleLab.auditOption" }),
	},
	popupSurface: {
		raised: msg({ message: "Raised surface", context: "styleLab.auditOption" }),
		soft: msg({ message: "Soft surface", context: "styleLab.auditOption" }),
	},
	popupSpacing: {
		standard: msg({ message: "Follow density", context: "styleLab.auditOption" }),
		compact: msg({ message: "Closer together", context: "styleLab.auditOption" }),
		roomy: msg({ message: "More breathing room", context: "styleLab.auditOption" }),
	},
	toastStyle: {
		neutral: msg({ message: "Neutral dark", context: "styleLab.auditOption" }),
		status: msg({ message: "Match the status", context: "styleLab.auditOption" }),
	},
	tooltipStyle: {
		dark: msg({ message: "Dark", context: "styleLab.auditOption" }),
		light: msg({ message: "Light", context: "styleLab.auditOption" }),
	},
	dialogDim: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		light: msg({ message: "Light dim", context: "styleLab.auditOption" }),
		strong: msg({ message: "Strong dim", context: "styleLab.auditOption" }),
	},
	disabledLook: {
		softer: msg({ message: "Softer", context: "styleLab.auditOption" }),
		clearer: msg({ message: "Clearer", context: "styleLab.auditOption" }),
	},
	badgeSize: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		large: msg({ message: "Large", context: "styleLab.auditOption" }),
	},
	badgeShape: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		square: msg({ message: "Rounded square", context: "styleLab.auditOption" }),
	},
	progressSize: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		large: msg({ message: "Large", context: "styleLab.auditOption" }),
	},
	progressStroke: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		bold: msg({ message: "Bold", context: "styleLab.auditOption" }),
	},
	photoSize: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		large: msg({ message: "Large", context: "styleLab.auditOption" }),
	},
	photoFrame: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		outlined: msg({ message: "Accent outline", context: "styleLab.auditOption" }),
	},
	calendarColors: {
		standard: msg({ message: "Original mix", context: "styleLab.auditOption" }),
		coastal: msg({ message: "Coastal", context: "styleLab.auditOption" }),
		desert: msg({ message: "Desert", context: "styleLab.auditOption" }),
	},
	chartLabels: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		large: msg({ message: "Large", context: "styleLab.auditOption" }),
	},
	scrollbars: {
		thin: msg({ message: "Thin", context: "styleLab.auditOption" }),
		visible: msg({ message: "More visible", context: "styleLab.auditOption" }),
	},
	emptyStates: {
		standard: msg({ message: "Standard", context: "styleLab.auditOption" }),
		compact: msg({ message: "Compact", context: "styleLab.auditOption" }),
	},

	preset: {
		current: msg({ message: "Current", context: "styleLab" }),
		"clean-white": msg({ message: "Pure White", context: "styleLab" }),
		"warm-paper": msg({ message: "Warm Paper", context: "styleLab" }),
		"opus-pick": msg({ message: "Deep Forest", context: "styleLab" }),
		"sol-pick": msg({ message: "Calm Mint", context: "styleLab" }),
		"astra-pick": msg({ message: "Ink and Green", context: "styleLab" }),
		"neon-pick": msg({ message: "Paper and Pine", context: "styleLab" }),
	},
	palette: {
		...inherited,
		"saudi-green": msg({ message: "Saudi Green", context: "styleLab.newOption" }),
		"desert-sand": msg({ message: "Desert Sand", context: "styleLab.newOption" }),
		"royal-navy": msg({ message: "Royal Navy", context: "styleLab.newOption" }),
		"teal-gulf": msg({ message: "Teal Gulf", context: "styleLab.newOption" }),
		"charcoal-gold": msg({ message: "Charcoal and Gold", context: "styleLab.newOption" }),
		olive: msg({ message: "Olive", context: "styleLab.newOption" }),
		burgundy: msg({ message: "Burgundy", context: "styleLab.newOption" }),
		"najdi-terracotta": msg({ message: "Najdi Terracotta", context: "styleLab.newOption" }),
		"red-sea-coral": msg({ message: "Red Sea Coral", context: "styleLab.newOption" }),
		"alula-sandstone": msg({ message: "AlUla Sandstone", context: "styleLab.newOption" }),
		oasis: msg({ message: "Oasis", context: "styleLab.newOption" }),
		"midnight-blue": msg({ message: "Midnight Blue", context: "styleLab.newOption" }),
	},
	brandCoverage: {
		...inherited,
		actions: msg({ message: "Main actions only", context: "styleLab.newOption" }),
		navigation: msg({ message: "Actions and navigation", context: "styleLab.newOption" }),
		surfaces: msg({ message: "Add soft tints", context: "styleLab.newOption" }),
	},
	neutralTone: {
		...inherited,
		warm: msg({ message: "Warm", context: "styleLab.newOption" }),
		neutral: msg({ message: "Neutral", context: "styleLab.newOption" }),
		cool: msg({ message: "Cool", context: "styleLab.newOption" }),
	},
	arabicLeading: {
		...inherited,
		standard: msg({ message: "Standard", context: "styleLab.newOption" }),
		more: msg({ message: "More space", context: "styleLab.newOption" }),
		most: msg({ message: "Most space", context: "styleLab.newOption" }),
	},
	headingWeight: {
		...inherited,
		medium: msg({ message: "Medium", context: "styleLab.newOption" }),
		semibold: msg({ message: "Semibold", context: "styleLab.newOption" }),
		bold: msg({ message: "Bold", context: "styleLab.newOption" }),
	},
	titleScale: {
		...inherited,
		subtle: msg({ message: "Subtle", context: "styleLab.newOption" }),
		balanced: msg({ message: "Balanced", context: "styleLab.newOption" }),
		pronounced: msg({ message: "Pronounced", context: "styleLab.newOption" }),
	},
	editorBackdrop: {
		...inherited,
		app: msg({ message: "Match app", context: "styleLab.newOption" }),
		gray: msg({ message: "Soft gray", context: "styleLab.newOption" }),
		charcoal: msg({ message: "Charcoal", context: "styleLab.newOption" }),
	},
	applicationSpacing: {
		...inherited,
		compact: msg({ message: "Compact", context: "styleLab.newOption" }),
		standard: msg({ message: "Standard", context: "styleLab.newOption" }),
		roomy: msg({ message: "Roomy", context: "styleLab.newOption" }),
	},
	applicationRows: {
		...inherited,
		dividers: msg({ message: "Dividers", context: "styleLab.newOption" }),
		zebra: msg({ message: "Alternating", context: "styleLab.newOption" }),
		cards: msg({ message: "Separate cards", context: "styleLab.newOption" }),
	},
	cardPadding: {
		...inherited,
		compact: msg({ message: "Compact", context: "styleLab.newOption" }),
		standard: msg({ message: "Standard", context: "styleLab.newOption" }),
		generous: msg({ message: "Generous", context: "styleLab.newOption" }),
	},
	fieldAppearance: {
		...inherited,
		outline: msg({ message: "Outline", context: "styleLab.newOption" }),
		soft: msg({ message: "Soft fill", context: "styleLab.newOption" }),
		"filled-outline": msg({ message: "Fill with outline", context: "styleLab.newOption" }),
	},
	headerHeight: {
		...inherited,
		compact: msg({ message: "Compact", context: "styleLab.newOption" }),
		standard: msg({ message: "Standard", context: "styleLab.newOption" }),
	},
	logoSize: {
		...inherited,
		standard: msg({ message: "Standard", context: "styleLab.newOption" }),
		prominent: msg({ message: "Prominent", context: "styleLab.newOption" }),
	},
	secondaryAccent: {
		...inherited,
		none: msg({ message: "None", context: "styleLab.newOption" }),
		sand: msg({ message: "Sand gold", context: "styleLab.newOption" }),
		teal: msg({ message: "Teal", context: "styleLab.newOption" }),
		indigo: msg({ message: "Indigo", context: "styleLab.newOption" }),
	},
	iconSet: {
		...inherited,
		hugeicons: msg({ message: "Hugeicons", context: "styleLab.newOption" }),
		thin: msg({ message: "Phosphor · Thin", context: "styleLab.newOption" }),
		light: msg({ message: "Phosphor · Light", context: "styleLab.newOption" }),
		regular: msg({ message: "Phosphor · Regular", context: "styleLab.newOption" }),
		bold: msg({ message: "Phosphor · Bold", context: "styleLab.newOption" }),
		fill: msg({ message: "Phosphor · Fill", context: "styleLab.newOption" }),
		duotone: msg({ message: "Phosphor · Duotone", context: "styleLab.newOption" }),
	},
	accent: {
		...inherited,
		brand: msg({ message: "Brand green", context: "styleLab" }),
		forest: msg({ message: "Forest green", context: "styleLab" }),
		teal: msg({ message: "Teal", context: "styleLab" }),
		navy: msg({ message: "Navy", context: "styleLab" }),
		indigo: msg({ message: "Indigo", context: "styleLab" }),
		charcoal: msg({ message: "Charcoal", context: "styleLab" }),
	},
	sidebar: {
		...inherited,
		light: msg({ message: "Light", context: "styleLab" }),
		tinted: msg({ message: "Tinted", context: "styleLab" }),
		dark: msg({ message: "Dark", context: "styleLab" }),
	},
	surfaces: {
		...inherited,
		flat: msg({ message: "Flat", context: "styleLab" }),
		bordered: msg({ message: "Bordered", context: "styleLab" }),
		shadow: msg({ message: "Soft shadow", context: "styleLab" }),
	},
	corners: {
		...inherited,
		sharp: msg({ message: "Sharp", context: "styleLab" }),
		medium: msg({ message: "Medium", context: "styleLab" }),
		round: msg({ message: "Round", context: "styleLab" }),
	},
	density: {
		...inherited,
		compact: msg({ message: "Compact", context: "styleLab" }),
		comfortable: msg({ message: "Comfortable", context: "styleLab" }),
		roomy: msg({ message: "Roomy", context: "styleLab" }),
	},
	border: {
		...inherited,
		subtle: msg({ message: "Subtle", context: "styleLab" }),
		normal: msg({ message: "Normal", context: "styleLab" }),
		strong: msg({ message: "Strong", context: "styleLab" }),
	},
	tag: {
		...inherited,
		soft: msg({ message: "Soft fill", context: "styleLab" }),
		outline: msg({ message: "Outline", context: "styleLab" }),
		solid: msg({ message: "Solid", context: "styleLab" }),
	},
	selection: {
		...inherited,
		pill: msg({ message: "Pill", context: "styleLab" }),
		underline: msg({ message: "Underline", context: "styleLab" }),
		filled: msg({ message: "Filled", context: "styleLab" }),
	},
	primary: {
		...inherited,
		solid: msg({ message: "Solid", context: "styleLab.option" }),
		soft: msg({ message: "Soft", context: "styleLab" }),
	},
	font: fonts,
	headingFont: fonts,
	textSize: {
		...inherited,
		large: msg({ message: "Larger text", context: "styleLab" }),
		larger: msg({ message: "Largest text", context: "styleLab" }),
	},
	contrast: {
		...inherited,
		normal: msg({ message: "Normal", context: "styleLab.option" }),
		high: msg({ message: "High", context: "styleLab" }),
	},
	iconWeight: {
		...inherited,
		thin: msg({ message: "Thin", context: "styleLab" }),
		regular: msg({ message: "Regular", context: "styleLab" }),
		bold: msg({ message: "Bold", context: "styleLab" }),
	},
	rows: {
		...inherited,
		dividers: msg({ message: "Dividers", context: "styleLab" }),
		zebra: msg({ message: "Alternating", context: "styleLab" }),
		plain: msg({ message: "Plain", context: "styleLab" }),
	},
	appearance: {
		...inherited,
		light: msg({ message: "Light", context: "styleLab" }),
		dark: msg({ message: "Dark", context: "styleLab" }),
	},
	pageTint: {
		...inherited,
		white: msg({ message: "White", context: "styleLab" }),
		warm: msg({ message: "Warm", context: "styleLab" }),
		cool: msg({ message: "Cool", context: "styleLab" }),
		green: msg({ message: "Green-tinted", context: "styleLab" }),
	},
	header: {
		...inherited,
		page: msg({ message: "Same as page", context: "styleLab" }),
		white: msg({ message: "White bar", context: "styleLab" }),
		tinted: msg({ message: "Tinted bar", context: "styleLab" }),
	},
	searchField: {
		...inherited,
		filled: msg({ message: "Filled", context: "styleLab" }),
		outlined: msg({ message: "Outlined", context: "styleLab" }),
	},
	sidebarLabels: {
		...inherited,
		icons: msg({ message: "Icons and labels", context: "styleLab" }),
		compact: msg({ message: "Compact labels", context: "styleLab" }),
	},
	sidebarHighlight: {
		...inherited,
		soft: msg({ message: "Soft fill", context: "styleLab" }),
		marker: msg({ message: "Side marker", context: "styleLab" }),
		solid: msg({ message: "Solid", context: "styleLab" }),
	},
	statusColors: {
		...inherited,
		accessible: msg({ message: "Color-blind friendly", context: "styleLab.auditOption" }),
		muted: msg({ message: "Muted", context: "styleLab" }),
		vivid: msg({ message: "Vivid", context: "styleLab" }),
	},
	avatarShape: shapes,
	iconShape: shapes,
	focusRing: {
		...inherited,
		thin: msg({ message: "Thin", context: "styleLab" }),
		thick: msg({ message: "Thick", context: "styleLab" }),
		offset: msg({ message: "Offset", context: "styleLab" }),
	},
	motion: {
		...inherited,
		full: msg({ message: "Full", context: "styleLab" }),
		reduced: msg({ message: "Reduced", context: "styleLab" }),
		none: msg({ message: "None", context: "styleLab" }),
	},
} as const satisfies Record<string, Record<string, MessageDescriptor>>;

export const ranges = {
	baseSize: { min: 14, max: 20, step: 0.5, initial: 16, unit: "px" },
	lineHeight: { min: 1.45, max: 1.85, step: 0.05, initial: 1.5, unit: "" },
	latinTracking: { min: -0.02, max: 0.06, step: 0.01, initial: 0, unit: "em" },
	sidebarWidth: { min: 220, max: 320, step: 4, initial: 236, unit: "px" },
	pageWidth: { min: 760, max: 1440, step: 20, initial: 1040, unit: "px" },
	controlHeight: { min: 40, max: 56, step: 1, initial: 44, unit: "px" },
	radius: { min: 0, max: 24, step: 1, initial: 8, unit: "px" },
	shadow: { min: 0, max: 20, step: 1, initial: 5, unit: "%" },
	borderStrength: { min: 18, max: 60, step: 1, initial: 29, unit: "%" },
} as const;

export type StyleSetting = keyof typeof choices;
export type RangeSetting = keyof typeof ranges;
export type LabSetting = StyleSetting | RangeSetting | "customAccent" | "customSecondary";
type ChoicePreferences = { [Key in StyleSetting]: keyof (typeof choices)[Key] };
export type StylePreferences = ChoicePreferences &
	Partial<Record<RangeSetting, number | undefined>> & {
		customAccent?: string | undefined;
		customSecondary?: string | undefined;
	};

export const defaults: ChoicePreferences = {
	iconSize: "standard",
	popupSurface: "raised",
	popupSpacing: "standard",
	toastStyle: "neutral",
	tooltipStyle: "dark",
	dialogDim: "standard",
	disabledLook: "softer",
	badgeSize: "standard",
	badgeShape: "standard",
	progressSize: "standard",
	progressStroke: "standard",
	photoSize: "standard",
	photoFrame: "standard",
	calendarColors: "standard",
	chartLabels: "standard",
	scrollbars: "thin",
	emptyStates: "standard",

	preset: "current",
	palette: "preset",
	brandCoverage: "preset",
	neutralTone: "preset",
	arabicLeading: "preset",
	headingWeight: "preset",
	titleScale: "preset",
	editorBackdrop: "preset",
	applicationSpacing: "preset",
	applicationRows: "preset",
	cardPadding: "preset",
	fieldAppearance: "preset",
	headerHeight: "preset",
	logoSize: "preset",
	secondaryAccent: "preset",
	iconSet: "preset",
	accent: "preset",
	sidebar: "preset",
	surfaces: "preset",
	corners: "preset",
	density: "preset",
	border: "preset",
	tag: "preset",
	selection: "preset",
	primary: "preset",
	font: "preset",
	headingFont: "preset",
	textSize: "preset",
	contrast: "preset",
	iconWeight: "preset",
	rows: "preset",
	appearance: "preset",
	pageTint: "preset",
	header: "preset",
	searchField: "preset",
	sidebarLabels: "preset",
	sidebarHighlight: "preset",
	statusColors: "preset",
	avatarShape: "preset",
	iconShape: "preset",
	focusRing: "preset",
	motion: "preset",
};

export const settingKeys = Object.keys(choices) as StyleSetting[];
export const rangeKeys = Object.keys(ranges) as RangeSetting[];

export function isStyleChoice<Key extends StyleSetting>(key: Key, value: unknown): value is StylePreferences[Key] {
	return typeof value === "string" && Object.hasOwn(choices[key], value);
}

export function isRangeSetting(key: string): key is RangeSetting {
	return Object.hasOwn(ranges, key);
}

export function isRangeValue(key: RangeSetting, value: unknown): value is number {
	if (typeof value !== "number") return false;
	const { min, max, step } = ranges[key];
	const steps = (value - min) / step;
	return value >= min && value <= max && Math.abs(steps - Math.round(steps)) < 0.000001;
}

export const settingLabels = {
	iconSize: msg({ message: "Icon size", context: "styleLab.audit" }),
	popupSurface: msg({ message: "Dialog and popup surface", context: "styleLab.audit" }),
	popupSpacing: msg({ message: "Dialog and popup spacing", context: "styleLab.audit" }),
	toastStyle: msg({ message: "Toast style", context: "styleLab.audit" }),
	tooltipStyle: msg({ message: "Tooltip style", context: "styleLab.audit" }),
	dialogDim: msg({ message: "Dim behind dialogs", context: "styleLab.audit" }),
	disabledLook: msg({ message: "Disabled look", context: "styleLab.audit" }),
	badgeSize: msg({ message: "Badge and count size", context: "styleLab.audit" }),
	badgeShape: msg({ message: "Badge and count shape", context: "styleLab.audit" }),
	progressSize: msg({ message: "Progress ring size", context: "styleLab.audit" }),
	progressStroke: msg({ message: "Progress ring stroke", context: "styleLab.audit" }),
	photoSize: msg({ message: "Account photo size", context: "styleLab.audit" }),
	photoFrame: msg({ message: "Account photo frame", context: "styleLab.audit" }),
	calendarColors: msg({ message: "Calendar event colors", context: "styleLab.audit" }),
	chartLabels: msg({ message: "Chart label size", context: "styleLab.audit" }),
	scrollbars: msg({ message: "Scrollbars", context: "styleLab.audit" }),
	emptyStates: msg({ message: "Empty states", context: "styleLab.audit" }),

	appearance: msg({ message: "Appearance", context: "styleLab" }),
	accent: msg({ message: "Accent color", context: "styleLab" }),
	customAccent: msg({ message: "Custom accent", context: "styleLab" }),
	pageTint: msg({ message: "Page tint", context: "styleLab" }),
	contrast: msg({ message: "Text contrast", context: "styleLab" }),
	statusColors: msg({ message: "Status colors", context: "styleLab" }),
	font: msg({ message: "Body font", context: "styleLab" }),
	headingFont: msg({ message: "Heading font", context: "styleLab" }),
	textSize: msg({ message: "Text size", context: "styleLab" }),
	baseSize: msg({ message: "Base text size", context: "styleLab" }),
	lineHeight: msg({ message: "Line height", context: "styleLab" }),
	latinTracking: msg({ message: "Latin letter spacing", context: "styleLab" }),
	pageWidth: msg({ message: "Page max width", context: "styleLab" }),
	sidebarWidth: msg({ message: "Sidebar width", context: "styleLab" }),
	density: msg({ message: "Density", context: "styleLab" }),
	rows: msg({ message: "Table and list rows", context: "styleLab" }),
	sidebar: msg({ message: "Sidebar style", context: "styleLab" }),
	sidebarLabels: msg({ message: "Sidebar labels", context: "styleLab" }),
	sidebarHighlight: msg({ message: "Item highlight", context: "styleLab" }),
	header: msg({ message: "Header style", context: "styleLab" }),
	searchField: msg({ message: "Search field style", context: "styleLab" }),
	surfaces: msg({ message: "Card surfaces", context: "styleLab" }),
	corners: msg({ message: "Corner roundness", context: "styleLab" }),
	radius: msg({ message: "Corner radius", context: "styleLab" }),
	shadow: msg({ message: "Shadow depth", context: "styleLab" }),
	border: msg({ message: "Border strength", context: "styleLab" }),
	borderStrength: msg({ message: "Fine border strength", context: "styleLab" }),
	controlHeight: msg({ message: "Control height", context: "styleLab" }),
	tag: msg({ message: "Tag style", context: "styleLab" }),
	selection: msg({ message: "Selected tabs", context: "styleLab" }),
	primary: msg({ message: "Primary button", context: "styleLab" }),
	iconWeight: msg({ message: "Icon stroke", context: "styleLab" }),
	avatarShape: msg({ message: "Avatar shape", context: "styleLab" }),
	iconShape: msg({ message: "Icon container shape", context: "styleLab" }),
	focusRing: msg({ message: "Focus ring", context: "styleLab" }),
	motion: msg({ message: "Motion", context: "styleLab" }),
	palette: msg({ message: "Color palette", context: "styleLab" }),
	brandCoverage: msg({ message: "Brand color coverage", context: "styleLab" }),
	neutralTone: msg({ message: "Neutral color tone", context: "styleLab" }),
	arabicLeading: msg({ message: "Arabic line spacing", context: "styleLab" }),
	headingWeight: msg({ message: "Heading weight", context: "styleLab" }),
	titleScale: msg({ message: "Title size scale", context: "styleLab" }),
	editorBackdrop: msg({ message: "CV editor backdrop", context: "styleLab" }),
	applicationSpacing: msg({ message: "Application row spacing", context: "styleLab" }),
	applicationRows: msg({ message: "Application row style", context: "styleLab" }),
	cardPadding: msg({ message: "Card padding", context: "styleLab" }),
	fieldAppearance: msg({ message: "Form field appearance", context: "styleLab" }),
	headerHeight: msg({ message: "Header height", context: "styleLab" }),
	logoSize: msg({ message: "Logo size", context: "styleLab" }),
	secondaryAccent: msg({ message: "Secondary accent", context: "styleLab" }),
	customSecondary: msg({ message: "Custom secondary accent", context: "styleLab" }),
	iconSet: msg({ message: "Icon set", context: "styleLab" }),
} satisfies Record<Exclude<LabSetting, "preset">, MessageDescriptor>;

type SettingGroup = {
	id: string;
	icon: "palette" | "text-aa" | "layout" | "squares-four";
	label: MessageDescriptor;
	settings: readonly (readonly [LabSetting, MessageDescriptor])[];
};

export const basicSettings = ["appearance", "palette", "accent", "corners", "density", "surfaces"] as const;
export const advancedGroups: readonly SettingGroup[] = [
	{
		id: "color",
		icon: "palette",
		label: msg({ message: "Color and brand", context: "styleLab" }),
		settings: (
			[
				"appearance",
				"accent",
				"brandCoverage",
				"customAccent",
				"secondaryAccent",
				"customSecondary",
				"neutralTone",
				"pageTint",
				"contrast",
				"statusColors",
				"logoSize",
			] as const
		).map((name) => [name, settingLabels[name]]),
	},
	{
		id: "type",
		icon: "text-aa",
		label: msg({ message: "Typography", context: "styleLab" }),
		settings: (
			[
				"font",
				"headingFont",
				"baseSize",
				"textSize",
				"lineHeight",
				"arabicLeading",
				"headingWeight",
				"titleScale",
				"latinTracking",
			] as const
		).map((name) => [name, settingLabels[name]]),
	},
	{
		id: "layout",
		icon: "layout",
		label: msg({ message: "Layout and workspace", context: "styleLab" }),
		settings: (
			[
				"pageWidth",
				"sidebarWidth",
				"sidebar",
				"sidebarLabels",
				"sidebarHighlight",
				"header",
				"headerHeight",
				"editorBackdrop",
				"applicationSpacing",
				"applicationRows",
				"rows",
				"calendarColors",
				"chartLabels",
				"scrollbars",
			] as const
		).map((name) => [name, settingLabels[name]]),
	},
	{
		id: "components",
		icon: "squares-four",
		label: msg({ message: "Components", context: "styleLab" }),
		settings: (
			[
				"surfaces",
				"cardPadding",
				"radius",
				"shadow",
				"border",
				"borderStrength",
				"controlHeight",
				"fieldAppearance",
				"searchField",
				"tag",
				"selection",
				"primary",
				"iconSet",
				"iconWeight",
				"avatarShape",
				"iconShape",
				"focusRing",
				"iconSize",
				"popupSurface",
				"popupSpacing",
				"toastStyle",
				"tooltipStyle",
				"dialogDim",
				"disabledLook",
				"badgeSize",
				"badgeShape",
				"progressSize",
				"progressStroke",
				"photoSize",
				"photoFrame",
				"emptyStates",
				"motion",
			] as const
		).map((name) => [name, settingLabels[name]]),
	},
];

const reviewSettings = ["appearance", "palette", "corners", "density", "baseSize", "surfaces"] as const;

export const groups = [
	{
		label: msg({ message: "Basic", context: "styleLab" }),
		settings: reviewSettings.map((name) => [name, settingLabels[name]] as const),
	},
	...advancedGroups.map((group) => ({
		...group,
		settings: group.settings.filter(([name]) => !reviewSettings.some((setting) => setting === name)),
	})),
];

export const presetDescriptions = {
	current: msg({ message: "The live Sirawise look and your app theme.", context: "styleLab.preset" }),
	"clean-white": msg({ message: "White surfaces and sidebar with slightly larger text.", context: "styleLab.preset" }),
	"warm-paper": msg({ message: "Warm paper tones and Alexandria type.", context: "styleLab.preset" }),
	"opus-pick": msg({ message: "A dark green sidebar and underlined tabs.", context: "styleLab.preset" }),
	"sol-pick": msg({ message: "A pale green sidebar and the largest text.", context: "styleLab.preset" }),
	"astra-pick": msg({ message: "Dark ink, soft green tags, and green selected tabs.", context: "styleLab.preset" }),
	"neon-pick": msg({ message: "Paper tones, pine green accents, and underlined tabs.", context: "styleLab.preset" }),
} as const satisfies Record<StylePreferences["preset"], MessageDescriptor>;
