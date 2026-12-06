import type { LabSetting } from "./choices";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

export const motionSampleTarget = '[data-style-motion-sample], [data-style-part~="card"]';

const parts = {
	iconSize: `[data-slot="icon"]`,
	popupSurface: `[data-slot="dialog-content"], [data-slot="alert-dialog-content"], [data-slot="popover-content"], [data-slot="sheet-content"], [data-slot="dropdown-menu-content"], [data-slot="context-menu-content"]`,
	toastStyle: `[data-slot="toast"]`,
	tooltipStyle: `[data-slot="tooltip-content"]`,
	dialogDim: `[data-slot="dialog-overlay"], [data-slot="alert-dialog-overlay"], [data-slot="sheet-overlay"]`,
	disabledLook: `button:disabled, input:disabled, [data-disabled]`,
	badgeSize: `[data-slot="badge"], [data-slot="sidebar-count-badge"]`,
	badgeShape: `[data-slot="badge"], [data-slot="sidebar-count-badge"]`,
	progressSize: `[data-slot="progress-ring"]`,
	progressStroke: `[data-slot="progress-ring"]`,
	photoSize: `[data-slot="avatar"][data-size="account"], [data-slot="avatar"][data-size="profile"]`,
	photoFrame: `[data-slot="avatar"][data-size="account"], [data-slot="avatar"][data-size="profile"]`,
	calendarColors: `.calendar-event`,
	chartLabels: `[data-slot="insight-bar-label"]`,
	scrollbars: `[data-slot="scroll-area"], .scroll-area`,
	emptyStates: `[data-slot="empty-state"]`,
	popupSpacing: `[data-slot="dialog-content"], [data-slot="alert-dialog-content"], [data-slot="popover-content"], [data-slot="sheet-content"], [data-slot="dropdown-menu-content"], [data-slot="context-menu-content"]`,

	editorBackdrop: '[data-slot="cv-canvas"]',
	applicationRows: '[data-style-part~="application-table"] tbody tr',
	logo: ':is([data-slot="brand-logo"], [data-slot="brand-mark"]:not([data-slot="brand-logo"] *))',
	anyIcon: '[data-style-part~="icon"]',
	pageTint: `.bg-bg`,
	page: `[data-style-part~="page"], [data-style-lab-page] > :is(main, div, section)`,
	accent: `[data-style-part~="accent"], [data-style-part~="tag"], [data-style-part~="tab"][data-active], [data-style-part~="segment"][data-checked], [data-style-part~="nav-item"][aria-current="page"]`,
	mutedText: `.text-ink-2, .text-ink-3`,
	status: `[data-style-part~="status"]`,
	bodyText: `[data-style-part~="body-text"], :is(p, label, .type-body, .type-label, .type-metadata, .type-input)`,
	control: `[data-style-part~="field"], [data-style-part~="search"], [data-style-part~="tab"], [data-style-part~="segment"]`,
	buttons: `[data-style-part~="button"]`,
	heading: `:is(h1, h2, h3, h4, h5, h6):is(.type-title, .type-title-s, .type-title-functional, .type-title-functional-s, .type-display, .type-display-s, .type-section, .type-hero), [data-style-part~="heading"]`,
	bodySize: `[data-style-part~="body-text"], p, .type-body`,
	latinText: `:is(p, button, input, select, textarea, .type-body):lang(en):not([dir="auto"], [dir="auto"] *)`,
	pageWidth: `[data-style-part~="page-width"], .form-content, .settings-content`,
	expandedSidebar: `[data-style-part~="sidebar-width"]`,
	card: `[data-style-part~="card"], [data-slot="editor-panel"], [data-slot="sheet-content"][data-size="editor"]`,
	rows: `[data-style-part~="table"] > tbody > tr:not(.data-table-group), .collection-list-row`,
	navItem: `[data-style-part~="nav-item"]`,
	controlHeight: `[data-style-part~="control-height"]`,
	sidebar: `[data-style-part~="sidebar"]`,
	sidebarLabels: `[data-style-part~="sidebar-width"] [data-slot="sidebar-label"]`,
	activeNav: `[data-style-part~="nav-item"][aria-current="page"]`,
	header: `[data-style-part~="header"]`,
	search: `[data-style-part~="search"]`,
	rounded: `[data-style-part~="card"], [data-style-part~="button"], [data-style-part~="field"], [data-style-part~="tag"], [data-style-part~="status"], [data-style-part~="segment"], [data-style-part~="tab"], [data-style-part~="icon-container"], [data-style-part~="nav-item"], [data-style-part~="avatar"], [data-slot="checkbox"]`,
	shadow: `[data-style-part~="card"], [data-style-part~="shadow"]`,
	border: `[data-style-part~="border"], [data-style-part~="card"], [data-style-part~="field"], [data-style-part~="sidebar"], [data-style-part~="header"], [data-style-part~="table"]`,
	tag: `[data-style-part~="tag"]`,
	selection: `[data-style-part~="tab-list"]:not([data-orientation="vertical"]), [data-style-part~="tab"][data-active]:not([data-orientation="vertical"]), [data-style-part~="segment"][data-checked]`,
	primary: `[data-style-part~="primary"]:not(:disabled, [aria-disabled="true"]), .app-primary-action:not(:disabled, [aria-disabled="true"])`,
	icon: `[data-style-part~="icon"]:not([data-phosphor-icon])`,
	avatar: `[data-style-part~="avatar"]`,
	iconContainer: `[data-style-part~="icon-container"], .document-icon-tile`,
	focus: `[data-style-gallery-focused], [data-slot="slider-thumb"], [data-style-part~="field"], [data-style-part~="button"]:not(:disabled, [aria-disabled="true"]), [data-style-part~="nav-item"], [data-style-part~="tab"], [data-style-part~="segment"]`,
	motion: `${motionSampleTarget}, [data-style-part~="button"]:not(:disabled, [aria-disabled="true"])`,
} as const;

