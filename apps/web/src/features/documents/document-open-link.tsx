import type { DocumentSummary } from "./filter";
import type { ComponentProps, ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useNewDocumentsStore } from "./new-documents";

export function DocumentOpenLink({
	document,
	className,
	children,
	label,
	onSelect,
	target,
	...anchorProps
}: { document: DocumentSummary } & {
	className?: string;
	children?: ReactNode;
	label?: string;
	/** While selecting, a click toggles the document instead of opening it. */
	onSelect?: (() => void) | undefined;
} & Omit<ComponentProps<"a">, "children" | "href">) {
	const markOpened = useNewDocumentsStore((state) => state.markOpened);
	if (document.trashedAt) return <span className={className}>{children}</span>;
	const onClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
		anchorProps.onClick?.(event);
		if (event.defaultPrevented) return;
		if (!onSelect) return markOpened(document.id);
		event.preventDefault();
		onSelect();
	};
	const common = {
		...anchorProps,
		...(target !== undefined ? { target } : {}),
		"aria-label": label ?? anchorProps["aria-label"],
		className,
		onClick,
	};

	return document.type === "resume" ? (
		<Link to="/builder/$resumeId" params={{ resumeId: document.id }} preload={false} {...common}>
			{children}
		</Link>
	) : (
		<Link to="/builder/letter/$coverLetterId" params={{ coverLetterId: document.id }} preload={false} {...common}>
			{children}
		</Link>
	);
}

export function useOpenDocument() {
	const navigate = useNavigate();
	return (document: DocumentSummary) => {
		useNewDocumentsStore.getState().markOpened(document.id);
		if (document.type === "letter") {
			void navigate({ to: "/builder/letter/$coverLetterId", params: { coverLetterId: document.id } });
			return;
		}
		void navigate({ to: "/builder/$resumeId", params: { resumeId: document.id } });
	};
}
