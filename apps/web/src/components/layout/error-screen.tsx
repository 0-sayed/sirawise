import type { ErrorComponentProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { ActionGroup } from "@reactive-resume/ui/components/action-group";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { cn } from "@reactive-resume/utils/style";
import { BrandIcon } from "@/components/ui/brand-icon";

type FailureProps = { title: ReactNode; description: ReactNode; children: ReactNode };

export function PageFailureCard({
	title,
	description,
	children,
	standalone = false,
}: FailureProps & { standalone?: boolean }) {
	const Heading = standalone ? "h1" : "h2";
	return (
		<SectionCard role="alert" className="w-full max-w-lg justify-items-start gap-4 rounded-xl p-6">
			<span
				className={cn(
					"grid size-9 place-items-center rounded-full",
					standalone ? "bg-danger-soft text-danger-text" : "bg-sunken text-ink-2",
				)}
			>
				<Icon name="warning-circle" />
			</span>
			<Heading className="type-title-s">{title}</Heading>
			<p className="type-body text-ink-2">{description}</p>
			<ActionGroup>{children}</ActionGroup>
		</SectionCard>
	);
}

export function PageFailure({ title, description, children }: FailureProps) {
	return (
		<div className="grid min-h-svh place-content-center justify-items-center gap-4 bg-bg p-4">
			<BrandIcon variant="logo" className="size-12" />
			<PageFailureCard title={title} description={description} standalone>
				{children}
			</PageFailureCard>
		</div>
	);
}

export function ErrorScreen({ reset, boot = false }: Pick<ErrorComponentProps, "reset"> & { boot?: boolean }) {
	const documentsLabel = <Trans>Back to my documents</Trans>;

	return (
		<PageFailure title={<Trans>Something went wrong</Trans>} description={<Trans>We couldn’t open this page.</Trans>}>
			<Button onClick={reset}>
				<Trans>Try again</Trans>
			</Button>
			<Button
				variant="secondary"
				nativeButton={false}
				role="link"
				render={boot ? <a href="/dashboard">{documentsLabel}</a> : <Link to="/dashboard" />}
			>
				{documentsLabel}
			</Button>
		</PageFailure>
	);
}
