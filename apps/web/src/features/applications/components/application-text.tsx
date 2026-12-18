import type { ComponentPropsWithoutRef } from "react";
import { Trans } from "@lingui/react/macro";
import { cn } from "@reactive-resume/utils/style";

export function ApplicationText({
	as: Element = "span",
	className,
	...props
}: Omit<ComponentPropsWithoutRef<"span">, "dir"> & { as?: "span" | "bdi" | "strong" | "p" }) {
	return <Element {...props} dir="auto" className={className} />;
}

export function ApplicationTextLine({
	value,
	detail,
	truncate,
	className,
}: {
	value: string;
	detail?: string | null;
	truncate?: boolean;
	className?: string;
}) {
	const textClass = truncate ? "truncate" : "wrap-anywhere";
	return (
		<span className={cn("flex min-w-0 items-baseline gap-1", className)}>
			<ApplicationText title={truncate ? value : undefined} className={textClass}>
				{value}
			</ApplicationText>
			{detail && (
				<>
					<span aria-hidden="true">·</span>
					<ApplicationText title={truncate ? detail : undefined} className={textClass}>
						{detail}
					</ApplicationText>
				</>
			)}
		</span>
	);
}

export function ApplicationDeletionDetails({ role, company }: { role: string; company: string }) {
	return (
		<span className="grid gap-2">
			<bdi dir="auto" className="font-semibold wrap-anywhere">
				{role}
			</bdi>
			{company && (
				<bdi dir="auto" className="wrap-anywhere">
					{company}
				</bdi>
			)}
			<Trans>The application and its timeline will be permanently deleted. This can’t be undone.</Trans>
		</span>
	);
}
