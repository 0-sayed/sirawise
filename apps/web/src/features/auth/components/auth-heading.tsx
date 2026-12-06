import type { ComponentProps, ReactNode } from "react";
import { cn } from "@reactive-resume/utils/style";

type AuthHeadingProps = ComponentProps<"h1"> & {
	description?: ReactNode;
};

export function AuthHeading({ className, children, description, ...props }: AuthHeadingProps) {
	const heading = (
		<h1 className={cn("type-title-s wrap-anywhere lg:type-title", className)} {...props}>
			{children}
		</h1>
	);
	if (!description) return heading;

	return (
		<div className="grid gap-1">
			{heading}
			<p className="type-body wrap-anywhere text-ink-2">{description}</p>
		</div>
	);
}
