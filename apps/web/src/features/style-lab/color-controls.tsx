import type { Selection } from "./selection";
import type { createTooltipHandle } from "@reactive-resume/ui/components/tooltip";
import type { CSSProperties } from "react";
import { useLingui } from "@lingui/react/macro";
import { memo, useCallback, useEffect, useId, useRef } from "react";
import { Alert, AlertDescription } from "@reactive-resume/ui/components/alert";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { TooltipTrigger } from "@reactive-resume/ui/components/tooltip";
import { accentPalette } from "./accent";
import { presetDefault } from "./choices";
import { GalleryAction } from "./gallery-action";
import { hueSwatches } from "./palettes";
import { useSelection } from "./selection";

export function useReadability() {
	const { t } = useLingui();
	return {
		easy: t({ message: "Easy to read", context: "styleLab" }),
		ok: t({ message: "OK", context: "styleLab" }),
		hard: t({ message: "Hard to read", context: "styleLab" }),
	};
}

function readability(color: string, dark: boolean): "easy" | "ok" | "hard" {
	const score = accentPalette(color, dark).readability;
	return score >= 7 ? "easy" : score >= 4.5 ? "ok" : "hard";
}

export function Swatch({ color, ink }: { color: string; ink?: string }) {
	return (
		<span
			aria-hidden="true"
			data-style-lab-swatch
			style={{ "--lab-swatch": color, "--lab-swatch-ink": ink } as CSSProperties}
		/>
	);
}

export function ReadabilityMeter({ color, dark }: { color: string; dark: boolean }) {
	const labels = useReadability();
	const result = readability(color, dark);
	return (
		<span data-style-lab-meter={result} className="inline-flex items-center gap-1 type-metadata">
			<Icon name={result === "easy" ? "check-circle" : result === "ok" ? "circle" : "warning"} size={14} />
			{labels[result]}
		</span>
	);
}

const arabicHues: Record<string, string> = {
	red: "أحمر",
	orange: "برتقالي",
	amber: "عنبري",
	lime: "ليموني",
	emerald: "زمردي",
	teal: "فيروزي",
	sky: "سماوي",
	blue: "أزرق",
	indigo: "نيلي",
	purple: "بنفسجي",
};
const swatchColors = Object.entries(hueSwatches).flatMap(([hue, colors]) =>
	colors.map((color, index) => ({ hue, color, index })),
);
const swatchRatings = [false, true].map((dark) =>
	swatchColors.map((entry) => ({
		...entry,
		fill: accentPalette(entry.color, dark).accent,
		ink: accentPalette(entry.color, dark).foreground,
		rating: readability(entry.color, dark),
	})),
);

type SwatchTooltip = ReturnType<typeof createTooltipHandle<string>>;

type SwatchOptionProps = {
	group: ColorControlProps["name"];
	color: string;
	fill: string;
	ink: string;
	name: string;
	onHover: (color?: string) => void;
	label: string;
	rating: ReturnType<typeof readability>;
	selected: boolean;
	onChange: ColorControlProps["onChange"];
	tooltip: SwatchTooltip;
};

const SwatchOption = memo(function SwatchOption({
	group,
	color,
	fill,
	ink,
	name,
	onHover,
	label,
	rating,
	selected,
	onChange,
	tooltip,
}: SwatchOptionProps) {
	return (
		<div
			data-style-lab-option-wrap
			onPointerEnter={(event) => {
				if (event.pointerType === "mouse" && event.buttons === 0) onHover(color);
			}}
			onPointerLeave={() => onHover()}
		>
			<TooltipTrigger
				handle={tooltip}
				payload={`${color} · ${label}`}
				type="button"
				data-style-lab-swatch-button
				aria-label={`${name}, ${label}`}
				aria-pressed={selected}
				onClick={() => onChange(color, true)}
			>
				<Swatch color={fill} ink={ink} />
				<span aria-hidden="true" data-style-lab-meter-mark={rating} />
			</TooltipTrigger>
			<GalleryAction group={group} value={color} />
		</div>
	);
});

type ColorControlProps = {
	name: "customAccent" | "customSecondary";
	label: string;
	selection: Selection;
	value: string | undefined;
	fallback: string;
	dark: boolean;
	exact: boolean;
	describedBy: string;
	onChange: (value: string | undefined, swatch?: boolean) => void;
	onExact: (name: ColorControlProps["name"], value: boolean) => void;
	onPreview: (name: ColorControlProps["name"], value: string) => void;
	onCommit: () => void;
	onHover: (name: ColorControlProps["name"], color?: string) => void;
	tooltip: SwatchTooltip;
};

