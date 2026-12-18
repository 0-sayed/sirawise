import type { ReadinessResults } from "@reactive-resume/resume/ats";
import { t } from "@lingui/core/macro";

type PdfReadinessStatusProps = {
	state: ReadinessResults["pdf"]["state"];
	hasFindings: boolean;
	hasBlockers: boolean;
};

export function PdfReadinessStatus({ state, hasFindings, hasBlockers }: PdfReadinessStatusProps) {
	const message =
		state === "checking"
			? t({ context: "export.ats.checking", message: "Checking PDF readability…" })
			: state === "stale"
				? t({ context: "export.ats.stale", message: "ATS check is out of date." })
				: state === "failed"
					? t({ context: "export.ats.failed", message: "ATS check failed." })
					: hasBlockers
						? t({ context: "export.ats.blocker", message: "ATS found a possible reading blocker." })
						: state === "partial" || state === "skipped"
							? t({ context: "export.ats.incomplete", message: "ATS check is incomplete." })
							: state === "complete"
								? hasFindings
									? t({ context: "export.ats.findings", message: "ATS findings to review." })
									: t({ context: "export.ats.clear", message: "ATS found no reading issues." })
								: t({ context: "export.ats.notRun", message: "ATS check has not run." });

	return (
		<p role="status" className="type-metadata text-ink-2">
			{message}
		</p>
	);
}
