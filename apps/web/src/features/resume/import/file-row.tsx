import type { ReactNode } from "react";
import { Plural } from "@lingui/react/macro";
import { Icon } from "@reactive-resume/ui/components/icon";
import { cn } from "@reactive-resume/utils/style";

const formatSize = (bytes: number) => {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export function ImportFileRow({
	file,
	pageCount,
	dragging,
	actions,
}: {
	file: File;
	pageCount?: number | undefined;
	dragging?: boolean;
	actions?: ReactNode;
}) {
	return (
		<div
			className={cn(
				"flex min-w-0 items-center gap-3 rounded-lg border border-line p-3",
				dragging && "border-accent bg-accent-soft",
			)}
		>
			<Icon
				name={file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf") ? "file-pdf" : "file-text"}
				className="shrink-0 text-ink-2"
			/>
			<span className="grid min-w-0 flex-1">
				<span dir="auto" title={file.name} className="truncate type-body font-medium">
					{file.name}
				</span>
				<span className="flex flex-wrap items-baseline gap-x-2 type-metadata text-ink-3">
					<bdi dir="ltr" className="whitespace-nowrap">
						{formatSize(file.size)}
					</bdi>
					{pageCount !== undefined && (
						<span>
							<Plural value={pageCount} one="# page" other="# pages" />
						</span>
					)}
				</span>
			</span>
			{actions}
		</div>
	);
}
