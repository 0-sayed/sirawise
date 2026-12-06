import type { CvIntent } from "./cv-intent";
import type { UiLocale } from "@reactive-resume/utils/locale";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";

type CvEntryActionsProps =
	| { locale: UiLocale; onSelect?: never }
	| { locale?: never; onSelect: (intent: CvIntent) => void };

export function CvEntryActions({
	locale,
	onSelect,
	intent: only,
	primary,
	disabled,
}: CvEntryActionsProps & {
	intent?: CvIntent;
	primary?: boolean;
	disabled?: boolean;
}) {
	const choices = {
		create: <Trans context="onboarding.choice.create">Create a new CV</Trans>,
		improve: <Trans context="onboarding.choice.improve">Improve my existing CV</Trans>,
	};

	if (only) {
		const label = (
			<>
				<Icon name={only === "create" ? "file-plus" : "upload-simple"} />
				{only === "create" ? (
					<>
						<span className="max-sm:sr-only">{choices.create}</span>
						<span aria-hidden="true" className="sm:hidden">
							<Trans>New CV</Trans>
						</span>
					</>
				) : (
					choices.improve
				)}
			</>
		);
		const variant = primary ? "primary" : "control";
		return onSelect ? (
			<Button
				data-slot="cv-entry-action"
				variant={variant}
				size="toolbar"
				disabled={disabled}
				onClick={() => onSelect(only)}
			>
				{label}
			</Button>
		) : (
			<Link
				data-slot="cv-entry-action"
				to="/cv/start"
				search={{ locale, cvIntent: only }}
				className={buttonVariants({ variant, size: "toolbar" })}
			>
				{label}
			</Link>
		);
	}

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
				return (
					<Link
						key={intent}
						to="/cv/start"
						search={{ locale, cvIntent: intent }}
						className={buttonVariants({ size: "lg" })}
					>
						{label}
					</Link>
				);
			})}
		</div>
	);
}