type ColorPickerProps = Pick<
	ColorControlProps,
	"name" | "selection" | "fallback" | "describedBy" | "onPreview" | "onCommit"
> & {
	id: string;
};

const ColorPicker = memo(function ColorPicker({
	name,
	selection,
	fallback,
	describedBy,
	onPreview,
	onCommit,
	id,
}: ColorPickerProps) {
	const picker = useRef<HTMLInputElement>(null);
	const selected = useSelection(selection, name);
	useEffect(() => {
		if (picker.current) picker.current.value = selected.value ?? fallback;
	}, [fallback, selected]);
	useEffect(() => {
		const input = picker.current;
		input?.addEventListener("change", onCommit);
		return () => input?.removeEventListener("change", onCommit);
	}, [onCommit]);
	return (
		<Input
			id={id}
			type="color"
			name={name}
			aria-describedby={describedBy}
			ref={picker}
			defaultValue={selected.value ?? fallback}
			onInput={(event) => onPreview(name, event.currentTarget.value)}
			onBlur={onCommit}
		/>
	);
});

export const ColorControl = memo(function ColorControl({
	name,
	label,
	selection,
	value,
	fallback,
	dark,
	exact,
	describedBy,
	onChange,
	onExact,
	onPreview,
	onCommit,
	onHover,
	tooltip,
}: ColorControlProps) {
	const { t, i18n } = useLingui();
	const id = useId();
	const labels = useReadability();
	const swatches = swatchRatings[dark ? 1 : 0] ?? [];
	const adjusted = value ? accentPalette(value, dark) : undefined;
	const hoverSwatch = useCallback((color?: string) => onHover(name, color), [onHover, name]);
	return (
		<div className="grid gap-2">
			<label id={`${id}-label`} className="type-label font-semibold" htmlFor={id}>
				{label}
			</label>
			<div className="flex flex-wrap items-center gap-2">
				<ColorPicker
					id={id}
					name={name}
					selection={selection}
					fallback={fallback}
					describedBy={describedBy}
					onPreview={onPreview}
					onCommit={onCommit}
				/>
				<ReadabilityMeter color={value ?? accentPalette(fallback, dark).accent} dark={dark} />
				<Button size="sm" variant="quiet" disabled={!value} onClick={() => onChange(undefined)}>
					{i18n._(presetDefault)}
				</Button>
			</div>
			{value && adjusted?.adjusted && (
				<Alert variant="warn" data-style-lab-color-warning role="status">
					<Icon name="warning" />
					<AlertDescription>
						<div className="grid gap-2">
							<p>
								{dark
									? t({
											message:
												"This color is hard to read on this background. We use a slightly lighter shade so text stays clear.",
											context: "styleLab",
										})
									: t({
											message:
												"This color is hard to read on this background. We use a slightly darker shade so text stays clear.",
											context: "styleLab",
										})}
							</p>
							<div className="flex flex-wrap gap-2">
								<span className="inline-flex items-center gap-1">
									<Swatch color={value} />
									{t({ message: "Your color", context: "styleLab" })}
								</span>
								<span className="inline-flex items-center gap-1">
									<Swatch color={adjusted.accent} />
									{t({ message: "Used color", context: "styleLab" })}
								</span>
							</div>
							<div className="grid gap-1">
								<Button size="sm" variant="secondary" onClick={() => onChange(adjusted.accent)}>
									{t({ message: "Use the clear version", context: "styleLab" })}
								</Button>
								<Button size="sm" variant="quiet" aria-pressed={exact} onClick={() => onExact(name, !exact)}>
									{t({ message: "Show my exact color (preview only)", context: "styleLab" })}
								</Button>
							</div>
						</div>
					</AlertDescription>
				</Alert>
			)}
			<div data-style-lab-swatches role="group" aria-labelledby={`${id}-label`}>
				{swatches.map(({ color, fill, ink, rating, hue, index }) => (
					<SwatchOption
						key={color}
						group={name}
						color={color}
						fill={fill}
						ink={ink}
						name={`${i18n.locale === "ar-SA" ? arabicHues[hue] : hue} ${index + 1}`}
						onHover={hoverSwatch}
						label={labels[rating]}
						rating={rating}
						selected={value === color}
						onChange={onChange}
						tooltip={tooltip}
					/>
				))}
			</div>
			<p className="flex flex-wrap gap-2 type-metadata text-ink-2">
				{Object.entries(labels).map(([rating, text]) => (
					<span key={rating} className="inline-flex items-center gap-1">
						<span aria-hidden="true" data-style-lab-meter-mark={rating} />
						{text}
					</span>
				))}
			</p>
		</div>
	);
});
