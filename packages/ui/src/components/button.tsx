import type { VariantProps } from "class-variance-authority";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import { Spinner } from "@reactive-resume/ui/components/spinner";
import { cn } from "@reactive-resume/utils/style";
import { controlHeights } from "./control-size";

const buttonStyles = cva(
	"group/button touch-target relative inline-flex max-w-full shrink-0 items-center justify-center gap-2 border border-transparent type-button whitespace-normal transition-[background-color,border-color,color,filter,scale] duration-quick ease-enter select-none disabled:pointer-events-none aria-busy:cursor-progress pointer-coarse:min-h-12 pointer-coarse:min-w-12 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			boundary: { defined: "", subtle: "" },
			disclosure: {
				hover: "group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0",
			},
			variant: {
				"sidebar-toggle": "border-0 text-on-brand hover:text-on-brand",
				control:
					"border-line-1 bg-raised text-ink hover:bg-sunken active:bg-press disabled:text-ink-3 aria-expanded:bg-sunken",
				primary:
					"app-primary-action bg-accent text-on-accent hover:bg-accent-hover disabled:border-(--button-disabled-line) disabled:bg-(--button-disabled-bg) disabled:text-(--button-disabled-ink)",
				secondary:
					"bg-surface text-ink hover:bg-hover active:bg-press disabled:border-[color:var(--style-disabled-line,var(--line))] disabled:bg-(--button-disabled-bg) disabled:text-(--button-disabled-ink) aria-expanded:bg-hover",
				utility:
					"border-[color:var(--style-utility-line,var(--line))] bg-[var(--style-utility-bg,var(--surface))] text-ink hover:bg-hover active:bg-press disabled:bg-(--button-disabled-bg) disabled:text-(--button-disabled-ink) aria-expanded:bg-[var(--style-utility-expanded-bg,var(--hover))]",
				"secondary-accent":
					"border-line-1 bg-accent-soft text-accent-text hover:bg-secondary-hover active:bg-secondary-hover disabled:border-line disabled:bg-sunken disabled:text-ink-3 aria-expanded:bg-secondary-hover",
				quiet: "text-ink-2 hover:bg-hover hover:text-ink focus-visible:bg-hover active:bg-press disabled:text-ink-3",
				ghost: "text-ink hover:bg-hover active:bg-press disabled:text-ink-3 aria-expanded:bg-hover",
				"danger-soft":
					"bg-danger-soft text-danger-text hover:bg-danger-soft hover:underline active:bg-danger-soft disabled:bg-sunken disabled:text-ink-3",
				danger:
					"bg-danger text-on-danger hover:brightness-[0.92] disabled:border-(--button-disabled-danger-line) disabled:bg-(--button-disabled-danger-bg) disabled:text-(--button-disabled-ink)",
				"metadata-link": "h-auto! border-0 px-0! type-metadata text-ink-3 underline-offset-4 hover:underline",
				link: "h-auto! border-0 px-0! type-label text-accent-text underline-offset-4 hover:underline",
			},
			size: {
				"document-switcher": "h-auto min-h-0 min-w-0 rounded-md px-2 py-0 pointer-coarse:min-h-0",
				compact: `${controlHeights.default} rounded-md px-2 py-0`,
				"editor-step": `${controlHeights.default} rounded-md px-1.5 type-metadata whitespace-nowrap`,
				"mobile-nav": "h-auto min-h-16 flex-col justify-start gap-0.5 rounded-md px-0 py-2 type-mobile-nav",
				"sidebar-account": "h-auto min-h-18 rounded-lg px-3 py-2",
				"sidebar-account-icon": "h-18 w-11 rounded-lg p-0",
				"sidebar-toggle": "size-10 rounded-full p-2 pointer-coarse:min-h-10 pointer-coarse:min-w-10",
				default: `${controlHeights.default} rounded-md px-3 py-0`,
				sm: `${controlHeights.sm} gap-1.5 rounded-md px-3`,
				lg: `${controlHeights.lg} rounded-md px-4 py-0`,
				"link-touch": "min-h-12 min-w-11 rounded-md px-0 py-0",
				"link-compact": "rounded-md px-0 py-0 type-metadata",
				"calendar-chip":
					"h-auto min-h-5 min-w-0 gap-1 rounded-sm px-1.5 py-0 text-start type-metadata leading-(--space-20)",
				"calendar-date":
					"min-h-11 min-w-0 flex-col gap-0 rounded-md px-1 py-1 pointer-coarse:min-h-11 pointer-coarse:min-w-0",
				chip: "h-auto min-h-7 rounded-full px-3 py-0 wrap-anywhere",
				"family-chips":
					"h-9 min-w-0 gap-1 rounded-md px-0 py-0 whitespace-nowrap pointer-coarse:min-h-11 [&_svg]:size-3",
				row: "h-auto min-h-11 rounded-md px-3 py-2",
				"diagram-node": "h-auto min-h-24 justify-start rounded-xl p-3 text-start",
				icon: "size-9 rounded-md",
				"icon-sm": "size-8 rounded-md",
				"icon-compact": "size-8 rounded-md",
				"icon-xs": "size-7 rounded-md",
				"icon-chip": "size-6 rounded-md pointer-coarse:size-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
				"icon-lg": "size-11 rounded-md",
				language: "h-12 w-13 rounded-md px-0 py-0 lg:h-11 lg:w-auto lg:px-3",
				"language-compact": "h-12 min-w-13 rounded-md px-1 py-0 whitespace-nowrap lg:h-11",
				toolbar: `${controlHeights.toolbar} rounded-md px-3 py-0 whitespace-nowrap`,
				"toolbar-icon": "size-11 rounded-md",
				header: "h-12 rounded-md px-3 py-0 whitespace-nowrap lg:h-11",
				"header-adaptive": "h-12 rounded-md px-3 py-0 whitespace-nowrap max-sm:w-12 max-sm:px-0 lg:h-11",
				"header-narrow": `${controlHeights.default} rounded-md px-2 py-0 whitespace-nowrap narrow:size-12 narrow:px-0`,
				"header-icon": "size-12 rounded-md lg:size-11",
			},
		},
		compoundVariants: [
			{ variant: "secondary", boundary: "defined", className: "border-line-2" },
			{ variant: "secondary", boundary: "subtle", className: "border-line" },
			// Compact visuals keep the shared 44px pseudo hit area instead of inflating their rows on touch.
			{ size: ["chip", "icon-compact"], className: "pointer-coarse:min-h-0 pointer-coarse:min-w-0" },
			{ variant: "link", className: "min-h-0 py-0 pointer-coarse:min-h-0" },
			{ variant: "link", size: "link-touch", className: "min-h-12 pointer-coarse:min-h-12" },
			{
				variant: "quiet",
				size: "chip",
				className: "border-transparent bg-chrome type-metadata text-ink-2",
			},
			{ variant: "ghost", size: "default", className: "px-3" },
			// Press feedback; a text link doesn't press, and a loading button blocks activation.
			{
				variant: ["primary", "secondary", "utility", "secondary-accent", "ghost", "danger"],
				className: "not-aria-busy:active:scale-[0.97]",
			},
		],
		defaultVariants: {
			boundary: "defined",
			variant: "primary",
			size: "default",
		},
	},
);

