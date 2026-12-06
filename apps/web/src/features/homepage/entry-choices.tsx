import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SectionCard, SectionCardTitle } from "@reactive-resume/ui/components/section-card";
import { useUiLocale } from "@/features/locale/provider";
import { usePublicCopy } from "@/features/public-copy";

export function LandingEntryChoices() {
	const copy = usePublicCopy();
	const { locale } = useUiLocale();
	return (
		<div data-slot="cv-entry-actions" className="grid gap-3 sm:grid-cols-2">
			<SectionCard className="grid-rows-[auto_1fr_auto]">
				<SectionCardTitle as="h2" className="flex items-center gap-2">
					<Icon name="file-plus" className="text-accent-text" />
					<Trans>Start from scratch</Trans>
				</SectionCardTitle>
				<p className="type-body text-ink-2">
					<Trans>Build your CV step by step.</Trans>
				</p>
				<Button
					nativeButton={false}
					render={<Link role="link" to="/cv/start" search={{ locale, cvIntent: "create" }} />}
					className="justify-self-start"
				>
					<Trans context="onboarding.choice.create">Create a new CV</Trans>
				</Button>
			</SectionCard>
			<SectionCard className="grid-rows-[auto_1fr_auto]">
				<SectionCardTitle as="h2" className="flex items-center gap-2">
					<Icon name="upload-simple" className="text-accent-text" />
					<Trans context="onboarding.upload.title">Upload an existing CV</Trans>
				</SectionCardTitle>
				<p className="type-body text-ink-2">{copy("landing.steps.add.body")}</p>
				<Button
					nativeButton={false}
					render={<Link role="link" to="/cv/start" search={{ locale, cvIntent: "improve" }} />}
					variant="secondary-accent"
					className="justify-self-start"
				>
					<Trans>Upload CV</Trans>
				</Button>
			</SectionCard>
		</div>
	);
}
