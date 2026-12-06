import type { LabSetting, StylePreferences } from "./choices";
import type { CSSProperties, ReactNode } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { memo, useEffect, useRef } from "react";
import { brandMarkSources } from "@reactive-resume/ui/components/brand-icon";
import { Icon } from "@reactive-resume/ui/components/icon";
import { accentPalette, colorReadability } from "./accent";
import { choices, defaults, isRangeSetting, ranges } from "./choices";
import { ComponentSpecimen, componentSpecimens } from "./component-specimen";
import { styleFontFamilies } from "./fonts";
import { accentSwatches, neutralColors, palettes, secondaryColors } from "./palettes";

type SpecimenName = LabSetting | "typeScale" | "fontPair" | "reading";

const pictures: Partial<Record<SpecimenName, string>> = {
	preset: "workspace",
	appearance: "workspace",
	palette: "workspace",
	brandCoverage: "workspace",
	neutralTone: "neutral",
	pageTint: "workspace",
	contrast: "contrast",
	header: "workspace",
	headerHeight: "workspace",
	sidebar: "workspace",
	sidebarWidth: "workspace",
	sidebarLabels: "workspace",
	sidebarHighlight: "workspace",
	pageWidth: "workspace",
	editorBackdrop: "workspace",
	logoSize: "logo",
	density: "rows",
	rows: "rows",
	applicationSpacing: "rows",
	applicationRows: "rows",
	font: "font",
	headingFont: "font",
	fontPair: "font",
	headingWeight: "font",
	titleScale: "type",
	textSize: "type",
	typeScale: "type",
	baseSize: "type",
	lineHeight: "type",
	arabicLeading: "type",
	latinTracking: "type",
	accent: "action",
	customAccent: "action",
	primary: "action",
	controlHeight: "action",
	secondaryAccent: "tag",
	customSecondary: "tag",
	tag: "tag",
	statusColors: "tag",
	selection: "tabs",
	fieldAppearance: "field",
	searchField: "field",
	focusRing: "field",
	iconSet: "icon",
	iconWeight: "icon",
	iconShape: "icon",
	avatarShape: "avatar",
	motion: "motion",
};

const words = {
	action: msg({ message: "Open", context: "styleLab.specimen" }),
	tag: msg({ message: "Ready", context: "styleLab.preview" }),
	field: msg({ message: "CV name", context: "styleLab.specimen" }),
	lineOne: msg({ message: "My experience", context: "styleLab.specimen" }),
	lineTwo: msg({ message: "Design and research", context: "styleLab.specimen" }),
} as const;

const arabicFontSample = "سيرتي المهنية";
const englishFontSample = "My résumé";
const fontStack = (family?: string) => (family ? `"${family}", var(--font-ui-base)` : "var(--font-ui-base)");

export function fontNameStyle(look: StylePreferences): CSSProperties {
	return { fontFamily: fontStack(styleFontFamilies(look).body) };
}

type SpecimenProps = {
	name: SpecimenName;
	value: string | number | undefined;
	dark?: boolean;
	look?: StylePreferences;
	font?: StylePreferences["font"];
	headingFont?: StylePreferences["headingFont"];
	preset?: StylePreferences["preset"];
	palette?: StylePreferences["palette"] | undefined;
};

