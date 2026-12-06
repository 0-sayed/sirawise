import type { LabSetting, RangeSetting, StylePreferences } from "./choices";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { choices, isRangeSetting, ranges } from "./choices";
import { Swatch } from "./color-controls";
import { choiceLabel, fontNameStyle } from "./specimen";

const rangeNames = {
	baseSize: ["Smaller text", "Standard text", "Larger text"],
	lineHeight: ["Close lines", "Standard line spacing", "More space between lines"],
	latinTracking: ["Tight letters", "Standard letter spacing", "Spaced letters"],
	sidebarWidth: ["Narrow sidebar", "Standard sidebar", "Wide sidebar"],
	pageWidth: ["Narrow page", "Standard page", "Wide page"],
	controlHeight: ["Short controls", "Standard controls", "Tall controls"],
	radius: ["Sharp", "Medium", "Round"],
	shadow: ["Light shadow", "Medium shadow", "Deep shadow"],
	borderStrength: ["Light border", "Medium border", "Strong border"],
} as const satisfies Record<RangeSetting, readonly string[]>;

const rangeLabels = {
	"Smaller text": msg({ message: "Smaller text", context: "styleLab.summary" }),
	"Standard text": msg({ message: "Standard text", context: "styleLab.summary" }),
	"Larger text": msg({ message: "Larger text", context: "styleLab.summary" }),
	"Close lines": msg({ message: "Close lines", context: "styleLab.summary" }),
	"Standard line spacing": msg({ message: "Standard line spacing", context: "styleLab.summary" }),
	"More space between lines": msg({ message: "More space between lines", context: "styleLab.summary" }),
	"Tight letters": msg({ message: "Tight letters", context: "styleLab.summary" }),
	"Standard letter spacing": msg({ message: "Standard letter spacing", context: "styleLab.summary" }),
	"Spaced letters": msg({ message: "Spaced letters", context: "styleLab.summary" }),
	"Narrow sidebar": msg({ message: "Narrow sidebar", context: "styleLab.summary" }),
	"Standard sidebar": msg({ message: "Standard sidebar", context: "styleLab.summary" }),
	"Wide sidebar": msg({ message: "Wide sidebar", context: "styleLab.summary" }),
	"Narrow page": msg({ message: "Narrow page", context: "styleLab.summary" }),
	"Standard page": msg({ message: "Standard page", context: "styleLab.summary" }),
	"Wide page": msg({ message: "Wide page", context: "styleLab.summary" }),
	"Short controls": msg({ message: "Short controls", context: "styleLab.summary" }),
	"Standard controls": msg({ message: "Standard controls", context: "styleLab.summary" }),
	"Tall controls": msg({ message: "Tall controls", context: "styleLab.summary" }),
	Sharp: choices.corners.sharp,
	Medium: choices.corners.medium,
	Round: choices.corners.round,
	"Light shadow": msg({ message: "Light shadow", context: "styleLab.summary" }),
	"Medium shadow": msg({ message: "Medium shadow", context: "styleLab.summary" }),
	"Deep shadow": msg({ message: "Deep shadow", context: "styleLab.summary" }),
	"Light border": msg({ message: "Light border", context: "styleLab.summary" }),
	"Medium border": msg({ message: "Medium border", context: "styleLab.summary" }),
	"Strong border": msg({ message: "Strong border", context: "styleLab.summary" }),
};

export function rangeSummary(name: RangeSetting, value: number) {
	const { min, max } = ranges[name];
	const fraction = (value - min) / (max - min);
	return rangeLabels[rangeNames[name][fraction < 0.34 ? 0 : fraction < 0.67 ? 1 : 2]];
}

function colorName(color: string) {
	const [r, g, b] = [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16)) as [
		number,
		number,
		number,
	];
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	if (max - min < 22) return msg({ message: "Gray", context: "styleLab.color" });
	if (r === max) {
		if (b > g * 1.1) return msg({ message: "Pink or purple", context: "styleLab.color" });
		if (g > (r + b) / 2) return msg({ message: "Yellow", context: "styleLab.color" });
		if (g > b * 1.2 && g > r / 3) return msg({ message: "Orange or brown", context: "styleLab.color" });
		return msg({ message: "Red", context: "styleLab.color" });
	}
	if (g === max)
		return b > r * 1.3
			? msg({ message: "Teal", context: "styleLab.color" })
			: msg({ message: "Green", context: "styleLab.color" });
	return r > g * 1.2
		? msg({ message: "Purple", context: "styleLab.color" })
		: msg({ message: "Blue", context: "styleLab.color" });
}

export function StyleValueSummary({
	name,
	value,
	look,
	color,
}: {
	name: LabSetting;
	value: string | number;
	look: StylePreferences;
	color?: string | undefined;
}) {
	const { i18n } = useLingui();
	if (isRangeSetting(name))
		return <span title={value + ranges[name].unit}>{i18n._(rangeSummary(name, Number(value)))}</span>;
	const swatch = name === "customAccent" || name === "customSecondary" ? String(value) : color;
	const description =
		name === "customAccent" || name === "customSecondary" ? colorName(String(value)) : choiceLabel(name, String(value));
	if (!description) return null;
	if (swatch)
		return (
			<span className="inline-flex items-center gap-1" title={swatch}>
				<Swatch color={swatch} />
				{i18n._(description)}
			</span>
		);
	if (name === "font" || name === "headingFont")
		return (
			<span style={fontNameStyle(name === "headingFont" ? { ...look, font: look.headingFont } : look)}>
				{i18n._(description)} <bdi lang="en">Aa</bdi>
			</span>
		);
	return i18n._(description);
}
