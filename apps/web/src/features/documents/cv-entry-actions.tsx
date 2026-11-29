import type { CvIntent } from "./cv-intent";
import type { UiLocale } from "@reactive-resume/utils/locale";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { cvIntentCallback } from "./cv-intent";

type CvEntryActionsProps =
	| { locale: UiLocale; signedIn: boolean; onSelect?: never }
	| { locale?: never; signedIn?: never; onSelect: (intent: CvIntent) => void };

export function CvEntryActions({ locale, signedIn, onSelect }: CvEntryActionsProps) {
	const choices = {
		create: <Trans context="onboarding.choice.create">Create a new CV</Trans>,
		improve: <Trans context="onboarding.choice.improve">Improve my existing CV</Trans>,
	};

	return (
		<div data-slot="cv-entry-actions" className="flex w-full flex-wrap gap-3 max-sm:flex-col">
			{(["create", "improve"] as const).map((intent) => {
				const label = choices[intent];
				if (onSelect)
					return (
						<Button key={intent} size="lg" onClick={() => onSelect(intent)}>
							{label}
						</Button>
					);
				const className = buttonVariants({ size: "lg" });
				return signedIn ? (
					<Link key={intent} to="/dashboard" search={{ locale, cvIntent: intent }} className={className}>
						{label}
					</Link>
				) : (
					<Link
						key={intent}
						to="/auth/register"
						search={{ locale, callbackURL: cvIntentCallback(intent, locale) }}
						className={className}
					>
						{label}
					</Link>
				);
			})}
		</div>
	);
}
