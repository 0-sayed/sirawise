import type * as React from "react";
import { useDirection } from "@base-ui/react/direction-provider";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "@reactive-resume/utils/style";
import { controlHeights } from "./control-size";
import { fieldDirectionProps } from "./field-direction";

/** Shared field surface for inputs, textareas and native selects. */
const inputSurfaceClassName =
	"field-direction w-full min-w-0 rounded-md border border-line-2 bg-raised text-ink shadow-e1 transition-colors duration-quick placeholder:text-ink-3 focus:border-accent disabled:cursor-not-allowed disabled:bg-sunken disabled:text-ink-3 aria-invalid:border-danger";

const inputBaseClassName = cn(inputSurfaceClassName, "type-input");

type InputProps = Omit<React.ComponentProps<"input">, "size"> & {
	size?: number | "default" | "sm" | "toolbar" | "lg" | undefined;
	variant?: "default" | "group";
};

function Input({ className, type, size, variant = "default", ...props }: InputProps) {
	const direction = useDirection();
	return (
		<InputPrimitive
			type={type}
			size={typeof size === "number" ? size : undefined}
			data-slot="input"
			data-style-part={variant === "default" ? "field control-height shadow" : undefined}
			data-size={typeof size === "string" ? size : "default"}
			className={cn(
				inputBaseClassName,
				"px-3 file:inline-flex file:h-6 file:border-0 file:bg-transparent file:font-medium file:text-ink",
				controlHeights[typeof size === "string" ? size : "default"],
				size === "lg" && "px-4",
				variant === "group" &&
					"h-full flex-1 rounded-none border-0 bg-transparent shadow-none focus-visible:outline-none disabled:bg-transparent pointer-coarse:h-full pointer-coarse:min-h-0",
				className,
			)}
			{...props}
			{...fieldDirectionProps({ ...props, type, interfaceDirection: direction })}
		/>
	);
}

export { Input, inputBaseClassName, inputSurfaceClassName, fieldDirectionProps };
