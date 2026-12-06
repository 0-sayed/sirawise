import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Link, Outlet } from "@tanstack/react-router";
import { ScrollArea } from "@reactive-resume/ui/components/scroll-area";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { resolveUiLocale } from "@reactive-resume/utils/locale";
import { useAuthCopy } from "./copy.generated";
import { BrandIcon } from "@/components/ui/brand-icon";
import { LocaleSwitch } from "@/features/locale/switch";
import { StyleLabHeaderSlot } from "@/features/style-lab/header-slot";

export function AuthLayout() {
	const copy = useAuthCopy();
	const { i18n } = useLingui();
	return (
		<div className="flex h-[var(--lab-app-dvh,100dvh)] flex-col bg-stage">
			<header data-style-part="header" className="shrink-0 border-b border-line previewable-header px-(--space-18)">
				<div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 lg:h-16">
					<Link
						to="/"
						search={{ locale: resolveUiLocale({ requested: i18n.locale }) }}
						aria-label={copy("auth.brand.home")}
						className="rounded-md"
					>
						<BrandIcon variant="logo" animateOnce />
					</Link>
					<div className="flex items-center gap-1.5">
						<LocaleSwitch />
						<StyleLabHeaderSlot withTheme />
					</div>
				</div>
			</header>
			<main className="flex min-h-0 min-w-0 flex-1">
				<ScrollArea
					role="region"
					aria-label={t({ message: "Account", context: "account.settings.accountTab" })}
					className="flex flex-1 flex-col items-center px-(--space-18) py-6 md:[scrollbar-gutter:stable_both-edges]"
				>
					<SectionCard data-auth-card variant="spacious" className="w-full max-w-md md:my-auto">
						<Outlet />
					</SectionCard>
				</ScrollArea>
			</main>
		</div>
	);
}