export const controlTargets = {
	iconSize: {
		hint: msg({ message: "Changes the size of interface icons.", context: "styleLab.auditHint" }),
		targets: ["iconSize"],
	},
	popupSurface: {
		hint: msg({
			message: "Changes the background of dialogs, sheets, popovers, and menus.",
			context: "styleLab.auditHint",
		}),
		targets: ["popupSurface"],
	},
	popupSpacing: {
		hint: msg({
			message: "Changes the padding and gaps in dialogs, sheets, popovers, and menus.",
			context: "styleLab.auditHint",
		}),
		targets: ["popupSpacing"],
	},
	toastStyle: {
		hint: msg({
			message: "Changes temporary messages to a dark background or a color that matches their status.",
			context: "styleLab.auditHint",
		}),
		targets: ["toastStyle"],
	},
	tooltipStyle: {
		hint: msg({ message: "Changes the background and text colors of short tips.", context: "styleLab.auditHint" }),
		targets: ["tooltipStyle"],
	},
	dialogDim: {
		hint: msg({
			message: "Changes how much the page dims behind an open dialog or sheet.",
			context: "styleLab.auditHint",
		}),
		targets: ["dialogDim"],
	},
	disabledLook: {
		hint: msg({
			message: "Changes how clearly you can read controls that are unavailable.",
			context: "styleLab.auditHint",
		}),
		targets: ["disabledLook"],
	},
	badgeSize: {
		hint: msg({
			message: "Changes the text size and height of badges and count labels.",
			context: "styleLab.auditHint",
		}),
		targets: ["badgeSize"],
	},
	badgeShape: {
		hint: msg({ message: "Changes the corners of badges and count labels.", context: "styleLab.auditHint" }),
		targets: ["badgeShape"],
	},
	progressSize: {
		hint: msg({ message: "Changes the diameter of progress rings.", context: "styleLab.auditHint" }),
		targets: ["progressSize"],
	},
	progressStroke: {
		hint: msg({ message: "Changes the thickness of progress rings.", context: "styleLab.auditHint" }),
		targets: ["progressStroke"],
	},
	photoSize: {
		hint: msg({
			message: "Changes the size of photos in the account menu and profile settings.",
			context: "styleLab.auditHint",
		}),
		targets: ["photoSize"],
	},
	photoFrame: {
		hint: msg({
			message: "Changes the outline around photos in the account menu and profile settings.",
			context: "styleLab.auditHint",
		}),
		targets: ["photoFrame"],
	},
	calendarColors: {
		hint: msg({
			message: "Changes the colors for different interview types on the calendar.",
			context: "styleLab.auditHint",
		}),
		targets: ["calendarColors"],
	},
	chartLabels: {
		hint: msg({
			message: "Changes the size of labels and numbers next to the insight bars.",
			context: "styleLab.auditHint",
		}),
		targets: ["chartLabels"],
	},
	scrollbars: {
		hint: msg({
			message: "Changes the width and contrast of scrollbars in scrollable areas.",
			context: "styleLab.auditHint",
		}),
		targets: ["scrollbars"],
	},
	emptyStates: {
		hint: msg({
			message: "Changes the padding and gaps in panels that have no items to show.",
			context: "styleLab.auditHint",
		}),
		targets: ["emptyStates"],
	},

	palette: {
		hint: msg({ message: "Sets the main, secondary, neutral, and status colors together.", context: "styleLab.hint" }),
		targets: ["page"],
	},
	brandCoverage: {
		hint: msg({ message: "Choose where your main color appears.", context: "styleLab.hint" }),
		targets: ["accent"],
	},
	neutralTone: {
		hint: msg({ message: "Changes gray surfaces, borders, and quiet text together.", context: "styleLab.hint" }),
		targets: ["page", "card", "border", "mutedText"],
	},
	arabicLeading: {
		hint: msg({ message: "Adds space between lines of Arabic interface text.", context: "styleLab.hint" }),
		targets: ["bodyText"],
	},
	headingWeight: {
		hint: msg({
			message: "Changes the weight of headings, field labels, buttons, and table headings.",
			context: "styleLab.hint",
		}),
		targets: ["heading"],
	},
	titleScale: {
		hint: msg({ message: "Changes the size of page, section, and landing titles.", context: "styleLab.hint" }),
		targets: ["heading"],
	},
	editorBackdrop: {
		hint: msg({ message: "Changes the area around the CV page.", context: "styleLab.hint" }),
		targets: ["editorBackdrop"],
	},
	applicationSpacing: {
		hint: msg({ message: "Sets the space above and below each application row.", context: "styleLab.hint" }),
		targets: ["applicationRows"],
	},
	applicationRows: {
		hint: msg({ message: "Adds lines, stripes, or separate cards to application rows.", context: "styleLab.hint" }),
		targets: ["applicationRows"],
	},
	cardPadding: {
		hint: msg({ message: "Changes the space between card edges and their content.", context: "styleLab.hint" }),
		targets: ["card"],
	},
	fieldAppearance: {
		hint: msg({ message: "Sets the fill and border of inputs, lists, and text areas.", context: "styleLab.hint" }),
		targets: ["control"],
	},
	headerHeight: {
		hint: msg({ message: "Changes the height of the top bar.", context: "styleLab.hint" }),
		targets: ["header"],
	},
	logoSize: {
		hint: msg({
			message: "Changes the logo in the header, dashboard sidebar, and landing page.",
			context: "styleLab.hint",
		}),
		targets: ["logo"],
	},
	secondaryAccent: {
		hint: msg({ message: "Colors secondary highlights such as tags.", context: "styleLab.hint" }),
		targets: ["tag"],
	},
	customSecondary: {
		hint: msg({ message: "Choose an exact color for secondary highlights.", context: "styleLab.hint" }),
		targets: ["tag"],
	},
	iconSet: {
		hint: msg({ message: "Changes the icons used in the interface.", context: "styleLab.hint" }),
		targets: ["anyIcon"],
	},
	preset: {
		hint: msg({ message: "Applies a complete look to the interface.", context: "styleLab.hint" }),
		targets: ["page"],
	},
	appearance: {
		hint: msg({ message: "Switches the whole interface between light and dark.", context: "styleLab.hint" }),
		targets: ["page"],
	},
	accent: {
		hint: msg({ message: "Colors primary actions, links, tags, and selections.", context: "styleLab.hint" }),
		targets: ["accent"],
	},
	customAccent: {
		hint: msg({
			message: "Uses your color for primary actions, links, tags, and selections.",
			context: "styleLab.hint",
		}),
		targets: ["accent"],
	},
	pageTint: {
		hint: msg({ message: "Colors the background behind the page content.", context: "styleLab.hint" }),
		targets: ["pageTint"],
	},
	contrast: {
		hint: msg({ message: "Changes the contrast of secondary text and labels.", context: "styleLab.hint" }),
		targets: ["mutedText"],
	},
	statusColors: {
		hint: msg({ message: "Colors status labels in lists and notices.", context: "styleLab.hint" }),
		targets: ["status"],
	},
	font: {
		hint: msg({
			message: "Changes body text, labels, and control text across the interface.",
			context: "styleLab.hint",
		}),
		targets: ["bodyText", "control", "tag", "buttons"],
	},
	headingFont: {
		hint: msg({ message: "Changes page titles and section headings.", context: "styleLab.hint" }),
		targets: ["heading"],
	},
	textSize: {
		hint: msg({ message: "Resizes body text, labels, and small interface text.", context: "styleLab.hint" }),
		targets: ["bodyText", "control", "tag", "buttons"],
	},
	baseSize: {
		hint: msg({ message: "Resizes body text and controls that use the body size.", context: "styleLab.hint" }),
		targets: ["bodySize", "control", "buttons"],
	},
	lineHeight: {
		hint: msg({ message: "Changes spacing between lines of body text.", context: "styleLab.hint" }),
		targets: ["bodySize"],
	},
	latinTracking: {
		hint: msg({ message: "Changes spacing between letters in the English interface.", context: "styleLab.hint" }),
		targets: ["latinText"],
	},
	pageWidth: {
		hint: msg({
			message: "Changes the width of dashboard pages, forms, and settings together.",
			context: "styleLab.hint",
		}),
		targets: ["pageWidth"],
	},
	sidebarWidth: {
		hint: msg({ message: "Resizes the expanded dashboard sidebar.", context: "styleLab.hint" }),
		targets: ["expandedSidebar"],
	},
	density: {
		hint: msg({
			message: "Changes spacing in cards, rows, menus, dialogs, and dashboard controls.",
			context: "styleLab.hint",
		}),
		targets: ["card", "rows", "navItem", "controlHeight"],
	},
	rows: {
		hint: msg({ message: "Changes dividers or stripes in tables and collection lists.", context: "styleLab.hint" }),
		targets: ["rows"],
	},
	sidebar: {
		hint: msg({ message: "Changes the dashboard sidebar and its navigation colors.", context: "styleLab.hint" }),
		targets: ["sidebar"],
	},
	sidebarLabels: {
		hint: msg({ message: "Changes the label size in the expanded sidebar.", context: "styleLab.hint" }),
		targets: ["sidebarLabels"],
	},
	sidebarHighlight: {
		hint: msg({ message: "Changes the active item in the dashboard sidebar.", context: "styleLab.hint" }),
		targets: ["activeNav"],
	},
	header: {
		hint: msg({ message: "Changes the background of page headers and the editor toolbar.", context: "styleLab.hint" }),
		targets: ["header"],
	},
	searchField: {
		hint: msg({ message: "Fills or outlines the search control in the header.", context: "styleLab.hint" }),
		targets: ["search"],
	},
	surfaces: {
		hint: msg({
			message: "Changes the background, border, and shadow of shared cards and editor side panels.",
			context: "styleLab.hint",
		}),
		targets: ["card"],
	},
	corners: {
		hint: msg({ message: "Rounds the corners of cards, buttons, and fields.", context: "styleLab.hint" }),
		targets: ["rounded"],
	},
	radius: {
		hint: msg({ message: "Sets the corner radius of cards, buttons, and fields.", context: "styleLab.hint" }),
		targets: ["rounded"],
	},
	shadow: {
		hint: msg({ message: "Changes the shadow on cards and raised controls.", context: "styleLab.hint" }),
		targets: ["shadow"],
	},
	border: {
		hint: msg({
			message: "Changes border contrast on panels and the outline thickness of checkboxes and sliders.",
			context: "styleLab.hint",
		}),
		targets: ["border"],
	},
	borderStrength: {
		hint: msg({ message: "Fine-tunes the border contrast on panels and controls.", context: "styleLab.hint" }),
		targets: ["border"],
	},
	controlHeight: {
		hint: msg({ message: "Resizes standard buttons, fields, and segmented controls.", context: "styleLab.hint" }),
		targets: ["controlHeight"],
	},
	tag: {
		hint: msg({ message: "Changes tags and tag filters in documents and applications.", context: "styleLab.hint" }),
		targets: ["tag"],
	},
	selection: {
		hint: msg({ message: "Changes the selected tab or segment in view switches.", context: "styleLab.hint" }),
		targets: ["selection"],
	},
	primary: {
		hint: msg({ message: "Changes the fill and border on enabled primary buttons.", context: "styleLab.hint" }),
		targets: ["primary"],
	},
	iconWeight: {
		hint: msg({ message: "Changes the stroke width of shared interface icons.", context: "styleLab.hint" }),
		targets: ["icon"],
	},
	avatarShape: {
		hint: msg({ message: "Changes the shape of account avatars.", context: "styleLab.hint" }),
		targets: ["avatar"],
	},
	iconShape: {
		hint: msg({ message: "Rounds icon buttons and document icon tiles.", context: "styleLab.hint" }),
		targets: ["iconContainer"],
	},
	focusRing: {
		hint: msg({ message: "Changes the outline shown when you tab to a control.", context: "styleLab.hint" }),
		targets: ["focus"],
	},
	motion: {
		hint: msg({
			message: "Hover over or choose a card to try its motion on the page.",
			context: "styleLab.hint",
		}),
		targets: ["motion"],
	},
} as const satisfies Record<LabSetting, { hint: MessageDescriptor; targets: readonly (keyof typeof parts)[] }>;

export function targetSelector(name: LabSetting) {
	return controlTargets[name].targets.map((part) => parts[part]).join(", ");
}
