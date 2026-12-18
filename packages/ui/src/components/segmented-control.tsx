import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Children, isValidElement, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@reactive-resume/utils/style";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

/**
 * A small set of options (2–4) as segments on a sunken track; the chosen one is raised. It's a
 * radio group, so arrow keys move between options. Use `Tabs` instead when segments switch panels.
 */
type SegmentedControlProps = RadioGroup.Props & {
	size?: "default" | "toolbar";
	/** `accent` fills the chosen segment with the accent color, for choices that drive a visible example. */
	variant?: "default" | "accent";
	"data-wrap"?: boolean;
	fit?: "adaptive";
};

const itemSelector = '[data-slot="segmented-control-item"]';
const labelSelector = '[data-slot="segmented-control-label"]';

function observeAdaptiveFit(element: HTMLDivElement) {
	let items: HTMLElement[] = [];
	let labels: HTMLElement[] = [];
	const measure = () => {
		const width = element.clientWidth;
		const first = items[0];
		if (!width || !first) return;
		const group = getComputedStyle(element);
		const item = getComputedStyle(first);
		const inlinePadding = (style: CSSStyleDeclaration) =>
			Number.parseFloat(style.paddingInlineStart) + Number.parseFloat(style.paddingInlineEnd);
		const labelWidth = Math.max(...labels.map((label) => label.getBoundingClientRect().width));
		const itemEdges =
			inlinePadding(item) +
			Number.parseFloat(item.borderInlineStartWidth) +
			Number.parseFloat(item.borderInlineEndWidth);
		const required = items.length * (labelWidth + itemEdges) + (items.length - 1) * Number.parseFloat(group.columnGap);
		const layout = required <= width - inlinePadding(group) ? "segments" : "cards";
		if (element.dataset.fitLayout !== layout) element.dataset.fitLayout = layout;
	};
	const resize = new ResizeObserver(measure);
	const observe = () => {
		items = [...element.querySelectorAll<HTMLElement>(itemSelector)];
		labels = [...element.querySelectorAll<HTMLElement>(labelSelector)];
		resize.disconnect();
		resize.observe(element);
		for (const label of labels) resize.observe(label);
	};
	const children = new MutationObserver(observe);
	children.observe(element, { childList: true });
	observe();
	return () => {
		resize.disconnect();
		children.disconnect();
		delete element.dataset.fitLayout;
	};
}

function SegmentedControl({ className, size = "default", variant = "default", fit, ...props }: SegmentedControlProps) {
	const ref = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		if (fit === "adaptive" && ref.current) return observeAdaptiveFit(ref.current);
	}, [fit]);
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element || fit === "adaptive") return;
		const measure = () => {
			element.removeAttribute("data-icon-only");
			const items = [...element.querySelectorAll<HTMLElement>('[data-slot="segmented-control-item"]')];
			const allHaveIcons =
				items.length > 0 && items.every((item) => item.querySelector('[data-slot="segmented-control-icon"]'));
			const widest = items.reduce((width, item) => {
				const label = item.querySelector<HTMLElement>('[data-slot="segmented-control-label"]');
				const style = getComputedStyle(item);
				return Math.max(
					width,
					(label?.scrollWidth ?? 0) +
						Number.parseFloat(style.paddingInlineStart || "0") +
						Number.parseFloat(style.paddingInlineEnd || "0"),
				);
			}, 0);
			// Equal columns each reserve the widest complete icon/label and both inline paddings.
			const required = widest * items.length;
			const style = getComputedStyle(element);
			const available =
				element.clientWidth -
				Number.parseFloat(style.paddingInlineStart || "0") -
				Number.parseFloat(style.paddingInlineEnd || "0") -
				(items.length - 1) * Number.parseFloat(style.columnGap || "0");
			if (allHaveIcons && available > 0 && required > available) element.setAttribute("data-icon-only", "true");
		};
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		for (const label of element.querySelectorAll('[data-slot="segmented-control-label"]')) observer.observe(label);
		measure();
		void document.fonts?.ready.then(measure);
		return () => observer.disconnect();
	}, [fit, props.children]);
	return (
		<RadioGroup
			ref={ref}
			data-slot="segmented-control"
			data-style-part="control-height"
			data-size={size}
			data-variant={variant}
			data-fit={fit}
			className={cn(
				"inline-grid min-h-(--control-height-sm) max-w-full auto-cols-fr grid-flow-col items-stretch gap-0.5 rounded-md bg-(--segment-track) p-1 inset-shadow-(--segment-track-line) data-[wrap=true]:grid-flow-row pointer-coarse:min-h-(--control-height-lg)",
				size === "toolbar" && "min-h-(--control-height)",
				className,
			)}
			{...props}
		/>
	);
}

function SegmentedControlItem({
	className,
	children,
	labelOverflow = "visible",
	showLabelTooltip = true,
	...props
}: Radio.Root.Props & { labelOverflow?: "truncate" | "visible"; showLabelTooltip?: boolean }) {
	const ref = useRef<HTMLSpanElement>(null);
	const [label, setLabel] = useState("");
	const icon = Children.toArray(children).find(
		(child) => isValidElement<{ name?: string }>(child) && typeof child.props.name === "string",
	);
	useLayoutEffect(() => {
		setLabel(ref.current?.textContent ?? "");
	}, [children]);
	return (
		<Tooltip disabled={!showLabelTooltip}>
			<TooltipTrigger
				render={
					<Radio.Root
						data-slot="segmented-control-item"
						data-style-part="segment"
						aria-label={props["aria-label"] ?? (label || undefined)}
						title={props.title ?? (showLabelTooltip && label ? label : undefined)}
						className={cn(
							"touch-target relative inline-flex min-h-[calc(1lh+var(--space-8))] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-sm px-3 type-label whitespace-nowrap text-ink-2 transition-[background-color,color,box-shadow] duration-quick not-data-checked:hover:text-ink pointer-coarse:min-h-0 pointer-coarse:min-w-0 data-checked:bg-(--segment-selection-bg) data-checked:text-(--segment-selection-ink) data-checked:shadow-(--segment-selection-shadow) in-data-[variant=accent]:data-checked:bg-accent in-data-[variant=accent]:data-checked:text-on-accent data-disabled:pointer-events-none data-disabled:text-ink-3",
							className,
						)}
						{...props}
					/>
				}
			>
				<span
					ref={ref}
					data-slot="segmented-control-label"
					data-overflow={labelOverflow}
					className={cn(
						"inline-flex min-w-0 items-center justify-center gap-1.5 text-center [&>svg]:shrink-0",
						icon ? "shrink-0 whitespace-nowrap" : "whitespace-normal",
					)}
				>
					{children}
				</span>
				{icon && (
					<span data-slot="segmented-control-icon" aria-hidden="true" className="hidden">
						{icon}
					</span>
				)}
			</TooltipTrigger>
			<TooltipContent>{props["aria-label"] ?? label}</TooltipContent>
		</Tooltip>
	);
}

export { SegmentedControl, SegmentedControlItem };
