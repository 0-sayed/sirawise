import type { LegalTab } from "./search";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@reactive-resume/ui/components/tabs";
import { PublicShell } from "@/features/help/public-shell";
import { LandingFooter } from "@/features/homepage/footer";
import { LandingHeader } from "@/features/homepage/header";
import { useUiLocale } from "@/features/locale/provider";
import { usePublicCopy } from "@/features/public-copy";
import { PrivacyNotice } from "@/features/settings/privacy/notice";
import { usePublicSeo } from "@/libs/public-seo";
const privacySections = ["data", "rights", "deletion", "retention"] as const;
const termsSections = ["capabilities", "approval"] as const;

export function LegalPage({ tab }: { tab: LegalTab }) {
	usePublicSeo("privacy-and-terms");
	const copy = usePublicCopy();
	const { locale } = useUiLocale();
	const navigate = useNavigate();
	const privacyAnchors = [
		...privacySections.map((section) => [section, copy(`legal.privacy.${section}.title`)] as const),
		["purpose", t({ message: "How we use it", context: "privacy.policy.purposeTitle" })] as const,
	];
	const termsAnchors = termsSections.map((section) => [section, copy(`legal.terms.${section}.title`)] as const);
	return (
		<PublicShell
			title={copy("legal.page.title")}
			headerActions={<LandingHeader presentation="compact" />}
			footer={<LandingFooter compact />}
		>
			<PrivacyNotice title={copy("legal.draft.notice")}>{copy("legal.draft.revision")}</PrivacyNotice>
			<Tabs
				value={tab}
				onValueChange={(value) => {
					void navigate({ to: "/privacy-and-terms", search: { locale, tab: value === "terms" ? "terms" : "privacy" } });
				}}
			>
				<TabsList variant="line" size="touch" aria-label={copy("legal.page.title")}>
					<TabsTrigger value="privacy">{copy("legal.tab.privacy")}</TabsTrigger>
					<TabsTrigger value="terms">{copy("legal.tab.terms")}</TabsTrigger>
				</TabsList>
				<TabsContent value="privacy" keepMounted>
					<LegalSectionLinks anchors={privacyAnchors} label={copy("landing.navigation.label")} />
					<div className="grid max-w-prose gap-8 py-6">
						{privacySections.map((section) => (
							<section key={section} id={`legal-${section}`} tabIndex={-1} className="grid gap-3">
								<h2 className="type-section">{copy(`legal.privacy.${section}.title`)}</h2>
								<p className="type-body text-ink-2">{copy(`legal.privacy.${section}.body`)}</p>
							</section>
						))}
						<section id="legal-purpose" tabIndex={-1} className="grid gap-3">
							<h2 className="type-section">
								<Trans context="privacy.policy.purposeTitle">How we use it</Trans>
							</h2>
							<p className="type-body text-ink-2">{copy("privacy.policy.purposeDescription")}</p>
							<p className="type-body text-ink-2">{copy("privacy.policy.countryStatistics")}</p>
						</section>
					</div>
				</TabsContent>
				<TabsContent value="terms" keepMounted>
					<LegalSectionLinks anchors={termsAnchors} label={copy("landing.navigation.label")} />
					<div className="grid max-w-prose gap-8 py-6">
						{termsSections.map((section) => (
							<section key={section} id={`legal-${section}`} tabIndex={-1} className="grid gap-3">
								<h2 className="type-section">{copy(`legal.terms.${section}.title`)}</h2>
								<p className="type-body text-ink-2">{copy(`legal.terms.${section}.body`)}</p>
							</section>
						))}
					</div>
				</TabsContent>
			</Tabs>
			<div className="flex flex-wrap gap-4">
				<Link to="/dashboard/settings/privacy" search={{ locale }} className={buttonVariants()}>
					{copy("legal.navigation.data")}
				</Link>
				<Link to="/help" search={{ locale }} className={buttonVariants({ variant: "secondary" })}>
					{" "}
					<Trans context="help.page.title">Help and contact</Trans>
				</Link>
			</div>
		</PublicShell>
	);
}

type LegalSectionLinksProps = { anchors: ReadonlyArray<readonly [string, string]>; label: string };

function LegalSectionLinks({ anchors, label }: LegalSectionLinksProps) {
	return (
		<nav aria-label={label} className="flex flex-wrap gap-x-4">
			{anchors.map(([section, text]) => (
				<Link
					key={section}
					to="/privacy-and-terms"
					search={true}
					hash={`legal-${section}`}
					resetScroll={false}
					activeOptions={{ includeHash: true }}
					className={buttonVariants({ variant: "link", size: "link-touch" })}
				>
					{text}
				</Link>
			))}
		</nav>
	);
}
