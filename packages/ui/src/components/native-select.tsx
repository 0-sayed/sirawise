import type * as React from "react";
import { Icon } from "@reactive-resume/ui/components/icon";
import { inputBaseClassName } from "@reactive-resume/ui/components/input";
import { cn } from "@reactive-resume/utils/style";
import { controlHeights } from "./control-size";

/** The platform select, restyled like an input, with a 20px chevron at the end. */
type NativeSelectProps = Omit<React.ComponentProps<"select">, "size"> & {
	size?: number | keyof typeof controlHeights | undefined;
	fit?: "full" | "content";
	directionText?: string;
	wrappedLabel?: string | undefined;
};

function NativeSelect({
	className,
	children,
	size,
	fit = "full",
	directionText,
	wrappedLabel,
	...props
}: NativeSelectProps) {
	return (
		<div
			data-slot="native-select"
			dir={directionText === undefined ? undefined : "auto"}
			className={cn(
				"relative inline-flex max-w-full min-w-0",
				fit === "content" ? "w-fit shrink-0" : "w-full",
				wrappedLabel && "max-sm:grid",
			)}
		>
			{/* Give the select and its chevron one direction based on the selected label. */}
			{directionText !== undefined && <span hidden>{directionText}</span>}
			<select
				data-style-part="field control-height shadow"
				data-size={typeof size === "string" ? size : "default"}
				size={typeof size === "number" ? size : undefined}
				className={cn(
					inputBaseClassName,
					"cursor-pointer appearance-none ps-3 pe-9",
					controlHeights[typeof size === "string" ? size : "default"],
					fit === "content" && "w-auto max-w-full",
					wrappedLabel &&
						"max-sm:col-start-1 max-sm:row-start-1 max-sm:h-full max-sm:min-w-0 max-sm:text-transparent max-sm:[&_option]:text-ink",
					className,
				)}
				{...props}
			>
				{children}
			</select>
			{wrappedLabel && (
				<span
					aria-hidden
					dir="auto"
					className="pointer-events-none col-start-1 row-start-1 self-center py-2 ps-3 pe-9 type-input wrap-anywhere text-ink sm:hidden"
				>
					{wrappedLabel}
				</span>
			)}
			<Icon
				name="caret-down"
				className="pointer-events-none absolute inset-e-2.5 top-1/2 -translate-y-1/2 text-ink-3"
			/>
		</div>
	);
}

export { NativeSelect };