/** Merge conflicting utilities for anchors and other consumers as well as Button itself. */
function buttonVariants(props?: Parameters<typeof buttonStyles>[0]) {
	return cn(buttonStyles(props));
}

type ButtonProps = ButtonPrimitive.Props &
	VariantProps<typeof buttonVariants> & {
		/** Shows a spinner and blocks activation. Pair it with a present-participle label ("Preparing…"). */
		loading?: boolean;
		"data-style-part"?: string;
	};

function Button({
	className,
	type = "button",
	variant = "primary",
	size = "default",
	boundary,
	disclosure,
	loading = false,
	"data-style-part": stylePart,
	onClick,
	children,
	...props
}: ButtonProps) {
	return (
		<ButtonPrimitive
			data-slot="button"
			data-style-part={cn(
				"button",
				variant === "primary" && "primary accent",
				(variant === "secondary-accent" || variant === "link") && "accent",
				(variant === "secondary" || variant === "control" || variant === "utility") && "border",
				variant === "danger" && "status",
				(size === "default" ||
					size === "sm" ||
					size === "lg" ||
					size === "toolbar" ||
					size === "compact" ||
					size === "editor-step") &&
					"control-height",
				stylePart,
			)}
			data-variant={variant}
			data-size={size}
			type={type}
			aria-busy={loading || undefined}
			className={cn(buttonVariants({ variant, size, boundary, disclosure, className }))}
			onClick={loading ? (event) => event.preventDefault() : onClick}
			{...props}
		>
			{loading && <Spinner decorative />}
			{children}
		</ButtonPrimitive>
	);
}

export { Button, type ButtonProps, buttonVariants };
