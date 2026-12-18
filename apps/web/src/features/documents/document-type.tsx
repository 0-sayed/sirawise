import { useLingui } from "@lingui/react/macro";
import { DocumentTypeBadge } from "@reactive-resume/ui/components/document-type-badge";

export function DocumentType({
	type,
	visuallyHidden = false,
	row = false,
}: {
	type: "resume" | "letter";
	visuallyHidden?: boolean;
	row?: boolean;
}) {
	const { t } = useLingui();
	const label =
		type === "resume"
			? t({ message: "CV", context: "document.type" })
			: t({ message: "Cover letter", context: "document.type" });
	if (visuallyHidden) return <span className={row ? "sr-only sm:hidden" : "sr-only"}>{label}</span>;
	return <DocumentTypeBadge type={type} label={label} />;
}