function MotionSpecimen() {
	const track = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const element = track.current;
		if (!element) return;
		const observer = new IntersectionObserver(([entry]) =>
			element.toggleAttribute("data-playing", entry?.isIntersecting && entry.intersectionRatio > 0),
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return (
		<span ref={track} data-style-specimen-motion>
			<i />
		</span>
	);
}

function IconSpecimen({ value }: { value: string | number | undefined }) {
	if (value === "preset" || value === "hugeicons") return <Icon name="file-text" original />;
	const weight = value === "thin" ? 1 : value === "light" ? 1.5 : value === "bold" ? 3 : 2;
	return (
		<svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none">
			<g stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round">
				<path
					d="M14 3H6v18h12V7l-4-4Z"
					fill={value === "fill" || value === "duotone" ? "currentColor" : "none"}
					fillOpacity={value === "duotone" ? 0.2 : 1}
				/>
				<path d="M14 3v5h4m-9 5h6m-6 4h6" stroke={value === "fill" ? "var(--surface)" : undefined} />
			</g>
		</svg>
	);
}

export const StyleSpecimen = memo(function StyleSpecimen({
	name,
	value,
	dark,
	look: provided,
	font,
	headingFont,
	preset,
	palette = "preset",
}: SpecimenProps) {
	const look =
		provided ??
		(font || headingFont || preset
			? { ...defaults, font: font ?? "preset", headingFont: headingFont ?? "preset", preset: preset ?? "current" }
			: undefined);
	const { i18n } = useLingui();
	const picture =
		name === "reading"
			? "reading"
			: componentSpecimens.has(name as LabSetting)
				? "component"
				: (pictures[name] ?? "edge");
	const suffix = name.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
	const variables: Record<string, string> = {};
	let attributes: Record<string, string> = {};
	if (isRangeSetting(name) && typeof value === "number") {
		variables[`--lab-${suffix}`] = value + ranges[name].unit;
		attributes = { [`data-style-fine-${suffix}`]: "" };
	} else if (typeof value === "string" && value !== "preset" && value !== "current") {
		attributes = { [`data-style-${suffix}`]: value };
	}
	if (name === "preset" && look) {
		const mode = dark ? 1 : 0;
		const palette = look.palette === "preset" ? undefined : palettes[look.palette];
		const neutral = look.neutralTone === "preset" ? palette?.neutral : look.neutralTone;
		const accent =
			look.customAccent ?? (look.accent === "preset" ? palette?.accent[mode] : accentSwatches[look.accent]?.[mode]);
		if (accent) variables["--accent"] = accentPalette(accent, Boolean(dark)).accent;
		if (neutral) {
			const [background, , raised, chrome] = neutralColors(neutral, Boolean(dark));
			Object.assign(variables, {
				"--bg": background,
				"--raised": raised,
				"--chrome": chrome,
				"--app-sidebar-bg": raised,
			});
		}
	}

	if (name === "accent" || name === "secondaryAccent") {
		const colors = name === "accent" ? accentSwatches : secondaryColors;
		const color = colors[value as keyof typeof colors]?.[dark ? 1 : 0];
		if (color || value === "none") variables["--specimen-color"] = color ?? "var(--line)";
	}
	if (name === "neutralTone") {
		const tone = value === "preset" ? (palette === "preset" ? undefined : palettes[palette].neutral) : value;
		if (tone === "warm" || tone === "neutral" || tone === "cool") {
			const [background, surface, , , , , line, , ink, muted] = neutralColors(tone, Boolean(dark));
			Object.assign(variables, {
				"--specimen-page": background,
				"--specimen-surface": surface,
				"--specimen-line": line,
				"--specimen-ink": ink,
				"--specimen-muted": muted,
			});
		}
	}
	if (look && (picture === "font" || picture === "type")) {
		const fonts = styleFontFamilies(look);
		variables["--specimen-font"] = fontStack(
			name === "headingFont" || name === "headingWeight" ? fonts.heading : fonts.body,
		);
		variables["--specimen-heading-font"] = fontStack(fonts.heading);
	}
	if (name === "typeScale" && look?.baseSize && look.lineHeight) {
		variables["--specimen-size"] = look.baseSize + ranges.baseSize.unit;
		variables["--specimen-leading"] = String(look.lineHeight);
		attributes["data-style-title-scale"] = look.titleScale;
	}

	let content: ReactNode;
	switch (picture) {
		case "component":
			content = <ComponentSpecimen name={name as LabSetting} />;
			break;
		case "reading":
			content = (
				<span data-lab-reading-specimen={value}>
					<span>{i18n._(words.lineOne)}</span>
					<span>{i18n._(words.lineTwo)}</span>
				</span>
			);
			break;
		case "font":
			content = (
				<span data-style-specimen-font>
					<bdi lang="ar">{arabicFontSample}</bdi>
					<bdi lang="en">{englishFontSample}</bdi>
					{name === "fontPair" && look?.font !== look?.headingFont && (
						<span data-style-specimen-heading>
							<bdi lang="ar">{arabicFontSample}</bdi>
							<bdi lang="en">{englishFontSample}</bdi>
						</span>
					)}
				</span>
			);
			break;
		case "type":
			content = (
				<span data-style-specimen-type lang={name === "latinTracking" ? "en" : undefined}>
					<span>{name === "latinTracking" ? englishFontSample : i18n._(words.lineOne)}</span>
					<span>{name === "latinTracking" ? "Design and research" : i18n._(words.lineTwo)}</span>
				</span>
			);
			break;
		case "workspace":
			content = (
				<span data-style-specimen-workspace>
					<i />
					<i />
					<i>
						<b />
						<b />
					</i>
				</span>
			);
			break;
		case "neutral":
			content = (
				<span data-style-specimen-neutral>
					<span>{i18n._(words.action)}</span>
				</span>
			);
			break;
		case "contrast":
			content = (
				<span data-style-specimen-contrast>
					<span>{i18n._(words.action)}</span>
					<span>{i18n._(words.action)}</span>
				</span>
			);
			break;
		case "logo":
			content = (
				<span data-style-specimen-logo>
					<img src={brandMarkSources[dark ? "dark" : "light"]} alt="" decoding="async" />
				</span>
			);
			break;
		case "rows":
			content = (
				<span data-style-specimen-rows>
					<i />
					<i />
					<i />
				</span>
			);
			break;
		case "tabs":
			content = (
				<span data-style-specimen-tabs>
					<i />
					<i />
					<i />
				</span>
			);
			break;
		case "icon":
		case "avatar":
			content = (
				<span data-style-specimen-icon>
					{picture === "avatar" ? (
						i18n.locale === "ar-SA" ? (
							"س"
						) : (
							"S"
						)
					) : (
						<IconSpecimen value={name === "iconSet" ? value : "hugeicons"} />
					)}
				</span>
			);
			break;
		case "action":
		case "tag":
		case "field":
			content =
				name === "searchField" ? (
					<span data-style-specimen-control="search">
						<Icon name="magnifying-glass" original />
						<span aria-hidden="true" />
					</span>
				) : (
					<span data-style-specimen-control={picture}>{i18n._(words[picture])}</span>
				);
			break;
		case "motion":
			content = <MotionSpecimen />;
			break;
		default:
			content = (
				<span data-style-specimen-edge>
					<i />
				</span>
			);
	}
	return (
		<span
			{...attributes}
			data-style-lab-specimen={name}
			data-specimen-value={value}
			data-specimen-night={name === "appearance" ? value === "dark" || (value === "preset" && dark) : dark}
			data-style-lab-mode={picture === "component" ? (dark ? "dark" : "light") : undefined}
			className={picture === "component" && dark ? "dark" : undefined}
			inert
			aria-hidden="true"
			style={Object.keys(variables).length ? (variables as CSSProperties) : undefined}
		>
			{content}
		</span>
	);
});

export const PaletteSpecimen = memo(function PaletteSpecimen({
	palette,
	dark,
}: {
	palette: (typeof palettes)[keyof typeof palettes];
	dark: boolean;
}) {
	const mode = dark ? 1 : 0;
	return (
		<span aria-hidden="true" data-style-lab-palette-dots>
			{[palette.accent[mode], palette.secondary[mode], neutralColors(palette.neutral, dark)[3]].map((color, index) => (
				<i key={index === 0 ? "accent" : index === 1 ? "secondary" : "neutral"} style={{ backgroundColor: color }} />
			))}
		</span>
	);
});

export function paletteReadability(palette: (typeof palettes)[keyof typeof palettes], dark: boolean) {
	const primary = accentPalette(palette.accent[dark ? 1 : 0], dark);
	const ratio = colorReadability(primary.foreground, primary.accent);
	return ratio >= 7 ? "easy" : ratio >= 4.5 ? "ok" : "hard";
}

export function choiceLabel<Key extends keyof typeof choices>(name: Key, value: string) {
	return (choices[name] as Record<string, (typeof choices.font)["preset"]>)[value];
}
