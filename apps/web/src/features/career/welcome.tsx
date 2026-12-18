import { t } from "@lingui/core/macro";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@reactive-resume/ui/components/alert";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { displayAccountName } from "../auth/account-name";
import { AuthErrorSummary } from "../auth/components/auth-error-summary";
import { useCareerCopy } from "./copy.generated";
import { PageHeader } from "@/components/layout/page-header";
import { CvEntryActions } from "@/features/documents/cv-entry-actions";
import { useUiLocale } from "@/features/locale/provider";
import { client } from "@/libs/orpc/client";

export function WelcomePage() {
	const copy = useCareerCopy();
	const { locale } = useUiLocale();
	const { session } = useRouteContext({ from: "/dashboard" });
	const name = displayAccountName(session.user.name);
	const navigate = useNavigate();
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	async function complete() {
		setPending(true);
		setError(null);
		try {
			await client.career.personalWorkspace.completeWelcome({});
			await navigate({ to: "/dashboard", replace: true });
		} catch {
			setError(t`Could not save your choice. Please try again.`);
		} finally {
			setPending(false);
		}
	}
	return (
		<SectionCard aria-labelledby="welcome-title" variant="spacious">
			<PageHeader
				title={
					<span id="welcome-title">
						{name ? copy("auth.welcome.title", { name: `\u2068${name}\u2069` }) : copy("auth.welcome.neutralTitle")}
					</span>
				}
				description={copy("auth.welcome.subtitle")}
			/>
			<CvEntryActions locale={locale} />
			<AuthErrorSummary message={error} />
			<ol className="grid gap-x-5 border-y border-line md:grid-cols-3">
				{(["import", "review", "export"] as const).map((step, index) => {
					const sourceTitle = copy(`auth.welcome.${step}.title`);
					const title = sourceTitle.replace(/^[\p{Nd}]+\.\s*/u, "");
					return (
						<li
							key={step}
							className="flex items-start gap-3 py-3 max-md:border-b max-md:border-line max-md:last:border-b-0"
						>
							<bdi
								dir="ltr"
								className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft type-label text-accent-text"
							>
								{index + 1}
							</bdi>
							<div className="grid min-w-0 gap-1">
								<h2 className="type-section">{title}</h2>
								<p className="type-body text-ink-2">{copy(`auth.welcome.${step}.description`)}</p>
							</div>
						</li>
					);
				})}
			</ol>
			<Alert variant="info">
				<Icon name="info" />
				<div className="grid gap-1">
					<AlertTitle>{copy("auth.welcome.privacy.title")}</AlertTitle>
					<AlertDescription>{copy("auth.welcome.privacy.description")}</AlertDescription>
				</div>
			</Alert>
			<Button variant="link" size="link-touch" disabled={pending} onClick={() => void complete()}>
				{copy("auth.welcome.explore")}
			</Button>
		</SectionCard>
	);
}
